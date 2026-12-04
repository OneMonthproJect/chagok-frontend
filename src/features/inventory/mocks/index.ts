// 개발용 Mock (CONVENTIONS 7장 「Mock」) — P2-E4 재고 1단계 계약 75~82 (chagok-docs#335 issuecomment-7396500191). 계약이 기준이다.
// A 정비소(차곡카센터)의 부품 12개. 다른 정비소 부품(partId 900)은 목록에 나오지 않고 상세·수정·입출고는 404(격리 시험용).
// 현재고는 이동 이력을 처음부터 더해 만든다 — 전후 수량과 현재고가 늘 맞는다(stock_movement가 유일한 수량 경로).
// stockStatus 판정은 서버 몫이라 여기서는 서버 흉내만 낸다(화면은 응답 값을 그대로 쓴다).
// 차량은 07 7.5 시드(12가0001 = 차량 1, 34나0002 = 2, 56다0003 = 3). 일시는 08 0.1 형식(서울, 시간대 표기 없음).
// LIMIT: Mock은 로그인 계정을 모른다. 다른 Mock과 같이 A 정비소 사장으로 본다 — 정비사 토큰의 403은 실제 서버로 확인한다.
// 바뀐 값은 메모리에만 둔다(새로 고치면 처음으로). api.ts만 동적 import()로 부른다.

import type { MockResponse } from '@/shared/api/client'
import { QUERY_DATE_RANGE_ERROR, isOutsideQueryDateRange, isValidDate } from '@/shared/lib/date'
import { MANUAL_TYPES, MAX_QUANTITY, TEXT_LIMITS, isCategory, quantityValueError, textError, type TextField } from '../inventoryRules'
import type {
  ManualMovementType,
  Movement,
  MovementCreateRequest,
  MovementListParams,
  MovementType,
  Part,
  PartCategory,
  PartCreateRequest,
  PartListParams,
  PartUnit,
  PartUpdateRequest,
  PartVersionRequest,
  StockStatus,
} from '../types'

interface SeedMove {
  type: MovementType
  delta: number
  daysAgo: number
  memo?: string
  plate?: string
}
interface SeedPart {
  partNo: string
  name: string
  category: PartCategory
  manufacturer: string | null
  spec: string | null
  unit: PartUnit
  safety: number
  location: string | null
  supplier: string | null
  active?: boolean
  moves: SeedMove[]
}

const OWNER = '박사장'

