// 개발용 Mock (CONVENTIONS 7장 「Mock」). 08 10~13의 사본이며 계약의 기준은 08이다.
// 값은 07 7.2 A 정비소 시드의 「기대」 칸과 08 JSON 예시를 오늘(D) = 2026-11-24(08 0.1 예시 값)로 옮긴 고정 값이다.
//   - item-status.json: 차량 id → 08 10 data (주행거리 없이 부른 결과). 상태·다음 정비일·다음 km는 시드 기대값을 적은 것이다(Mock이 계산하지 않음).
//     꼬리표(F-CYC-02)도 시드 기대값을 적었다: 11바0006(차량 6) 엔진오일 "지난 방문 거절", 33아0008(차량 8) 타이어 "지난 점검 주의".
//     33아0008의 점검 결과 "주의"·메모는 07 7.2 시드(backend#94, db/seed V2 반영)와 같은 문구다.
//   - item-status-preview.json: 차량 id → mileage → 그 mileage에서 **바뀌는 항목만** (저장 전 미리보기, F-VIS-01).
//     08 10 JSON 예시 하나뿐이다: 차량 4(78라0004, 시나리오 B)에 55,000 → 엔진오일 도래(KM, T8).
//     나머지 항목은 item-status.json의 같은 차량 값을 그대로 쓴다(복사본을 두지 않아 한 곳만 고친다, CONVENTIONS 11장).
//   - visits.json: 차량 id → 08 11 items[] 전체(최신순). 차량 10의 첫 방문은 08 11 JSON 예시와 같다.
//     P0-나머지 source·inspectResult를 더했다(외부만 CUSTOMER_STATEMENT, 점검 결과는 33아0008의 마지막 점검만 CAUTION).
//     #34: 모든 기록에 version·edited·staff(방문의 담당과 같음). 기록 16(차량 10)만 수정 1회 뒤 모양(version 1·edited) — 38은 08 38 예시 첫 수정의 주행거리 보완만(메모는 07 시드대로 null).
//   - items.json: 08 13 JSON 예시 그대로.
// 로그인은 A 정비소 기준이고, A에 없는 차량 id(B 정비소 차량 12 포함, 07 7.4)는 404 NOT_FOUND(격리).
// 응답 함수는 상태를 쌓지 않는다(저장해도 이력에 더하지 않음 — 프론트에 데이터를 쌓지 않음).
// api.ts만 동적 import()로 부른다. 화면·pages는 import하지 않는다.

import type { FieldError, MockResponse } from '@/shared/api/client'
import type { ItemCreateRequest, ItemStatusItem, ItemStatusResponse, ItemUpdateRequest, RecordUpdateRequest, Visit, VisitListParams, VisitSaveRequest } from '../types'
import itemStatusPreviewFixture from './item-status-preview.json'
import itemStatusFixture from './item-status.json'
import itemsOk from './items.json'
import visitsFixture from './visits.json'
// 07 3.7 visit_key CHAR(36) 형식 — 화면(parseVisitKey)과 같은 한 벌, 서버 MaintenanceService.VISIT_KEY와 같은 UUID 8-4-4-4-12
import { VISIT_KEY_PATTERN } from '../visitDetailFlow'
import { ITEM_LIMIT } from '../itemCycleForm'
import { partsBeanErrors, partsUsageError } from './visitParts'

const ITEM_STATUS = itemStatusFixture as Record<string, ItemStatusResponse>
/** 차량 id → mileage → 바뀌는 항목만 (itemId로 item-status.json 위에 덮어쓴다) */
export type ItemStatusPreviewFixture = Record<string, Record<string, { items: ItemStatusItem[] }>>
const ITEM_STATUS_PREVIEW = itemStatusPreviewFixture as ItemStatusPreviewFixture
const VISITS = visitsFixture as Record<string, Visit[]>
const ACTIVE_ITEM_IDS = new Set(itemsOk.data.filter((item) => item.active).map((item) => item.itemId))

