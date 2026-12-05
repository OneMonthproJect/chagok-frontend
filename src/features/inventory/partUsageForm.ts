// 방문 사용 부품 입력 (P2-E4 2단계, chagok-docs#335 계약 2·3·5장, chagok-backend#255) — S-08(12 `parts`)·S-11(84)이 같은 줄 규칙을 쓴다.
// 화면 검사는 편의이고 기준은 서버다(재고 부족·사용 안 함·소유는 서버만 안다). 문구는 BE PartUsageService·Quantity와 같다.
// 재고 상태(품절·부족)는 서버가 준 stockStatus만 보인다 — 여기서 계산하지 않는다.

import { ApiError, type FieldError } from '@/shared/api/client'
import { MSG, formatQuantity, parseQuantity } from './inventoryRules'
import type { Part, PartUnit, StockStatus, Usage, UsageInput, UsageSource } from './types'

/** 12·84 `parts` 상한 (08 0.1 입력 상한 D-84와 같은 20개) */
export const MAX_USAGE_ROWS = 20

export const USAGE_MSG = {
  REQUIRED: MSG.REQUIRED,
  TOO_MANY_ROWS: '20개 이하로 넣어 주세요.',
  SOURCE: '출처를 골라 주세요.',
  DUPLICATE: '같은 부품을 두 번 넣을 수 없습니다.',
  INACTIVE: '사용 안 함 부품은 새로 쓸 수 없습니다.',
  VISIT_KEY: '방문 식별자 형식이 올바르지 않습니다.',
  OVER_MAX: '현재고와 합쳐 99,999.99를 넘을 수 없습니다.',
} as const

export const SOURCE_LABEL: Record<UsageSource, string> = {
  STOCK: '정비소 재고',
  EXTERNAL: '외부 구매',
  CUSTOMER: '고객 지참',
}
export const SOURCES = Object.keys(SOURCE_LABEL) as UsageSource[]
export const isUsageSource = (value: unknown): value is UsageSource => typeof value === 'string' && (SOURCES as string[]).includes(value)

/** 입력 중인 한 줄. 수량은 글자로 둔다. 현재고·재고 상태는 75에서 골랐을 때만 안다(83에서 읽은 줄은 null) */
export interface UsageRow {
  partId: number
  partNo: string
  name: string
  unit: PartUnit
  quantity: string
  source: UsageSource
  currentQuantity: number | null
  stockStatus: StockStatus | null
}

export interface UsageRowError {
  partId?: string
  quantity?: string
  source?: string
}
/** partId → 그 줄의 칸 오류. list는 목록 전체(개수 상한·현재고 합계 상한) */
export interface UsageErrors {
  rows: Record<number, UsageRowError>
  list: string | null
}
export const NO_USAGE_ERRORS: UsageErrors = { rows: {}, list: null }

export function hasUsageErrors(errors: UsageErrors): boolean {
  return errors.list != null || Object.keys(errors.rows).length > 0
}

/** 75에서 고른 부품 → 새 줄. 기본은 정비소 재고 1(개·L) */
export function rowFromPart(part: Pick<Part, 'partId' | 'partNo' | 'name' | 'unit' | 'currentQuantity' | 'stockStatus'>): UsageRow {
  return {
    partId: part.partId,
    partNo: part.partNo,
    name: part.name,
    unit: part.unit,
    quantity: '1',
    source: 'STOCK',
    currentQuantity: part.currentQuantity,
    stockStatus: part.stockStatus,
  }
}

/** 83 응답 → 고칠 줄 */
export function rowsFromUsages(usages: Usage[]): UsageRow[] {
  return usages.map((u) => ({
    partId: u.partId,
    partNo: u.partNo,
    name: u.name,
    unit: u.unit,
    quantity: String(u.quantity),
    source: u.source,
    currentQuantity: null,
    stockStatus: null,
  }))
}

