// 개발용 Mock (CONVENTIONS 7장 「Mock」) — P2-E4 재고 1단계 계약 75~82 (chagok-docs#335 issuecomment-7396500191). 계약이 기준이다.
// A 정비소(차곡카센터)의 부품 12개. 다른 정비소 부품(partId 900)은 목록에 나오지 않고 상세·수정·입출고는 404(격리 시험용).
// 현재고는 이동 이력을 처음부터 더해 만든다 — 전후 수량과 현재고가 늘 맞는다(stock_movement가 유일한 수량 경로).
// stockStatus 판정은 서버 몫이라 여기서는 서버 흉내만 낸다(화면은 응답 값을 그대로 쓴다).
// 차량은 07 7.5 시드(A 정비소 차량 1~11, plateOf). 일시는 08 0.1 형식(서울, 시간대 표기 없음).
// 2단계(83·84): 방문 사용 부품을 visitKey별로 메모리에 두고, 84는 서버처럼 이전 목록과 비교해 STOCK 차이만 MAINTENANCE_CORRECTION으로 남긴다.
// LIMIT: 방문 기록은 maintenance Mock 몫이라 여기서는 모른다 — A 정비소 차량의 형식이 맞는 visitKey는 모두 있는 방문으로 본다
//   (그 차량에 없는 방문의 404는 실제 서버로 확인). 12로 저장한 사용 부품(maintenance Mock)은 여기 재고에 더해지지 않는다.
// LIMIT: Mock은 로그인 계정을 모른다. 다른 Mock과 같이 A 정비소 사장으로 본다 — 정비사 토큰의 403은 실제 서버로 확인한다.
// 바뀐 값은 메모리에만 둔다(새로 고치면 처음으로). api.ts만 동적 import()로 부른다.

import type { MockResponse } from '@/shared/api/client'
import { QUERY_DATE_RANGE_ERROR, isOutsideQueryDateRange, isValidDate } from '@/shared/lib/date'
import { MANUAL_TYPES, MAX_QUANTITY, TEXT_LIMITS, isCategory, quantityValueError, textError, type TextField } from '../inventoryRules'
import { MAX_USAGE_ROWS, USAGE_MSG, isUsageSource } from '../partUsageForm'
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
  Usage,
  UsageSource,
  VisitPartsRequest,
} from '../types'