/**
 * 07 7.2 차량 표에서 비어 있는 값(D-58 저장 조건 확인용). 90마0005는 주행거리, 66카0011은 연식·주행거리가 비어 있다.
 * 저장해도 채우지 않는다(상태를 쌓지 않음).
 */
const VEHICLE_MISSING: Record<number, { modelYear: boolean; latestMileage: boolean }> = {
  5: { modelYear: false, latestMileage: true },
  11: { modelYear: true, latestMileage: true },
}

const MIN_MODEL_YEAR = 1980
const MAX_MILEAGE = 2_000_000
const DEFAULT_SIZE = 20
const MAX_SIZE = 50
const SAVED_VISIT_KEY = '3f1c2b9e-0000-4000-8000-000000000012' // 08 12 응답 예시

/** 서버 문구와 같게 (chagok-backend MaintenanceService·ItemStatusService·VisitSaveRequest·CustomerService) */
const M = {
  REQUIRED: '필수 입력입니다.',
  RECORDS_EMPTY: '기록할 항목을 1개 이상 넣어 주세요.',
  MEMO_MAX: '200자 이하로 입력해 주세요.',
  VISIT_DATE_FUTURE: '오늘 이전 날짜만 입력할 수 있습니다.',
  DUPLICATE_ITEM: '같은 항목을 두 번 넣을 수 없습니다.',
  ITEM_NOT_USABLE: '사용할 수 없는 항목입니다.',
  MODEL_YEAR_EMPTY: '차량의 연식이 비어 있어 입력해 주세요.',
  MILEAGE_EMPTY: '차량의 주행거리가 비어 있어 입력해 주세요.',
  QUERY_MILEAGE_RANGE: '0 이상 2,000,000 이하의 정수여야 합니다.',
  TYPE_MISMATCH: '형식이 올바르지 않습니다.',
  MILEAGE_RANGE: '0 이상 2,000,000 이하로 입력해 주세요.',
  MECHANIC_NOT_IN_SHOP: '담당 정비사를 확인해 주세요.', // chagok-backend MaintenanceService.resolveMechanic (#102)
  VISIT_KEY_FORMAT: '방문 식별자 형식이 올바르지 않습니다.', // chagok-backend MaintenanceService.getVisit (55)
} as const

/** 07 7.1 A 정비소의 사장·정비사 id (08 36 예시와 같음). B 정비소 최사장(3)·없는 id는 X13 400 */
const SHOP_STAFF_IDS = new Set([1, 2])

function ok(data: unknown): MockResponse {
  return { status: 200, body: { success: true, data, error: null } }
}

function error(status: number, code: string, message: string, fieldErrors: FieldError[] = []): MockResponse {
  return { status, body: { success: false, data: null, error: { code, message, fieldErrors, details: null } } }
}

const invalid = (fieldErrors: FieldError[] = []) => error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)
const notFound = () => error(404, 'NOT_FOUND', '찾을 수 없습니다.')
const isOwnedVehicle = (vehicleId: number) => Object.prototype.hasOwnProperty.call(ITEM_STATUS, String(vehicleId))

/** 오늘(서울) "YYYY-MM-DD" — 방문일 검사에만 쓴다 */
function todaySeoul(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
}

/**
 * 08 10. mileage를 주면 범위만 확인하고 요청 값을 inputMileage로 돌려준다. 서버처럼 mileage 검사(400)가 차량 소속(404)보다 먼저.
 * 차량·mileage가 item-status-preview.json에 있으면(08 10 예시: 차량 4 · 55,000) 그 항목만 고정 값으로 바꿔 돌려준다(계산하지 않음).
 * LIMIT: km 판정은 흉내 내지 않는다 — 그 밖의 mileage는 항목 상태가 날짜 기준 그대로다(차량 4에 60,000을 넣어도 엔진오일 여유).
 */