/** 저장 전 화면 검사: 수량(0보다 큼, EA 정수·L 소수 둘째 자리, 99,999.99 이하)과 개수 상한. 재고 부족은 서버(409)가 판정한다 */
export function validateUsageRows(rows: UsageRow[]): UsageErrors {
  const out: Record<number, UsageRowError> = {}
  for (const row of rows) {
    const { error } = parseQuantity(row.quantity, row.unit, { positive: true })
    if (error) out[row.partId] = { quantity: error }
  }
  return { rows: out, list: rows.length > MAX_USAGE_ROWS ? USAGE_MSG.TOO_MANY_ROWS : null }
}

/** 줄 → 12·84 `parts`. 검사를 통과한 줄만 부른다(수량은 JSON 숫자, 계약 확정값 7) */
export function toUsageInputs(rows: UsageRow[]): UsageInput[] {
  return rows.map((row) => ({ partId: row.partId, quantity: Number(row.quantity.trim()), source: row.source }))
}

/** 수량 표시 (83 줄): 4L · 1개 */
export function usageQuantityText(usage: Pick<Usage, 'quantity' | 'unit'>): string {
  return formatQuantity(usage.quantity, usage.unit)
}

const PART_FIELD = /^parts\[(\d+)\]\.(partId|quantity|source)$/
const PART_ANY = /^parts(\[\d+\])?$/

/**
 * 12·84 실패에서 사용 부품 몫을 떼어 낸다. 보낸 줄 순서(sent)로 `parts[i]`를 그 줄에 잇는다.
 * - 409 INSUFFICIENT_STOCK(details.partId·available) → 그 줄 수량 칸 「현재고 n보다 많습니다.」(계약 5장, 입력값 유지·자동 재전송 없음)
 * - 400 `parts[i].partId·quantity·source` → 그 줄, `parts`·`parts[i]` → 목록 한 줄
 * - 나머지 fieldErrors는 rest로 돌려준다(12의 방문·항목 칸). handled = 사용 부품 칸에 붙인 것이 있음
 */
export function usageFailure(error: unknown, sent: UsageRow[]): { errors: UsageErrors; rest: FieldError[]; handled: boolean } {
  const rows: Record<number, UsageRowError> = {}
  let list: string | null = null
  const rest: FieldError[] = []
  if (error instanceof ApiError && error.code === 'INSUFFICIENT_STOCK') {
    const details = error.details as { partId?: unknown; available?: unknown } | null
    const row = sent.find((r) => r.partId === details?.partId)
    if (row) {
      const available = details?.available
      rows[row.partId] = {
        quantity: typeof available === 'number' ? `현재고 ${formatQuantity(available, row.unit)}보다 많습니다.` : error.message,
      }
      return { errors: { rows, list }, rest, handled: true }
    }
    return { errors: { rows, list: error.message }, rest, handled: true }
  }
  if (error instanceof ApiError && error.code === 'INVALID_INPUT') {
    for (const fe of error.fieldErrors) {
      const match = PART_FIELD.exec(fe.field)
      const row = match ? sent[Number(match[1])] : undefined
      if (match && row) {
        const key = match[2] as keyof UsageRowError
        rows[row.partId] = { ...rows[row.partId], [key]: rows[row.partId]?.[key] ?? fe.reason }
      } else if (PART_ANY.test(fe.field) || match) {
        list ??= fe.reason
      } else {
        rest.push(fe)
      }
    }
  }
  const errors = { rows, list }
  return { errors, rest, handled: hasUsageErrors(errors) }
}

/** 그 줄을 고치면 그 줄 오류와 목록 오류를 지운다(서버가 알려 준 것도 다시 보낼 때 서버가 다시 판정) */
export function clearRowError(errors: UsageErrors, partId: number): UsageErrors {
  if (!(partId in errors.rows) && errors.list == null) return errors
  const rows = { ...errors.rows }
  delete rows[partId]
  return { rows, list: null }
}