const SEED: SeedPart[] = [
  { partNo: 'OIL-5W30', name: '엔진오일 5W-30', category: 'OIL', manufacturer: '지크', spec: '합성유 API SP', unit: 'L', safety: 20, location: 'A-1', supplier: '한빛부품', moves: [
    { type: 'INITIAL', delta: 40, daysAgo: 40 },
    { type: 'DISPOSE', delta: -4.5, daysAgo: 20, memo: '불량·파손 폐기' },
    { type: 'PURCHASE_IN', delta: 20, daysAgo: 10 },
    { type: 'DISPOSE', delta: -5, daysAgo: 3, memo: '불량·파손 폐기' },
  ] },
  { partNo: 'FLT-OIL-01', name: '오일필터', category: 'FILTER', manufacturer: '보쉬', spec: null, unit: 'EA', safety: 10, location: 'A-2', supplier: '한빛부품', moves: [
    { type: 'INITIAL', delta: 15, daysAgo: 40 },
    { type: 'DISPOSE', delta: -1, daysAgo: 20, memo: '불량·파손 폐기' },
    { type: 'DISPOSE', delta: -1, daysAgo: 3, memo: '불량·파손 폐기' },
  ] },
  { partNo: 'FLT-AIR-01', name: '에어필터', category: 'FILTER', manufacturer: '보쉬', spec: null, unit: 'EA', safety: 5, location: 'A-2', supplier: '한빛부품', moves: [
    { type: 'INITIAL', delta: 6, daysAgo: 40 },
    { type: 'DISPOSE', delta: -2, daysAgo: 12, memo: '불량·파손 폐기' },
    { type: 'DISPOSE', delta: -1, daysAgo: 2, memo: '불량·파손 폐기' },
  ] },
  { partNo: 'FLT-CAB-01', name: '에어컨 필터', category: 'FILTER', manufacturer: '불스원', spec: '활성탄', unit: 'EA', safety: 4, location: 'A-3', supplier: '한빛부품', moves: [
    { type: 'INITIAL', delta: 3, daysAgo: 40 },
    { type: 'DISPOSE', delta: -2, daysAgo: 15, memo: '불량·파손 폐기' },
    { type: 'DISPOSE', delta: -1, daysAgo: 5, memo: '포장 파손' },
  ] },
  { partNo: 'BRK-PAD-F', name: '브레이크 패드(앞)', category: 'BRAKE', manufacturer: '상신', spec: null, unit: 'EA', safety: 4, location: 'B-1', supplier: '대성상사', moves: [
    { type: 'INITIAL', delta: 8, daysAgo: 40 },
  ] },
  { partNo: 'BRK-PAD-R', name: '브레이크 패드(뒤)', category: 'BRAKE', manufacturer: '상신', spec: null, unit: 'EA', safety: 4, location: 'B-1', supplier: '대성상사', moves: [
    { type: 'INITIAL', delta: 6, daysAgo: 40 },
    { type: 'DISPOSE', delta: -2, daysAgo: 8, memo: '불량·파손 폐기' },
  ] },
  { partNo: 'BRK-FLD-D4', name: '브레이크액 DOT4', category: 'OIL', manufacturer: '보쉬', spec: 'DOT4', unit: 'L', safety: 2, location: 'A-1', supplier: '한빛부품', moves: [
    { type: 'INITIAL', delta: 3, daysAgo: 40 },
    { type: 'DISPOSE', delta: -1.5, daysAgo: 6, memo: '불량·파손 폐기' },
  ] },
  { partNo: 'WPR-600', name: '와이퍼 블레이드 600mm', category: 'CONSUMABLE', manufacturer: '보쉬', spec: '600mm', unit: 'EA', safety: 6, location: 'C-1', supplier: '대성상사', moves: [
    { type: 'INITIAL', delta: 12, daysAgo: 40 },
    { type: 'STOCKTAKE', delta: -1, daysAgo: 7, memo: '월말 실사' },
  ] },
  { partNo: 'BAT-60AH', name: '배터리 60Ah', category: 'ELECTRIC', manufacturer: '로케트', spec: '60Ah', unit: 'EA', safety: 2, location: 'D-1', supplier: '대성상사', moves: [
    { type: 'INITIAL', delta: 3, daysAgo: 40 },
    { type: 'DISPOSE', delta: -1, daysAgo: 9, memo: '불량·파손 폐기' },
  ] },
  { partNo: 'CLT-LL', name: '부동액(냉각수)', category: 'OIL', manufacturer: '불스원', spec: '장수명', unit: 'L', safety: 8, location: 'A-1', supplier: '한빛부품', moves: [
    { type: 'INITIAL', delta: 18, daysAgo: 40 },
    { type: 'DISPOSE', delta: -3, daysAgo: 11, memo: '불량·파손 폐기' },
  ] },
  { partNo: 'SPK-IR', name: '점화플러그', category: 'IGNITION', manufacturer: 'NGK', spec: '이리듐', unit: 'EA', safety: 8, location: 'C-2', supplier: '대성상사', moves: [
    { type: 'INITIAL', delta: 24, daysAgo: 40 },
    { type: 'DISPOSE', delta: -4, daysAgo: 4, memo: '불량·파손 폐기' },
    { type: 'SUPPLIER_RETURN', delta: -4, daysAgo: 2, memo: '규격 착오' },
  ] },
  { partNo: 'ATF-SP4', name: '미션오일 ATF SP-IV', category: 'OIL', manufacturer: '현대모비스', spec: 'SP-IV', unit: 'L', safety: 6, location: 'A-1', supplier: '한빛부품', moves: [
    { type: 'INITIAL', delta: 12, daysAgo: 40 },
  ] },
  { partNo: 'FLT-AIR-OLD', name: '에어필터(구형)', category: 'FILTER', manufacturer: null, spec: null, unit: 'EA', safety: 0, location: null, supplier: null, active: false, moves: [
    { type: 'INITIAL', delta: 2, daysAgo: 60 },
  ] },
]