export function mockGetItemStatus(vehicleId: number, mileage?: number | null): MockResponse {
  if (mileage != null && !Number.isInteger(mileage)) return invalid([{ field: 'mileage', reason: M.TYPE_MISMATCH }])
  if (mileage != null && (mileage < 0 || mileage > MAX_MILEAGE)) {
    return invalid([{ field: 'mileage', reason: M.QUERY_MILEAGE_RANGE }])
  }
  if (!isOwnedVehicle(vehicleId)) return notFound()
  const base = ITEM_STATUS[String(vehicleId)]
  const overrides = mileage == null ? undefined : ITEM_STATUS_PREVIEW[String(vehicleId)]?.[String(mileage)]?.items
  const items = overrides ? base.items.map((item) => overrides.find((o) => o.itemId === item.itemId) ?? item) : base.items
  return ok({ ...base, inputMileage: mileage ?? null, items })
}

/** 08 11 — 서버와 같은 순서: 쿼리 형식(page·size·itemId·from·to) → from>to(400 from) → 차량 소속(404, X2) (chagok-docs#317 03-2) */
export function mockGetVisits(vehicleId: number, params: VisitListParams = {}): MockResponse {
  const page = params.page ?? 0
  const requested = params.size ?? DEFAULT_SIZE
  if (!Number.isInteger(page)) return invalid([{ field: 'page', reason: '형식이 올바르지 않습니다.' }])
  if (!Number.isInteger(requested)) return invalid([{ field: 'size', reason: '형식이 올바르지 않습니다.' }])
  if (page < 0) return invalid([{ field: 'page', reason: '0 이상이어야 합니다.' }])
  if (requested <= 0) return invalid([{ field: 'size', reason: '1 이상이어야 합니다.' }])
  const size = Math.min(requested, MAX_SIZE)
  // 형식 오류는 서버처럼 그 쿼리 이름의 400(0.3 타입 불일치)
  if (params.itemId !== undefined && !Number.isInteger(params.itemId)) return invalid([{ field: 'itemId', reason: '형식이 올바르지 않습니다.' }])
  if (params.from && !isIsoDate(params.from)) return invalid([{ field: 'from', reason: '형식이 올바르지 않습니다.' }])
  if (params.to && !isIsoDate(params.to)) return invalid([{ field: 'to', reason: '형식이 올바르지 않습니다.' }])
  if (params.from && params.to && params.from > params.to) return invalid([{ field: 'from', reason: '시작일은 종료일보다 늦을 수 없습니다.' }])
  if (!isOwnedVehicle(vehicleId)) return notFound()

  const all = VISITS[String(vehicleId)] ?? []
  // 서버처럼 필터(03-2): 방문일 기준 기간, 항목은 그 항목 기록이 있는 방문만·기록도 그 항목만(방문 머리 값은 그대로)
  const matched = all
    .filter((visit) => (!params.from || visit.visitDate >= params.from) && (!params.to || visit.visitDate <= params.to))
    .map((visit) => (params.itemId === undefined ? visit : { ...visit, records: visit.records.filter((r) => r.itemId === params.itemId) }))
    .filter((visit) => visit.records.length > 0)
  // 서버처럼 범위 밖 쪽은 마지막 쪽(P2-E5 공통 목록 규약 chagok-docs#335, 응답 page가 실제 쪽)
  const totalPages = Math.ceil(matched.length / size)
  const shown = Math.min(page, Math.max(totalPages - 1, 0))
  return ok({
    items: matched.slice(shown * size, shown * size + size),
    page: shown,
    size,
    totalElements: matched.length,
    totalPages,
    // 서버처럼 외부 기록만 있는 방문은 방문 횟수에서 뺀다(05 POL-45, chagok-docs#317 ⑳). 필터와 무관
    visitCount: all.filter((visit) => visit.records.some((r) => r.type !== 'EXTERNAL')).length,
    recordCount: matched.reduce((sum, visit) => sum + visit.records.length, 0),
  })
}

