// 08 12 `parts`(P2-E4 2단계, chagok-docs#335 계약 2·3장) Mock 검사 — 서버 VisitSaveRequest(@Valid)·PartUsageService와 같은 순서·문구.
// A 정비소 부품의 처음 값은 features/inventory/mocks 시드(1단계 S-14)의 사본이다. 다른 feature의 Mock을 import하지 않으므로 여기 따로 적는다.
// LIMIT: 상태를 쌓지 않는다(이 Mock의 원칙) — 12로 저장해도 S-14 재고(inventory Mock)와 83(방문 사용 부품)은 바뀌지 않는다.
//   재고 부족(409)은 아래 처음 현재고로 판정한다. 실제 차감·보정은 백엔드 연결로 확인한다.
// LIMIT: 처음 현재고와 수량 검사·문구는 inventory/mocks SEED·inventoryRules의 사본이다 — 그쪽을 바꾸면 여기도 함께 고친다(사본을 맞추는 시험 없음).

import type { FieldError, MockResponse } from '@/shared/api/client'

/** partId → 단위·사용 여부·처음 현재고 (inventory Mock SEED 순서 = partId 1~13). partId 900 등 그 밖은 다른 정비소·없는 부품(404) */
const PARTS: Record<number, { unit: 'EA' | 'L'; active: boolean; stock: number }> = {
  1: { unit: 'L', active: true, stock: 50.5 }, // 엔진오일 5W-30
  2: { unit: 'EA', active: true, stock: 13 }, // 오일필터
  3: { unit: 'EA', active: true, stock: 3 }, // 에어필터
  4: { unit: 'EA', active: true, stock: 0 }, // 에어컨 필터(품절)
  5: { unit: 'EA', active: true, stock: 8 }, // 브레이크 패드(앞)
  6: { unit: 'EA', active: true, stock: 4 }, // 브레이크 패드(뒤)
  7: { unit: 'L', active: true, stock: 1.5 }, // 브레이크액 DOT4
  8: { unit: 'EA', active: true, stock: 11 }, // 와이퍼 블레이드
  9: { unit: 'EA', active: true, stock: 2 }, // 배터리
  10: { unit: 'L', active: true, stock: 15 }, // 부동액
  11: { unit: 'EA', active: true, stock: 16 }, // 점화플러그
  12: { unit: 'L', active: true, stock: 12 }, // 미션오일
  13: { unit: 'EA', active: false, stock: 2 }, // 에어필터(구형) — 사용 안 함
}

const MAX_ROWS = 20
const MAX_QUANTITY = 99_999.99
const SOURCES = ['STOCK', 'EXTERNAL', 'CUSTOMER']

/** 서버 문구 (chagok-backend#255 VisitSaveRequest·PartUsageService·Quantity) */
const P = {
  REQUIRED: '필수 입력입니다.',
  TOO_MANY_ROWS: '20개 이하로 넣어 주세요.',
  SOURCE: '출처를 골라 주세요.',
  DUPLICATE: '같은 부품을 두 번 넣을 수 없습니다.',
  INACTIVE: '사용 안 함 부품은 새로 쓸 수 없습니다.',
  EA_FORMAT: '0 이상의 정수로 입력해 주세요.',
  L_FORMAT: '0 이상, 소수 둘째 자리까지 입력해 주세요.',
  TOO_MANY: '99,999.99 이하로 입력해 주세요.',
  POSITIVE: '0보다 큰 수량을 입력해 주세요.',
} as const

type LoosePart = { partId?: unknown; quantity?: unknown; source?: unknown } | null

/** 서버 Quantity.error(positive)와 같은 순서: 빠짐 → 음수·자리수 → 상한 → 0 */
function quantityError(value: unknown, unit: 'EA' | 'L'): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return P.REQUIRED
  const format = unit === 'EA' ? P.EA_FORMAT : P.L_FORMAT
  if (value < 0) return format
  const decimals = (String(value).split('.')[1] ?? '').length
  if (decimals > (unit === 'EA' ? 0 : 2)) return format
  if (value > MAX_QUANTITY) return P.TOO_MANY
  if (value === 0) return P.POSITIVE
  return null
}

/** 1단계: @Valid 형식(records 형식과 함께 모아 알린다). parts가 없거나 null이면 검사하지 않는다 */
export function partsBeanErrors(parts: unknown): FieldError[] {
  if (!Array.isArray(parts)) return []
  const out: FieldError[] = []
  if (parts.length > MAX_ROWS) out.push({ field: 'parts', reason: P.TOO_MANY_ROWS })
  ;(parts as LoosePart[]).forEach((u, i) => {
    if (u == null) {
      out.push({ field: `parts[${i}]`, reason: P.REQUIRED })
      return
    }
    for (const key of ['partId', 'quantity', 'source'] as const) {
      if (u[key] == null) out.push({ field: `parts[${i}].${key}`, reason: P.REQUIRED })
    }
  })
  return out
}

const invalid = (fieldErrors: FieldError[]): MockResponse => ({
  status: 400,
  body: { success: false, data: null, error: { code: 'INVALID_INPUT', message: '입력값을 확인해 주세요.', fieldErrors, details: null } },
})

/**
 * 2단계: 기록 검사를 모두 통과한 뒤(서버는 기록 저장 뒤 같은 트랜잭션에서 차감 — 실패하면 전체 롤백).
 * 출처·수량(단위와 무관)·같은 partId → 부품 404 → EA 정수 → 사용 안 함(새 방문이라 모두 새 줄 → 400) → partId 오름차순 재고 부족 409. 통과하면 null
 */
export function partsUsageError(parts: unknown): MockResponse | null {
  if (!Array.isArray(parts) || parts.length === 0) return null
  const rows = parts as Array<{ partId: number; quantity: number; source: string }>
  const format: FieldError[] = []
  const seen = new Set<number>()
  rows.forEach((u, i) => {
    if (seen.has(u.partId)) format.push({ field: `parts[${i}].partId`, reason: P.DUPLICATE })
    seen.add(u.partId)
    if (!SOURCES.includes(u.source)) format.push({ field: `parts[${i}].source`, reason: P.SOURCE })
    const q = quantityError(u.quantity, 'L')
    if (q) format.push({ field: `parts[${i}].quantity`, reason: q })
  })
  if (format.length > 0) return invalid(format)
  if (rows.some((u) => !PARTS[u.partId])) {
    return { status: 404, body: { success: false, data: null, error: { code: 'NOT_FOUND', message: '찾을 수 없습니다.', fieldErrors: [], details: null } } }
  }
  const unit = rows.flatMap((u, i) => {
    const q = quantityError(u.quantity, PARTS[u.partId].unit)
    return q ? [{ field: `parts[${i}].quantity`, reason: q }] : []
  })
  if (unit.length > 0) return invalid(unit)
  const inactive = rows.flatMap((u, i) => (PARTS[u.partId].active ? [] : [{ field: `parts[${i}].partId`, reason: P.INACTIVE }]))
  if (inactive.length > 0) return invalid(inactive)
  for (const u of [...rows].sort((a, b) => a.partId - b.partId)) {
    if (u.source !== 'STOCK') continue
    const { stock } = PARTS[u.partId]
    if (u.quantity > stock) {
      return {
        status: 409,
        body: {
          success: false,
          data: null,
          error: { code: 'INSUFFICIENT_STOCK', message: '재고가 부족합니다. 현재고를 확인해 주세요.', fieldErrors: [], details: { partId: u.partId, available: stock } },
        },
      }
    }
  }
  return null
}