/** 다른 정비소(B) 부품 — 목록에 나오지 않고 76·78~82는 404 */
const OTHER_SHOP_PART_ID = 900

interface State {
  parts: Part[]
  moves: Map<number, Movement[]>
  nextPartId: number
  nextMoveId: number
}

let state: State = build()

/** 08 0.1 일시 형식: 서울 기준 "YYYY-MM-DDTHH:mm:ss"(시간대 표기 없음). toISOString()은 쓰지 않는다(UTC·Z) */
function seoulDateTime(date: Date): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(date).replace(' ', 'T')
}
function daysAgoIso(days: number): string {
  return seoulDateTime(new Date(Date.now() - days * 86_400_000))
}
/** 07 7.5 시드 차량 id (함수 선언 — 모듈을 읽을 때 build()가 먼저 부른다) */
function vehicleIdOf(plate: string): number | null {
  return ({ '12가0001': 1, '34나0002': 2, '56다0003': 3 } as Record<string, number>)[plate] ?? null
}
function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function judge(current: number, safety: number): StockStatus {
  if (current <= 0) return 'OUT'
  if (safety > 0 && current <= safety) return 'LOW'
  return 'OK'
}

function build(): State {
  const parts: Part[] = []
  const moves = new Map<number, Movement[]>()
  let moveId = 1
  SEED.forEach((seed, index) => {
    const partId = index + 1
    let quantity = 0
    const list: Movement[] = []
    let lastInAt: string | null = null
    const lastUsedAt: string | null = null
    for (const m of seed.moves) {
      const before = quantity
      quantity = round2(quantity + m.delta)
      const createdAt = daysAgoIso(m.daysAgo)
      // 확정 10: 마지막 입고 = 최초 재고(0보다 클 때)·구매 입고·반품 입고만
      if (m.delta > 0 && (m.type === 'INITIAL' || m.type === 'PURCHASE_IN' || m.type === 'RETURN_IN')) lastInAt = createdAt
      // 1단계에는 정비 사용 이동(MAINTENANCE_*)이 없어 마지막 사용은 늘 null(08 8.13 — 2단계에서 채움)
      list.push({
        movementId: moveId++,
        type: m.type,
        delta: m.delta,
        beforeQuantity: before,
        afterQuantity: quantity,
        staffName: OWNER,
        vehicleId: m.plate ? vehicleIdOf(m.plate) : null,
        plateNumber: m.plate ?? null,
        visitKey: m.plate ? `mock-visit-${moveId}` : null,
        memo: m.memo ?? null,
        createdAt,
      })
    }
    moves.set(partId, list)
    parts.push({
      partId,
      partNo: seed.partNo,
      name: seed.name,
      category: seed.category,
      manufacturer: seed.manufacturer,
      spec: seed.spec,
      unit: seed.unit,
      currentQuantity: quantity,
      safetyQuantity: seed.safety,
      stockStatus: judge(quantity, seed.safety),
      location: seed.location,
      supplierName: seed.supplier,
      lastInAt,
      lastUsedAt,
      active: seed.active ?? true,
      version: 0,
    })
  })
  return { parts, moves, nextPartId: 100, nextMoveId: moveId }
}

export function resetInventoryMocks(): void {
  state = build()
}