/**
 * 08 55 방문 한 건 (P1-보완 03-3) — 서버와 같은 순서: visitKey 형식 400(field visitKey) → 차량 소속 404(X2) →
 * 그 차량에 그 방문이 없으면 404(다른 차량의 방문 포함). 응답은 visits.json의 그 방문(11 items[] 한 건) 그대로.
 */
export function mockGetVisit(vehicleId: number, visitKey: string): MockResponse {
  if (!VISIT_KEY_PATTERN.test(visitKey)) return invalid([{ field: 'visitKey', reason: M.VISIT_KEY_FORMAT }])
  if (!isOwnedVehicle(vehicleId)) return notFound()
  const visit = (VISITS[String(vehicleId)] ?? []).find((v) => v.visitKey === visitKey)
  return visit ? ok(visit) : notFound()
}

/** YYYY-MM-DD이고 실제 있는 날짜인지 (서버 ISO.DATE 바인딩과 같게 2026-13-01·20261231은 거부) */
function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

/** 08 12 요청을 형식 검사 전에 느슨하게 읽기 위한 모양 (빠진 필드·null이 올 수 있음) */
type LooseVisitSave = Partial<VisitSaveRequest> & {
  records?: Array<Partial<VisitSaveRequest['records'][number]>>
}

/**
 * 08 12 — 검사 순서는 서버(chagok-backend#32·#102)와 같다: 형식(필수·길이) → 차량 소속(404, X5) → 방문일·외부 정비일 →
 * 항목 중복 → 쓰는 항목(X11) → 담당 정비사(X13, #62) → 차량이 비어 있을 때 필수(D-58, 교체·점검이 있을 때만) → 연식·주행거리 범위
 * → (P2-E4 2단계) 사용 부품 `parts`(visitParts.ts — 400 형식·404 부품·400 사용 안 함·409 INSUFFICIENT_STOCK).
 * P0-나머지: 외부·거절·점검 결과(#29)와 담당 지정 mechanicId(#62)를 받는다.
 * 구분과 맞지 않는 값은 서버와 같이 400이다(chagok-docs#176): externalDate·externalMileage는 외부일 때만, inspectResult는 점검일 때만 보낼 수 있고,
 * inspectResult 값은 GOOD·CAUTION만 받는다. 틀린 필드는 모두 모아 알린다(`records[i].<필드>`).
 */
