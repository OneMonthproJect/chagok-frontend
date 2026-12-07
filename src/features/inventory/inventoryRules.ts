// 재고 1단계의 칸 규칙·표시 문구 (계약 chagok-docs#335 issuecomment-7396500191 4장). 화면 폼과 Mock이 같은 규칙을 쓴다.
// 화면 검사는 편의이고 기준은 서버다(400 fieldErrors가 오면 그 문구를 그 칸에 보인다).
// 재고 상태(OUT·LOW·OK)는 서버가 준 stockStatus만 쓴다 — 여기서 계산하지 않는다.

import { ApiError } from '@/shared/api/client'
import type { ManualMovementType, MovementType, Part, PartCategory, PartUnit, StockStatus } from './types'

export const MAX_QUANTITY = 99_999.99

export const TEXT_LIMITS = {
  partNo: 40,
  name: 50,
  manufacturer: 50,
  location: 50,
  supplierName: 50,
  spec: 100,
  memo: 200,
} as const
export type TextField = keyof typeof TEXT_LIMITS
/** 비우면 안 되는 글자 칸 */
export const REQUIRED_TEXT: readonly TextField[] = ['partNo', 'name']

export const MSG = {
  REQUIRED: '필수 입력입니다.',
  tooLong: (max: number) => `${max}자 이하로 입력해 주세요.`,
  EA_FORMAT: '0 이상의 정수로 입력해 주세요.',
  L_FORMAT: '0 이상, 소수 둘째 자리까지 입력해 주세요.',
  TOO_MANY: '99,999.99 이하로 입력해 주세요.',
  POSITIVE: '0보다 큰 수량을 입력해 주세요.',
  PART_NO_TAKEN: '이미 등록된 품번입니다.',
} as const

/** 분류 — 정해진 목록(사용자 확정 2026-12-04). 이 순서로 고르기 칸에 보인다 */
export const CATEGORY_LABEL: Record<PartCategory, string> = {
  OIL: '오일',
  FILTER: '필터',
  BRAKE: '브레이크',
  ELECTRIC: '전기',
  IGNITION: '점화',
  TIRE: '타이어',
  CONSUMABLE: '소모품',
  ETC: '기타',
}
export const CATEGORIES = Object.keys(CATEGORY_LABEL) as PartCategory[]
export const isCategory = (value: unknown): value is PartCategory => typeof value === 'string' && (CATEGORIES as string[]).includes(value)

export const UNIT_LABEL: Record<PartUnit, string> = { EA: '개', L: 'L' }
export const UNIT_OPTIONS: ReadonlyArray<{ value: PartUnit; label: string }> = [
  { value: 'EA', label: '개수(개)' },
  { value: 'L', label: '용량(L)' },
]
export const STOCK_LABEL: Record<StockStatus, string> = { OUT: '품절', LOW: '부족', OK: '정상' }
export const STOCK_FILTERS: ReadonlyArray<{ value: StockStatus | ''; label: string }> = [
  { value: '', label: '전체' },
  { value: 'OUT', label: '품절' },
  { value: 'LOW', label: '부족' },
  { value: 'OK', label: '정상' },
]

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  INITIAL: '최초 재고',
  PURCHASE_IN: '구매 입고',
  RETURN_IN: '반품 입고',
  DISPOSE: '폐기',
  SUPPLIER_RETURN: '공급업체 반품',
  STOCKTAKE: '실사 조정',
  MAINTENANCE_OUT: '정비 사용',
  MAINTENANCE_CORRECTION: '정비 사용 보정',
}

/** 81에서 고를 수 있는 유형과 수량 칸 뜻 (sign: +1 늘림, -1 줄임, 0 = 센 수량으로 맞춤) */
export const MANUAL_TYPES: ReadonlyArray<{ value: ManualMovementType; sign: 1 | -1 | 0; quantityLabel: string }> = [
  { value: 'PURCHASE_IN', sign: 1, quantityLabel: '입고 수량' },
  { value: 'RETURN_IN', sign: 1, quantityLabel: '입고 수량' },
  { value: 'DISPOSE', sign: -1, quantityLabel: '폐기 수량' },
  { value: 'SUPPLIER_RETURN', sign: -1, quantityLabel: '반품 수량' },
  { value: 'STOCKTAKE', sign: 0, quantityLabel: '센 수량' },
]

/** 수량 표시: 12개, 3.5L. 단위가 다른 품목은 합산하지 않으므로 늘 단위와 함께 보인다 */
export function formatQuantity(quantity: number, unit: PartUnit): string {
  const text = quantity.toLocaleString('ko-KR', { maximumFractionDigits: unit === 'EA' ? 0 : 2 })
  return `${text}${UNIT_LABEL[unit]}`
}