interface SeedMove {
  type: MovementType
  delta: number
  daysAgo: number
  memo?: string
  /** 정비 사용(MAINTENANCE_OUT)만 — 그 방문의 차량번호·visitKey */
  plate?: string
  visitKey?: string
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

/**
 * 시드 방문 사용 부품 한 건(2단계): 55차0010(차량 10)의 maintenance Mock 방문 5eed…0015. STOCK 두 줄은 위 SEED의 MAINTENANCE_OUT 이동과 같은 수량이고
 * (현재고는 1단계와 같게 최초 재고를 그만큼 늘림), 고객 지참 와이퍼는 재고를 바꾸지 않아 이동이 없다(계약 2장 「STOCK만 재고를 줄임」).
 */
const SEED_VISIT_KEY = '5eed0000-0000-4000-8000-000000000015'
const SEED_USAGES: ReadonlyArray<{ vehicleId: number; visitKey: string; parts: Array<{ partNo: string; quantity: number; source: UsageSource }> }> = [
  { vehicleId: 10, visitKey: SEED_VISIT_KEY, parts: [
    { partNo: 'OIL-5W30', quantity: 4, source: 'STOCK' },
    { partNo: 'FLT-OIL-01', quantity: 1, source: 'STOCK' },
    { partNo: 'WPR-600', quantity: 2, source: 'CUSTOMER' },
  ] },
]

const SEED: SeedPart[] = [
  { partNo: 'OIL-5W30', name: '엔진오일 5W-30', category: 'OIL', manufacturer: '지크', spec: '합성유 API SP', unit: 'L', safety: 20, location: 'A-1', supplier: '한빛부품', moves: [
    { type: 'INITIAL', delta: 44, daysAgo: 40 },
    { type: 'MAINTENANCE_OUT', delta: -4, daysAgo: 30, plate: '55차0010', visitKey: SEED_VISIT_KEY },
    { type: 'DISPOSE', delta: -4.5, daysAgo: 20, memo: '불량·파손 폐기' },
    { type: 'PURCHASE_IN', delta: 20, daysAgo: 10 },
    { type: 'DISPOSE', delta: -5, daysAgo: 3, memo: '불량·파손 폐기' },
  ] },
  { partNo: 'FLT-OIL-01', name: '오일필터', category: 'FILTER', manufacturer: '보쉬', spec: null, unit: 'EA', safety: 10, location: 'A-2', supplier: '한빛부품', moves: [
    { type: 'INITIAL', delta: 16, daysAgo: 40 },
    { type: 'MAINTENANCE_OUT', delta: -1, daysAgo: 30, plate: '55차0010', visitKey: SEED_VISIT_KEY },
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

/** 방문 사용 부품 한 줄(maintenance_part_usage) */
interface UsageRow {
  partId: number
  quantity: number
  source: UsageSource
}
interface State {
  parts: Part[]
  moves: Map<number, Movement[]>
  /** visitKey → 그 방문의 사용 부품 */
  usages: Map<string, UsageRow[]>
  /** visitKey → 그 방문의 차량 (다른 차량 경로로 부르면 404) */
  visitVehicle: Map<string, number>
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
/**
 * 07 7.5 시드 A 정비소 차량 id → 차량번호(차량 12는 B 정비소 — 83·84는 404, 격리). 함수 선언 — 모듈을 읽을 때 build()가 먼저 부른다.
 * 다른 feature의 Mock(customer)을 import하지 않으므로 여기 따로 적는다.
 */
function plateOf(vehicleId: number): string | null {
  return ({
    1: '12가0001', 2: '34나0002', 3: '56다0003', 4: '78라0004', 5: '90마0005', 6: '11바0006',
    7: '22사0007', 8: '33아0008', 9: '44자0009', 10: '55차0010', 11: '66카0011',
  } as Record<number, string>)[vehicleId] ?? null
}
function vehicleIdOf(plate: string): number | null {
  for (let id = 1; id <= 11; id++) if (plateOf(id) === plate) return id
  return null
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
    let lastUsedAt: string | null = null
    for (const m of seed.moves) {
      const before = quantity
      quantity = round2(quantity + m.delta)
      const createdAt = daysAgoIso(m.daysAgo)
      // 확정 10: 마지막 입고 = 최초 재고(0보다 클 때)·구매 입고·반품 입고만
      if (m.delta > 0 && (m.type === 'INITIAL' || m.type === 'PURCHASE_IN' || m.type === 'RETURN_IN')) lastInAt = createdAt
      // 마지막 정비 사용 = 정비로 재고가 줄었을 때(BE PartUsageService — 차감 때만 갱신, 되돌림은 그대로)
      if (m.delta < 0 && (m.type === 'MAINTENANCE_OUT' || m.type === 'MAINTENANCE_CORRECTION')) lastUsedAt = createdAt
      list.push({
        movementId: moveId++,
        type: m.type,
        delta: m.delta,
        beforeQuantity: before,
        afterQuantity: quantity,
        staffName: OWNER,
        vehicleId: m.plate ? vehicleIdOf(m.plate) : null,
        plateNumber: m.plate ?? null,
        visitKey: m.visitKey ?? null,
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
  const usages = new Map<string, UsageRow[]>()
  const visitVehicle = new Map<string, number>()
  for (const visit of SEED_USAGES) {
    visitVehicle.set(visit.visitKey, visit.vehicleId)
    usages.set(visit.visitKey, visit.parts.map((u) => ({
      partId: parts.find((p) => p.partNo === u.partNo)!.partId,
      quantity: u.quantity,
      source: u.source,
    })))
  }
  return { parts, moves, usages, visitVehicle, nextPartId: 100, nextMoveId: moveId }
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

// ---- 2단계: 83·84 방문 사용 부품 (chagok-docs#335 계약 2·3장, BE MaintenanceService·PartUsageService와 같은 순서·문구) ----

const VISIT_KEY = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

/** 83·84 공통: visitKey 형식 400 → 차량 소유 404(B 정비소·없는 차량) → 다른 차량의 방문 404 */
function visitCheck(vehicleId: number, visitKey: string): MockResponse | null {
  if (!VISIT_KEY.test(visitKey)) return invalid([{ field: 'visitKey', reason: USAGE_MSG.VISIT_KEY }])
  if (plateOf(vehicleId) == null) return notFound()
  const owner = state.visitVehicle.get(visitKey)
  if (owner !== undefined && owner !== vehicleId) return notFound()
  return null
}

function toUsage(row: UsageRow): Usage {
  const part = state.parts.find((p) => p.partId === row.partId)!
  return { partId: row.partId, partNo: part.partNo, name: part.name, unit: part.unit, quantity: row.quantity, source: row.source }
}
const byPartId = (a: { partId: number }, b: { partId: number }) => a.partId - b.partId

/** 83 — 사용 부품이 없으면 빈 배열, partId 오름차순 */
export function mockGetVisitParts(vehicleId: number, visitKey: string): MockResponse {
  const bad = visitCheck(vehicleId, visitKey)
  if (bad) return bad
  const rows = [...(state.usages.get(visitKey) ?? [])].sort(byPartId)
  return ok({ visitKey, parts: rows.map(toUsage) })
}

/**
 * 84 — 서버 순서: 본문 형식(@Valid: parts 필수·20개·줄 필수 칸) → visitKey 형식 → 출처·수량(단위와 무관)·같은 partId
 * (형식 400은 소유 404보다 먼저 — 계약 4장·08 0.1, BE#255 f1369ec) → 차량 404 → 방문 404 → (권한 403은 LIMIT — 사장으로 봄) → 부품 404 → EA 정수 → 사용 안 함 부품(새 줄·바뀐 줄만 400) → partId 오름차순으로 재고 부족 409·상한 400.
 * 하나라도 걸리면 아무것도 바꾸지 않는다(한 트랜잭션). 정비 보정은 Part.version을 올리지 않는다(확정값 4).
 * LIMIT: 고객 상태를 모른다 — 익명화 고객 차량의 409 INVALID_STATUS_TRANSITION(계약 4장)은 흉내 내지 않는다(화면 처리는 fetch 모킹 시험, 실제는 서버).
 */
export function mockReplaceVisitParts(vehicleId: number, visitKey: string, body: VisitPartsRequest): MockResponse {
  const raw = (body ?? {}) as { parts?: unknown }
  const list = raw.parts
  const bean: Array<{ field: string; reason: string }> = []
  if (!Array.isArray(list)) bean.push({ field: 'parts', reason: USAGE_MSG.REQUIRED })
  else {
    if (list.length > MAX_USAGE_ROWS) bean.push({ field: 'parts', reason: USAGE_MSG.TOO_MANY_ROWS })
    list.forEach((u, i) => {
      if (u == null) {
        bean.push({ field: `parts[${i}]`, reason: USAGE_MSG.REQUIRED })
        return
      }
      for (const key of ['partId', 'quantity', 'source'] as const) {
        if ((u as Record<string, unknown>)[key] == null) bean.push({ field: `parts[${i}].${key}`, reason: USAGE_MSG.REQUIRED })
      }
    })
  }
  if (bean.length > 0) return invalid(bean)
  if (!VISIT_KEY.test(visitKey)) return invalid([{ field: 'visitKey', reason: USAGE_MSG.VISIT_KEY }])
  const inputs = list as UsageRow[]
  const format = usageFormatErrors(inputs)
  if (format.length > 0) return invalid(format)
  const bad = visitCheck(vehicleId, visitKey)
  if (bad) return bad
  return applyUsage(vehicleId, visitKey, inputs)
}

/** 단위와 무관한 형식 (출처·수량·같은 partId, 모아서 한 번에) — 서버 part.api requireUsageFormat */
function usageFormatErrors(inputs: UsageRow[]): Array<{ field: string; reason: string }> {
  const format: Array<{ field: string; reason: string }> = []
  const seen = new Set<number>()
  inputs.forEach((u, i) => {
    if (seen.has(u.partId)) format.push({ field: `parts[${i}].partId`, reason: USAGE_MSG.DUPLICATE })
    seen.add(u.partId)
    if (!isUsageSource(u.source)) format.push({ field: `parts[${i}].source`, reason: USAGE_MSG.SOURCE })
    const q = quantityValueError(u.quantity, 'L', { positive: true })
    if (q) format.push({ field: `parts[${i}].quantity`, reason: q })
  })
  return format
}

/** 형식 검사를 통과한 입력으로 부품 소유 → EA 정수 → 사용 안 함 → 재고 순서 */
function applyUsage(vehicleId: number, visitKey: string, inputs: UsageRow[]): MockResponse {
  // 1. 부품 소유 (없는 id·다른 정비소 = 같은 404)
  if (inputs.some((u) => !find(u.partId))) return notFound()
  // 2. EA 정수
  const units: Array<{ field: string; reason: string }> = []
  inputs.forEach((u, i) => {
    const q = quantityValueError(u.quantity, find(u.partId)!.unit, { positive: true })
    if (q) units.push({ field: `parts[${i}].quantity`, reason: q })
  })
  if (units.length > 0) return invalid(units)
  // 3. 사용 안 함 부품: 이미 남은 줄을 그대로 두거나 빼는 것만 통과
  const existing = new Map((state.usages.get(visitKey) ?? []).map((u) => [u.partId, u]))
  const inactive: Array<{ field: string; reason: string }> = []
  inputs.forEach((u, i) => {
    if (find(u.partId)!.active) return
    const old = existing.get(u.partId)
    if (!(old && old.quantity === u.quantity && old.source === u.source)) inactive.push({ field: `parts[${i}].partId`, reason: USAGE_MSG.INACTIVE })
  })
  if (inactive.length > 0) return invalid(inactive)
  // 4. 재고 (partId 오름차순 — 서버의 잠금 순서). 먼저 모두 계산하고, 걸리면 아무것도 바꾸지 않는다
  const next = new Map(inputs.map((u) => [u.partId, u]))
  const ids = [...new Set([...existing.keys(), ...next.keys()])].sort((a, b) => a - b)
  const changes: Array<{ part: Part; before: number; after: number }> = []
  for (const id of ids) {
    const part = find(id)!
    const old = existing.get(id)
    const now = next.get(id)
    const oldStock = old && old.source === 'STOCK' ? old.quantity : 0
    const newStock = now && now.source === 'STOCK' ? now.quantity : 0
    const delta = round2(oldStock - newStock)
    if (delta === 0) continue
    const after = round2(part.currentQuantity + delta)
    if (after < 0) {
      return error(409, 'INSUFFICIENT_STOCK', '재고가 부족합니다. 현재고를 확인해 주세요.', [], { partId: id, available: part.currentQuantity })
    }
    if (after > MAX_QUANTITY) return invalid([{ field: 'parts', reason: USAGE_MSG.OVER_MAX }])
    changes.push({ part, before: part.currentQuantity, after })
  }
  const nowIso = seoulDateTime(new Date())
  for (const { part, before, after } of changes) {
    state.moves.set(part.partId, [...(state.moves.get(part.partId) ?? []), {
      movementId: state.nextMoveId++,
      type: 'MAINTENANCE_CORRECTION',
      delta: round2(after - before),
      beforeQuantity: before,
      afterQuantity: after,
      staffName: OWNER,
      vehicleId,
      plateNumber: plateOf(vehicleId),
      visitKey,
      memo: null,
      createdAt: nowIso,
    }])
    replace({
      ...part,
      currentQuantity: after,
      stockStatus: judge(after, part.safetyQuantity),
      lastUsedAt: after < before ? nowIso : part.lastUsedAt,
    })
  }
  const rows = inputs.map((u) => ({ partId: u.partId, quantity: u.quantity, source: u.source })).sort(byPartId)
  state.usages.set(visitKey, rows)
  state.visitVehicle.set(visitKey, vehicleId)
  return ok({ visitKey, parts: rows.map(toUsage) })
}