export function mockSaveVisit(vehicleId: number, body: VisitSaveRequest): MockResponse {
  const request = (body ?? {}) as LooseVisitSave
  const records = Array.isArray(request.records) ? request.records : []

  // 1. 형식 (VisitSaveRequest의 Bean Validation)
  const format: FieldError[] = []
  if (!request.visitDate) format.push({ field: 'visitDate', reason: M.REQUIRED })
  if (records.length === 0) format.push({ field: 'records', reason: M.RECORDS_EMPTY })
  // LIMIT: JSON을 읽을 수 없는 값(없는 type 값·날짜 형식 오류 → 400 + 빈 fieldErrors)은 types.ts가 막으므로 흉내 내지 않는다
  records.forEach((r, i) => {
    if (r == null) {
      format.push({ field: `records[${i}]`, reason: M.REQUIRED })
      return
    }
    if (r.itemId == null) format.push({ field: `records[${i}].itemId`, reason: M.REQUIRED })
    if (r.type == null) format.push({ field: `records[${i}].type`, reason: M.REQUIRED })
    if (typeof r.memo === 'string' && r.memo.length > 200) format.push({ field: `records[${i}].memo`, reason: M.MEMO_MAX })
  })
  // P2-E4 2단계 `parts`의 @Valid 형식도 같은 단계에서 모아 알린다(visitParts.ts)
  format.push(...partsBeanErrors(request.parts))
  if (format.length > 0) return invalid(format)

  // 2. 차량 소속
  if (!isOwnedVehicle(vehicleId)) return notFound()

  // 3. 방문일: 오늘 이전·오늘. 외부 정비일: 외부면 필수, 미래 불가 (F-MNT-02)
  const today = todaySeoul()
  if ((request.visitDate as string) > today) return invalid([{ field: 'visitDate', reason: M.VISIT_DATE_FUTURE }])
  const external: FieldError[] = []
  records.forEach((r, i) => {
    if (r.type === 'EXTERNAL') {
      if (!r.externalDate) external.push({ field: `records[${i}].externalDate`, reason: M.REQUIRED })
      else if (r.externalDate > today) external.push({ field: `records[${i}].externalDate`, reason: M.VISIT_DATE_FUTURE })
      const km = r.externalMileage
      if (km != null && (!Number.isInteger(km) || km < 0 || km > MAX_MILEAGE)) {
        external.push({ field: `records[${i}].externalMileage`, reason: '0 ~ 2,000,000 사이로 입력해 주세요.' })
      }
    } else {
      if (r.externalDate != null) external.push({ field: `records[${i}].externalDate`, reason: '외부 기록일 때만 입력할 수 있습니다.' })
      if (r.externalMileage != null) external.push({ field: `records[${i}].externalMileage`, reason: '외부 기록일 때만 입력할 수 있습니다.' })
    }
    if (r.inspectResult != null) {
      if (r.type !== 'INSPECT') external.push({ field: `records[${i}].inspectResult`, reason: '점검일 때만 입력할 수 있습니다.' })
      else if (r.inspectResult !== 'GOOD' && r.inspectResult !== 'CAUTION') {
        external.push({ field: `records[${i}].inspectResult`, reason: 'GOOD 또는 CAUTION만 입력할 수 있습니다.' })
      }
    }
  })
  if (external.length > 0) return invalid(external)

  // 4. 같은 항목 중복
  const seen = new Set<number>()
  const duplicates: FieldError[] = []
  records.forEach((r, i) => {
    if (seen.has(r.itemId as number)) duplicates.push({ field: `records[${i}].itemId`, reason: M.DUPLICATE_ITEM })
    seen.add(r.itemId as number)
  })
  if (duplicates.length > 0) return invalid(duplicates)

  // 5. 그 정비소의 쓰는 항목 (없음·남의 것·쓰지 않음 모두 같은 응답, X11)
  if (records.some((r) => !ACTIVE_ITEM_IDS.has(r.itemId as number))) {
    return invalid([{ field: 'records[].itemId', reason: M.ITEM_NOT_USABLE }])
  }

  // 6. 담당 정비사 (P0-나머지, X13): 없음·남의 정비소 직원 모두 같은 400. 보내지 않으면 저장한 계정(서버)
  if (request.mechanicId != null && !SHOP_STAFF_IDS.has(request.mechanicId)) {
    return invalid([{ field: 'mechanicId', reason: M.MECHANIC_NOT_IN_SHOP }])
  }

  // 7. 차량에 비어 있는 연식·주행거리 (D-58) — 요청에 교체·점검이 있을 때만 (08 12)
  const needsVehicleInfo = records.some((r) => r.type === 'REPLACE' || r.type === 'INSPECT')
  const missing = needsVehicleInfo ? VEHICLE_MISSING[vehicleId] : undefined
  const modelYear = request.vehicle?.modelYear ?? null
  const mileage = request.mileage ?? null
  const required: FieldError[] = []
  if (missing?.modelYear && modelYear == null) required.push({ field: 'vehicle.modelYear', reason: M.MODEL_YEAR_EMPTY })
  if (missing?.latestMileage && mileage == null) required.push({ field: 'mileage', reason: M.MILEAGE_EMPTY })
  if (required.length > 0) return invalid(required)

  // 8. 연식·주행거리 범위 (08 0.1)
  const currentYear = Number(today.slice(0, 4))
  if (modelYear != null && (modelYear < MIN_MODEL_YEAR || modelYear > currentYear + 1)) {
    return invalid([{ field: 'vehicle.modelYear', reason: `${MIN_MODEL_YEAR}년부터 ${currentYear + 1}년까지 입력할 수 있습니다.` }])
  }
  if (mileage != null && (!Number.isInteger(mileage) || mileage < 0 || mileage > MAX_MILEAGE)) {
    return invalid([{ field: 'mileage', reason: M.MILEAGE_RANGE }])
  }

  // 9. 사용 부품 (P2-E4 2단계) — 서버는 기록을 저장한 같은 트랜잭션에서 차감하고, 걸리면 기록까지 모두 되돌린다
  const partsFailure = partsUsageError(request.parts)
  if (partsFailure) return partsFailure

  return ok({ vehicleId, visitKey: SAVED_VISIT_KEY, savedCount: records.length })
}