function ok(data: unknown): MockResponse {
  return { status: 200, body: { success: true, data, error: null } }
}
function error(status: number, code: string, message: string, fieldErrors: unknown[] = [], details: unknown = null): MockResponse {
  return { status, body: { success: false, data: null, error: { code, message, fieldErrors, details } } }
}
const notFound = () => error(404, 'NOT_FOUND', '찾을 수 없습니다.')
const invalid = (fieldErrors: unknown[]) => error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)
// 문구는 백엔드 ErrorCode와 같게(화면이 message를 그대로 보인다)
const conflictVersion = () => error(409, 'CONCURRENT_MODIFICATION', '다른 직원이 먼저 수정했습니다. 최신 내용을 다시 불러와 주세요.')
/**
 * version 형식(#335 빈칸 확정 18) — 형식이라 404 소유 확인보다 먼저. 서버 순서대로: 숫자가 아니면 JSON 읽기 단계 400(fieldErrors 빈 배열),
 * 빠지면 400 version 「필수 입력입니다.」(다른 칸 검사 전). 문제없으면 null
 */
function versionCheck(version: unknown): MockResponse | null {
  if (version === undefined || version === null) return invalid([{ field: 'version', reason: '필수 입력입니다.' }])
  return Number.isInteger(version) ? null : invalid([])
}
/** 부품을 모를 때(없는·다른 정비소 partId)는 단위와 무관한 수량 검사만 404보다 먼저 한다(L 규칙 = 소수 허용, 숫자·음수·상한) */
const unitOrAny = (part: Part | undefined): Part['unit'] => part?.unit ?? 'L'

/** 08 0.1 쪽 나누기: page < 0·size ≤ 0은 400, size > 50은 50으로 줄인다. 범위를 넘은 쪽은 빈 items(화면이 마지막 쪽으로 옮긴다) */
function pageCheck(pageNo = 0, size = 20): MockResponse | null {
  const fieldErrors = []
  // 서버 PageLimit과 같은 문구, 첫 번째 칸 하나만
  if (!Number.isInteger(pageNo) || pageNo < 0) fieldErrors.push({ field: 'page', reason: '0 이상이어야 합니다.' })
  else if (!Number.isInteger(size) || size <= 0) fieldErrors.push({ field: 'size', reason: '1 이상이어야 합니다.' })
  return fieldErrors.length > 0 ? invalid(fieldErrors) : null
}
function page<T>(all: T[], pageNo = 0, rawSize = 20) {
  const size = Math.min(rawSize, 50)
  const totalElements = all.length
  const totalPages = Math.ceil(totalElements / size)
  return { items: all.slice(pageNo * size, pageNo * size + size), page: pageNo, size, totalElements, totalPages }
}

function find(partId: number): Part | undefined {
  if (partId === OTHER_SHOP_PART_ID) return undefined
  return state.parts.find((p) => p.partId === partId)
}

function textErrors(body: Record<string, unknown>, fields: readonly TextField[], partial: boolean): Array<{ field: string; reason: string }> {
  const out: Array<{ field: string; reason: string }> = []
  for (const field of fields) {
    if (partial && !(field in body)) continue
    const value = body[field]
    if (value != null && typeof value !== 'string') {
      out.push({ field, reason: '입력값을 확인해 주세요.' })
      continue
    }
    const reason = textError(field, value as string | null | undefined)
    if (reason) out.push({ field, reason })
  }
  return out
}

function trimOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  return text === '' ? null : text
}

function partNoTaken(partNo: string, exceptId?: number): boolean {
  const key = partNo.trim().toLowerCase()
  return state.parts.some((p) => p.partId !== exceptId && p.partNo.toLowerCase() === key)
}