/** 증감 표시: +5개, −2.5L, 0개 */
export function formatDelta(delta: number, unit: PartUnit): string {
  if (delta === 0) return formatQuantity(0, unit)
  return `${delta > 0 ? '+' : '−'}${formatQuantity(Math.abs(delta), unit)}`
}

/** 글자 칸 하나의 오류(앞뒤 공백 제거 뒤). 없으면 undefined */
export function textError(field: TextField, value: string | null | undefined): string | undefined {
  const text = (value ?? '').trim()
  if (text === '' && REQUIRED_TEXT.includes(field)) return MSG.REQUIRED
  if (text.length > TEXT_LIMITS[field]) return MSG.tooLong(TEXT_LIMITS[field])
  return undefined
}

/**
 * 수량 입력 글자 → 숫자. 형식이 틀리면 { error }.
 * EA는 정수만, L은 소수 둘째 자리까지. 0 ~ 99,999.99. positive면 0도 오류(81의 STOCKTAKE 밖 유형).
 */
export function parseQuantity(text: string, unit: PartUnit, options: { positive?: boolean } = {}): { value?: number; error?: string } {
  const raw = text.trim()
  if (raw === '') return { error: MSG.REQUIRED }
  const pattern = unit === 'EA' ? /^\d+$/ : /^\d+(\.\d{1,2})?$/
  if (!pattern.test(raw)) return { error: unit === 'EA' ? MSG.EA_FORMAT : MSG.L_FORMAT }
  const value = Number(raw)
  if (value > MAX_QUANTITY) return { error: MSG.TOO_MANY }
  if (options.positive && value === 0) return { error: MSG.POSITIVE }
  return { value }
}

/** 숫자로 온 수량(Mock·서버 쪽 검사)의 오류 */
export function quantityValueError(value: unknown, unit: PartUnit, options: { positive?: boolean } = {}): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return MSG.REQUIRED
  return parseQuantity(String(value), unit, options).error
}

/** 빈 글자는 null로 (선택 칸) */
export function optionalText(value: string | null | undefined): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

/**
 * 부품 상세가 보일 값: 저장 응답(override)과 다시 읽은 값(fetched) 중 최신.
 * override는 version이 더 클 때만 이긴다(엄격 초과). 정비 사용 차감은 version을 올리지 않아(확정값 4),
 * 같은 version이면 다시 읽은 값의 currentQuantity가 더 새로울 수 있다(chagok-frontend#287 m3).
 */
export function latestPart(override: Part | null, fetched: Part | null | undefined, partId: number): Part | null | undefined {
  if (override && override.partId === partId && (!fetched || override.version > fetched.version)) return override
  return fetched
}

/** 같은 요청을 다시 보내도 성공할 수 없는 실패(먼저 바뀜·상태가 바뀜·없어짐) — 화면은 최신 값을 다시 읽는다(POL-124) */
export function isStaleFailure(error: unknown): boolean {
  return error instanceof ApiError && ['CONCURRENT_MODIFICATION', 'INVALID_STATUS_TRANSITION', 'NOT_FOUND'].includes(error.code)
}

/**
 * 77·78·81 실패를 칸 오류와 공통 안내로 나눈다.
 * 409 CONFLICT → 품번 칸, 409 INSUFFICIENT_STOCK → 수량 칸(「현재고 n보다 많습니다.」), 400 fieldErrors → 그 칸, 나머지 → 공통 안내.
 * 409 CONCURRENT_MODIFICATION은 공통 안내(입력값은 그대로 두고 다시 불러오기 안내, POL-124).
 */
export function inventoryFailure(
  error: unknown,
  fields: readonly string[],
  unit?: PartUnit,
): { fieldErrors: Record<string, string>; notice: unknown } {
  if (error instanceof ApiError && error.status === 409 && error.code === 'CONFLICT' && fields.includes('partNo')) {
    return { fieldErrors: { partNo: MSG.PART_NO_TAKEN }, notice: null }
  }
  if (error instanceof ApiError && error.code === 'INSUFFICIENT_STOCK' && fields.includes('quantity')) {
    const available = (error.details as { available?: unknown } | null)?.available
    const text = typeof available === 'number' && unit ? `현재고 ${formatQuantity(available, unit)}보다 많습니다.` : error.message
    return { fieldErrors: { quantity: text }, notice: null }
  }
  if (error instanceof ApiError && error.code === 'INVALID_INPUT' && error.fieldErrors.length > 0) {
    const fieldErrors: Record<string, string> = {}
    for (const fe of error.fieldErrors) {
      if (fields.includes(fe.field)) fieldErrors[fe.field] = fe.reason
    }
    if (Object.keys(fieldErrors).length > 0) return { fieldErrors, notice: null }
  }
  return { fieldErrors: {}, notice: error }
}