/** 08 13 — 로그인한 정비소(A)의 항목만 */
export function mockGetItems(): MockResponse {
  return { status: 200, body: itemsOk }
}

/**
 * 08 56 새 항목 추가 (P1-보완 03-4) — 서버와 같은 순서: 형식·범위(400, 필드마다) → 상한 12개(400 name) → 같은 이름(409 CONFLICT).
 * 상태를 쌓지 않는다: 늘 items.json 6개 기준으로 판단하고 CUSTOM_1·순서 7을 돌려준다(다시 불러도 목록에 남지 않음 — 개발용 LIMIT).
 */
export function mockCreateItem(body: ItemCreateRequest): MockResponse {
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const fieldErrors: FieldError[] = []
  if (!name) fieldErrors.push({ field: 'name', reason: M.REQUIRED })
  else if (name.length > 30) fieldErrors.push({ field: 'name', reason: '30자 이하로 입력해 주세요.' })
  for (const field of ['cycleMonths', 'cycleKm'] as const) {
    const value = body[field]
    if (value == null) fieldErrors.push({ field, reason: M.REQUIRED })
    else if (value < 1) fieldErrors.push({ field, reason: '1 이상이어야 합니다.' })
    else if (field === 'cycleMonths' && value > 32767) fieldErrors.push({ field, reason: '32767 이하여야 합니다.' })
  }
  if (fieldErrors.length > 0) return invalid(fieldErrors)
  if (itemsOk.data.length >= MAX_ITEMS) return invalid([{ field: 'name', reason: `항목은 ${MAX_ITEMS}개까지 만들 수 있습니다.` }])
  if (itemsOk.data.some((item) => item.name === name)) return error(409, 'CONFLICT', '이미 사용 중인 값입니다.')
  return ok({ itemId: 7, code: 'CUSTOM_1', name, cycleMonths: body.cycleMonths, cycleKm: body.cycleKm, active: true, sortOrder: 7 })
}

/** 08 56 항목 수 상한 — 화면 상수(itemCycleForm ITEM_LIMIT, 서버 ItemService.MAX_ITEMS와 같음) 한 곳을 쓴다 */
const MAX_ITEMS = ITEM_LIMIT

/**
 * 08 27 (P1, #115) — 검사만 하고 바뀐 항목 하나를 돌려준다. 위 원칙대로 상태를 쌓지 않아, 13을 다시 부르면 처음 값이다
 * (화면은 27 응답으로 그 줄을 바꾼다). 검사·문구는 백엔드 27(chagok-backend#174 ItemUpdateRequest·ItemService)과 같다:
 * 개월 1~32767·km 1 이상, 보낸 값이 하나도 없으면 400(field body), 없는 항목 404.
 * LIMIT: Mock은 로그인 계정을 모른다 — 정비사 토큰의 403 FORBIDDEN은 백엔드 연결로 확인한다.
 */
export function mockUpdateItem(itemId: number, body: ItemUpdateRequest): MockResponse {
  if (body.cycleMonths === undefined && body.cycleKm === undefined && body.active === undefined) {
    return invalid([{ field: 'body', reason: '바꿀 값을 하나 이상 보내야 합니다.' }])
  }
  const fieldErrors: FieldError[] = []
  for (const field of ['cycleMonths', 'cycleKm'] as const) {
    const value = body[field]
    if (value === undefined) continue
    if (value < 1) fieldErrors.push({ field, reason: '1 이상이어야 합니다.' })
    else if (field === 'cycleMonths' && value > 32767) fieldErrors.push({ field, reason: '32767 이하여야 합니다.' })
  }
  if (fieldErrors.length > 0) return invalid(fieldErrors)
  const item = itemsOk.data.find((i) => i.itemId === itemId)
  if (!item) return notFound()
  return ok({ ...item, ...body })
}