/** 75 */
export function mockListParts(params: PartListParams = {}): MockResponse {
  const q = params.q?.trim().toLowerCase() ?? ''
  const bad = pageCheck(params.page, params.size)
  if (bad) return bad
  // 서버와 같은 순서: 쪽 → 검색어·분류·재고 상태를 모아 한 번에
  const listErrors: Array<{ field: string; reason: string }> = []
  if (q.length > 50) listErrors.push({ field: 'q', reason: '50자 이하로 입력해 주세요.' })
  if (params.category && !isCategory(params.category)) listErrors.push({ field: 'category', reason: MSG_CATEGORY })
  if (params.stock && !['OUT', 'LOW', 'OK'].includes(params.stock)) listErrors.push({ field: 'stock', reason: '재고 상태를 골라 주세요.' })
  if (listErrors.length > 0) return invalid(listErrors)
  const active = params.active ?? true
  const list = state.parts
    .filter((p) => p.active === active)
    .filter((p) => !params.category || p.category === params.category)
    .filter((p) => !params.stock || p.stockStatus === params.stock)
    .filter((p) => !q || [p.partNo, p.name, p.manufacturer ?? ''].some((v) => v.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko') || a.partId - b.partId)
  return ok(page(list, params.page ?? 0, params.size ?? 20))
}

/** 76 */
export function mockGetPart(partId: number): MockResponse {
  const part = find(partId)
  return part ? ok(part) : notFound()
}

const CREATE_TEXT: readonly TextField[] = ['partNo', 'name', 'manufacturer', 'spec', 'location', 'supplierName']

/** 77 */
export function mockCreatePart(body: PartCreateRequest): MockResponse {
  const raw = body as unknown as Record<string, unknown>
  const fieldErrors = textErrors(raw, CREATE_TEXT, false)
  if (!isCategory(body.category)) fieldErrors.push({ field: 'category', reason: MSG_CATEGORY })
  const unitOk = body.unit === 'EA' || body.unit === 'L'
  if (!unitOk) fieldErrors.push({ field: 'unit', reason: MSG_UNIT })
  // 단위를 모르면 서버처럼 L 규칙(단위와 무관한 검사: 필수·음수·상한·소수 둘째 자리)으로 본다
  const checkUnit = unitOk ? body.unit : 'L'
  const initialError = quantityValueError(body.initialQuantity, checkUnit)
  if (initialError) fieldErrors.push({ field: 'initialQuantity', reason: initialError })
  const safetyError = quantityValueError(body.safetyQuantity, checkUnit)
  if (safetyError) fieldErrors.push({ field: 'safetyQuantity', reason: safetyError })
  if (fieldErrors.length > 0) return invalid(fieldErrors)
  if (partNoTaken(body.partNo)) return error(409, 'CONFLICT', '이미 사용 중인 값입니다.')

  const partId = state.nextPartId++
  const now = seoulDateTime(new Date())
  const part: Part = {
    partId,
    partNo: body.partNo.trim(),
    name: body.name.trim(),
    category: body.category,
    manufacturer: trimOrNull(body.manufacturer),
    spec: trimOrNull(body.spec),
    unit: body.unit,
    currentQuantity: body.initialQuantity,
    safetyQuantity: body.safetyQuantity,
    stockStatus: judge(body.initialQuantity, body.safetyQuantity),
    location: trimOrNull(body.location),
    supplierName: trimOrNull(body.supplierName),
    lastInAt: body.initialQuantity > 0 ? now : null,
    lastUsedAt: null,
    active: true,
    version: 0,
  }
  state.parts = [...state.parts, part]
  state.moves.set(partId, [{
    movementId: state.nextMoveId++,
    type: 'INITIAL',
    delta: body.initialQuantity,
    beforeQuantity: 0,
    afterQuantity: body.initialQuantity,
    staffName: OWNER,
    vehicleId: null,
    plateNumber: null,
    visitKey: null,
    memo: null,
    createdAt: now,
  }])
  return ok(part)
}
const MSG_UNIT = '단위를 골라 주세요.'
const MSG_FIXED = '바꿀 수 없는 칸입니다.'
const MSG_CATEGORY = '분류를 골라 주세요.'

const MSG_NOTHING = '바꿀 값을 하나 이상 보내야 합니다.'

const UPDATE_TEXT: readonly TextField[] = ['partNo', 'name', 'manufacturer', 'spec', 'location', 'supplierName']
/** 78 본문에서 「바꿀 칸」으로 세는 것 — 고칠 수 있는 8칸 + 바꿀 수 없는 2칸(오면 400 그 칸) */
const UPDATE_FIELDS = [
  'partNo', 'name', 'category', 'manufacturer', 'spec', 'safetyQuantity', 'location', 'supplierName', 'unit', 'initialQuantity',
] as const

function replace(next: Part): Part {
  state.parts = state.parts.map((p) => (p.partId === next.partId ? next : p))
  return next
}

/** 78 — 확인 순서: 400 형식 → 404 → 409 version → 409 품번 중복 */
export function mockUpdatePart(partId: number, body: PartUpdateRequest): MockResponse {
  const raw = body as unknown as Record<string, unknown>
  const versionBad = versionCheck(raw.version)
  if (versionBad) return versionBad
  // 바꿀 칸이 하나도 없으면(version만) 400 body — 27과 같은 문구(chagok-docs#352 ❓1 결정, 08 8.13 78)
  if (UPDATE_FIELDS.every((field) => raw[field] == null)) return invalid([{ field: 'body', reason: MSG_NOTHING }])
  const fieldErrors: Array<{ field: string; reason: string }> = []
  // 단위·최초 재고는 바꿀 수 없다. null은 보내지 않은 것으로 본다(서버와 같음, 08 8.13 78)
  if (raw.unit != null) fieldErrors.push({ field: 'unit', reason: MSG_FIXED })
  if (raw.initialQuantity != null) fieldErrors.push({ field: 'initialQuantity', reason: MSG_FIXED })
  fieldErrors.push(...textErrors(raw, UPDATE_TEXT, true))
  if ('category' in raw && !isCategory(raw.category)) fieldErrors.push({ field: 'category', reason: MSG_CATEGORY })
  const part0 = find(partId)
  if (body.safetyQuantity !== undefined) {
    const safetyError = quantityValueError(body.safetyQuantity, unitOrAny(part0))
    if (safetyError) fieldErrors.push({ field: 'safetyQuantity', reason: safetyError })
  }
  if (fieldErrors.length > 0) return invalid(fieldErrors)
  const part = part0
  if (!part) return notFound()
  if (body.version !== part.version) return conflictVersion()
  if (body.partNo !== undefined && partNoTaken(body.partNo, partId)) return error(409, 'CONFLICT', '이미 사용 중인 값입니다.')

  const next: Part = { ...part, version: part.version + 1 }
  if (body.partNo !== undefined) next.partNo = body.partNo.trim()
  if (body.name !== undefined) next.name = body.name.trim()
  if (body.category !== undefined) next.category = body.category
  for (const field of ['manufacturer', 'spec', 'location', 'supplierName'] as const) {
    // "" = 비움, null·보내지 않음 = 그대로 (확정 8)
    if (field in raw && raw[field] !== null) next[field] = trimOrNull(raw[field])
  }
  if (body.safetyQuantity !== undefined && body.safetyQuantity !== null) next.safetyQuantity = body.safetyQuantity
  next.stockStatus = judge(next.currentQuantity, next.safetyQuantity)
  // 바뀐 값이 없으면 서버는 UPDATE를 하지 않아 version도 그대로다(08 8.13 78)
  const changed = (['partNo', 'name', 'category', 'manufacturer', 'spec', 'location', 'supplierName', 'safetyQuantity'] as const)
    .some((field) => next[field] !== part[field])
  if (!changed) return ok(part)
  return ok(replace(next))
}

/** 79·80 */
export function mockSetPartActive(partId: number, active: boolean, body: PartVersionRequest): MockResponse {
  const versionBad = versionCheck(body.version)
  if (versionBad) return versionBad
  const part = find(partId)
  if (!part) return notFound()
  if (body.version !== part.version) return conflictVersion()
  if (part.active === active) return error(409, 'INVALID_STATUS_TRANSITION', '지금 상태에서는 할 수 없는 변경입니다.')
  return ok(replace({ ...part, active, version: part.version + 1 }))
}

/** 81 — 확인 순서: 400 형식 → 404 → 409 version → 409 사용 안 함(들이는 유형만) → 409 INSUFFICIENT_STOCK·400 상한(현재고 기준) */
export function mockCreateMovement(partId: number, body: MovementCreateRequest): MockResponse {
  const versionBad = versionCheck(body.version)
  if (versionBad) return versionBad
  const kind = MANUAL_TYPES.find((t) => t.value === body.type)
  const part0 = find(partId)
  const fieldErrors: Array<{ field: string; reason: string }> = []
  if (!kind) fieldErrors.push({ field: 'type', reason: '입출고 유형을 골라 주세요.' })
  if (kind) {
    const qtyError = quantityValueError(body.quantity, unitOrAny(part0), { positive: kind.sign !== 0 })
    if (qtyError) fieldErrors.push({ field: 'quantity', reason: qtyError })
  }
  if (typeof body.memo === 'string' && body.memo.trim().length > TEXT_LIMITS.memo) {
    fieldErrors.push({ field: 'memo', reason: `${TEXT_LIMITS.memo}자 이하로 입력해 주세요.` })
  }
  if (fieldErrors.length > 0) return invalid(fieldErrors)
  const part = part0
  if (!part || !kind) return notFound()
  if (body.version !== part.version) return conflictVersion()
  // 확정값 5: 사용 안 함 부품은 줄이는 쪽(폐기·공급업체 반품·실사 조정)만 — 남은 재고 정리. 들이는 것은 다시 쓰기(80) 뒤
  if (!part.active && kind.sign > 0) return error(409, 'INVALID_STATUS_TRANSITION', '지금 상태에서는 할 수 없는 변경입니다.')

  const before = part.currentQuantity
  const after = kind.sign === 0 ? body.quantity : round2(before + kind.sign * body.quantity)
  if (after < 0) {
    return error(409, 'INSUFFICIENT_STOCK', '재고가 부족합니다. 현재고를 확인해 주세요.', [], { partId, available: before })
  }
  // 확정값 6: 현재고를 알아야 판정하므로 재고 부족과 같은 자리에서 본다
  if (after > MAX_QUANTITY) return invalid([{ field: 'quantity', reason: '현재고와 합쳐 99,999.99를 넘을 수 없습니다.' }])
  const now = seoulDateTime(new Date())
  const movement: Movement = {
    movementId: state.nextMoveId++,
    type: body.type as ManualMovementType,
    delta: round2(after - before),
    beforeQuantity: before,
    afterQuantity: after,
    staffName: OWNER,
    vehicleId: null,
    plateNumber: null,
    visitKey: null,
    memo: trimOrNull(body.memo),
    createdAt: now,
  }
  state.moves.set(partId, [...(state.moves.get(partId) ?? []), movement])
  const next = replace({
    ...part,
    currentQuantity: after,
    stockStatus: judge(after, part.safetyQuantity),
    // 확정 10: 구매 입고·반품 입고만 마지막 입고를 바꾼다(실사 조정으로 늘어도 그대로)
    lastInAt: body.type === 'PURCHASE_IN' || body.type === 'RETURN_IN' ? now : part.lastInAt,
    version: part.version + 1,
  })
  return ok({ part: next, movement })
}

/** 82 — 최신순 → movementId 내림차순 */
export function mockListMovements(partId: number, params: MovementListParams = {}): MockResponse {
  // 서버 순서: 날짜 형식(쿼리 읽기) → 쪽 → from > to → 404
  for (const field of ['from', 'to'] as const) {
    const value = params[field]
    if (value !== undefined && !isValidDate(value)) return invalid([{ field, reason: '형식이 올바르지 않습니다.' }])
  }
  const bad = pageCheck(params.page, params.size)
  if (bad) return bad
  for (const field of ['from', 'to'] as const) {
    if (isOutsideQueryDateRange(params[field])) return invalid([{ field, reason: QUERY_DATE_RANGE_ERROR }])
  }
  if (params.from && params.to && params.from > params.to) return invalid([{ field: 'from', reason: '시작일은 종료일보다 늦을 수 없습니다.' }])
  if (!find(partId)) return notFound()
  const day = (iso: string) => iso.slice(0, 10)
  const list = [...(state.moves.get(partId) ?? [])]
    .filter((m) => !params.from || day(m.createdAt) >= params.from)
    .filter((m) => !params.to || day(m.createdAt) <= params.to)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.movementId - a.movementId)
  return ok(page(list, params.page ?? 0, params.size ?? 20))
}