// ---- 37·38 정비 기록 수정·수정 이력 (P0-나머지 #34, 08 7.1 37·38) ----
// 상태를 쌓지 않는다(위 원칙): 37은 검사만 하고 { recordId, vehicleId, version + 1 }을 돌려줄 뿐 visits.json을 바꾸지 않는다.
// 문구는 chagok-backend#39(PR #115) MaintenanceService·ErrorCode와 같다.
// LIMIT: Mock은 로그인 계정을 모른다 — 사장으로 보고(권한·기간 403 없음) 정비사 권한·3일 기간은 백엔드 연결로 확인한다.

const EDIT_M = {
  DATE_FUTURE: '오늘 이전 날짜만 입력할 수 있습니다.',
  MILEAGE_RANGE: '0 ~ 2,000,000 사이로 입력해 주세요.',
  INSPECT_RESULT_VALUE: 'GOOD 또는 CAUTION만 입력할 수 있습니다.',
  INSPECT_ONLY: '점검일 때만 입력할 수 있습니다.',
  UNCHANGED: '바뀐 항목이 없습니다.',
  DUPLICATE_IN_VISIT: '같은 방문에 같은 항목을 두 번 넣을 수 없습니다.',
  CONCURRENT: '다른 직원이 먼저 수정했습니다. 최신 내용을 다시 불러와 주세요.',
} as const

/**
 * 08 37 요청 표 순서 (바뀐 것 없음 400의 fieldErrors 필드를 정한다). 사유(reason)는 바꾸는 필드가 아니라 세지 않는다
 * — chagok-backend#39(PR #115) MaintenanceService와 같다. 08 문구는 미정(계약 점검 ❓, 2026-11-27).
 */
const EDIT_FIELD_ORDER = ['recordDate', 'mileage', 'type', 'itemId', 'inspectResult', 'memo', 'mechanicId'] as const

function findOwnedRecord(recordId: number): { vehicleId: number; visit: Visit; record: Visit['records'][number] } | null {
  for (const [vehicleId, visits] of Object.entries(VISITS)) {
    for (const visit of visits) {
      const record = visit.records.find((r) => r.recordId === recordId)
      if (record) return { vehicleId: Number(vehicleId), visit, record }
    }
  }
  return null
}

/** 08 37 — 서버가 확인하는 순서대로: 형식 → 소유(404) → version(409) → itemId·mechanicId → 구분·점검 결과 → 바뀐 것 없음 → 같은 방문 항목 중복 */
export function mockUpdateRecord(recordId: number, body: RecordUpdateRequest): MockResponse {
  // ① 형식
  // version 누락은 그 필드 오류, 숫자가 아니면 본문을 읽지 못한 것과 같아 fieldErrors [] (08 0.2, 백엔드와 같음)
  if (body?.version === undefined || body.version === null) return invalid([{ field: 'version', reason: M.REQUIRED }])
  if (typeof body.version !== 'number' || !Number.isInteger(body.version)) return invalid([])
  const format: FieldError[] = []
  if (body.recordDate !== undefined && body.recordDate > todaySeoul()) format.push({ field: 'recordDate', reason: EDIT_M.DATE_FUTURE })
  if (body.mileage !== undefined && (!Number.isInteger(body.mileage) || body.mileage < 0 || body.mileage > MAX_MILEAGE)) {
    format.push({ field: 'mileage', reason: EDIT_M.MILEAGE_RANGE })
  }
  if (body.inspectResult !== undefined && body.inspectResult !== 'GOOD' && body.inspectResult !== 'CAUTION') {
    format.push({ field: 'inspectResult', reason: EDIT_M.INSPECT_RESULT_VALUE })
  }
  if (body.memo !== undefined && body.memo.length > 200) format.push({ field: 'memo', reason: M.MEMO_MAX })
  if (body.reason !== undefined && body.reason.length > 200) format.push({ field: 'reason', reason: M.MEMO_MAX })
  if (format.length > 0) return invalid(format)
  // ② 소유 (A 정비소 기록만, X14)
  const found = findOwnedRecord(recordId)
  if (!found) return notFound()
  const { vehicleId, visit, record } = found
  // ③ version
  if (body.version !== record.version) return error(409, 'CONCURRENT_MODIFICATION', EDIT_M.CONCURRENT)
  // ④ itemId·mechanicId (X11·X13)
  if (body.itemId !== undefined && !ACTIVE_ITEM_IDS.has(body.itemId)) return invalid([{ field: 'itemId', reason: M.ITEM_NOT_USABLE }])
  if (body.mechanicId !== undefined && !SHOP_STAFF_IDS.has(body.mechanicId)) {
    return invalid([{ field: 'mechanicId', reason: M.MECHANIC_NOT_IN_SHOP }])
  }
  // ⑤ 구분·점검 결과 짝 (수정 뒤 값)
  const type = body.type ?? record.type
  if (body.inspectResult !== undefined && type !== 'INSPECT') return invalid([{ field: 'inspectResult', reason: EDIT_M.INSPECT_ONLY }])
  // ⑥ 지금 값과 같은 필드를 뺀 뒤 바뀐 것이 있는지 (기록별 주행거리와 비교, 08 11 records[].mileage)
  const changed =
    (body.recordDate !== undefined && body.recordDate !== record.date) ||
    (body.mileage !== undefined && body.mileage !== record.mileage) ||
    (body.type !== undefined && body.type !== record.type) ||
    (body.itemId !== undefined && body.itemId !== record.itemId) ||
    (body.inspectResult !== undefined && body.inspectResult !== record.inspectResult) ||
    (body.memo !== undefined && (body.memo.trim() || null) !== record.memo) || // 백엔드 blankToNull과 같게 앞뒤 공백을 자르고 비교
    (body.mechanicId !== undefined && body.mechanicId !== record.staff.staffId)
  if (!changed) {
    const first = EDIT_FIELD_ORDER.find((field) => body[field] !== undefined) ?? 'recordDate'
    return invalid([{ field: first, reason: EDIT_M.UNCHANGED }])
  }
  // ⑦ 같은 방문 항목 중복 (H7)
  const itemId = body.itemId ?? record.itemId
  if (visit.records.some((r) => r.recordId !== record.recordId && r.itemId === itemId)) {
    return invalid([{ field: 'itemId', reason: EDIT_M.DUPLICATE_IN_VISIT }])
  }
  return ok({ recordId, vehicleId, version: record.version + 1 })
}

/** 08 38 — 기록 16은 수정 한 건(visits.json의 version 1·edited와 같음). 11 Mock은 07 7.2 시드 그대로라(주행거리·메모 null) 08 38 예시(null → 52000·"합성유 사용")
 *  대신 수정 뒤 값이 지금 11 값과 맞는 메모 지우기로 둔다(계약 점검 ⚠️, 2026-11-27), 그 밖은 이력 없음. 남의 기록은 404(X14) */
export function mockGetRecordRevisions(recordId: number): MockResponse {
  if (!findOwnedRecord(recordId)) return notFound()
  if (recordId !== 16) return ok({ items: [] })
  return ok({
    items: [
      {
        revisionNo: 1,
        changedAt: '2026-11-25T10:05:00',
        changedBy: { staffId: 1, name: '박사장' },
        reason: '다른 차량 메모를 잘못 입력',
        changes: [{ field: 'memo', before: '합성유 사용', after: null }],
      },
    ],
  })
}
