// 개발용 Mock (CONVENTIONS 7장 「Mock」). 08 05~09·22·23·(P1) 43~47의 사본이며 계약의 기준은 08이다.
// 값은 07 7.2 A 정비소 시드(고객 10명·차량 11대)와 08 JSON 예시. 실제 개인정보 없음.
// 로그인은 A 정비소 기준이고, A에 없는 id(B 정비소 고객 11·차량 12 포함, 07 7.4)는 404 NOT_FOUND(격리).
// 응답 함수는 상태를 쌓지 않는다(등록해도 목록에 더하지 않음 — 프론트에 데이터를 쌓지 않음).
// 그래서 07·09의 version은 늘 0이고, 22·23은 version 0이면 성공(+1을 돌려줌), 그 밖의 숫자면 409 CONCURRENT_MODIFICATION이다.
// 수정해도 다시 조회하면 시드 값으로 돌아온다(상태를 쌓지 않음).
// api.ts만 동적 import()로 부른다. 화면·pages는 import하지 않는다.

import type { FieldError, MockResponse } from '@/shared/api/client'
import { maskPhone } from '@/shared/lib/phoneMask'
import { MAX_MILEAGE, MIN_MODEL_YEAR, REGISTER_MESSAGES, modelYearRangeMessage } from '../registerFlow'
import type {
  ConsentHistoryEntry,
  CustomerCreateRequest,
  CustomerDetail,
  CustomerDetailVehicle,
  CustomerSearchItem,
  CustomerSearchParams,
  CustomerUpdateRequest,
  VehicleDetail,
  VehicleInput,
  VehicleListItem,
  VehicleListParams,
  VehicleModelItem,
  VehicleUpdateRequest,
} from '../types'
import customersOk from './customers.json'
import customerDetailOk from './customer-detail.json'
import vehicleDetailOk from './vehicle-detail.json'

/** A 정비소 고객 (최근 등록순) */
const CUSTOMERS = customersOk.data.items as CustomerSearchItem[]

/**
 * 07 7.2 차량 표의 차종·연식·최근 주행거리와 기대 상태(도래·임박 항목 수).
 * dueCount·soonCount는 07 7.2 「기대」 칸을 옮긴 고정 값이다(화면·Mock이 계산하지 않음).
 */
const VEHICLE_SPECS: Record<number, Omit<CustomerDetailVehicle, 'vehicleId' | 'plateNumber' | 'active'>> = {
  1: { model: '아반떼', modelYear: 2019, latestMileage: 40000, dueCount: 1, soonCount: 0 },
  2: { model: '쏘나타', modelYear: 2018, latestMileage: 60000, dueCount: 1, soonCount: 0 },
  3: { model: '그랜저', modelYear: 2017, latestMileage: 80000, dueCount: 0, soonCount: 1 },
  4: { model: 'K5', modelYear: 2020, latestMileage: 45000, dueCount: 0, soonCount: 0 },
  5: { model: '아반떼', modelYear: 2019, latestMileage: null, dueCount: 0, soonCount: 0 },
  6: { model: '투싼', modelYear: 2016, latestMileage: 70000, dueCount: 1, soonCount: 0 },
  7: { model: '쏘렌토', modelYear: 2018, latestMileage: 55000, dueCount: 0, soonCount: 0 },
  8: { model: '스포티지', modelYear: 2021, latestMileage: 30000, dueCount: 0, soonCount: 1 },
  9: { model: '아반떼', modelYear: 2015, latestMileage: 90000, dueCount: 1, soonCount: 0 },
  10: { model: '쏘나타', modelYear: 2018, latestMileage: 97000, dueCount: 0, soonCount: 1 },
  11: { model: 'K3', modelYear: null, latestMileage: null, dueCount: 0, soonCount: 0 },
}

/** 등록·차량 추가 응답에 쓰는 새 id (시드 다음 번호: 고객 11·차량 12는 B 정비소) */
const NEXT_CUSTOMER_ID = 12
const NEXT_VEHICLE_ID = 13

const DEFAULT_SIZE = 20
const MAX_SIZE = 50

function ok(data: unknown): MockResponse {
  return { status: 200, body: { success: true, data, error: null } }
}

function error(status: number, code: string, message: string, fieldErrors: FieldError[] = []): MockResponse {
  return { status, body: { success: false, data: null, error: { code, message, fieldErrors, details: null } } }
}

const invalid = (fieldErrors: FieldError[] = []) => error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)
const notFound = () => error(404, 'NOT_FOUND', '찾을 수 없습니다.')

/** 검색 비교용: 공백·하이픈 무시 (08 05) */
const searchKey = (text: string) => text.replace(/[\s-]/g, '')

export { maskPhone } // 규칙은 shared/lib/phoneMask.ts (14·15 Mock과 같이 씀)

/** 08 05 — 찾기는 실제 번호로, 응답의 phone은 가린 값(P0-나머지, 08 0.5) */
export function mockSearchCustomers(params: CustomerSearchParams = {}): MockResponse {
  // 쪽 나누기 오류는 서버(PageLimit)와 같은 fieldErrors
  const page = params.page ?? 0
  const requested = params.size ?? DEFAULT_SIZE
  if (!Number.isInteger(page)) return invalid([{ field: 'page', reason: '형식이 올바르지 않습니다.' }])
  if (!Number.isInteger(requested)) return invalid([{ field: 'size', reason: '형식이 올바르지 않습니다.' }])
  if (page < 0) return invalid([{ field: 'page', reason: '0 이상이어야 합니다.' }])
  if (requested <= 0) return invalid([{ field: 'size', reason: '1 이상이어야 합니다.' }])
  const size = Math.min(requested, MAX_SIZE)

  const keyword = searchKey(params.q ?? '')
  // (P1, D-56) 기본은 ACTIVE만, includeInactive면 INACTIVE도. 시드 고객은 모두 ACTIVE라 지금은 결과가 같다
  const visible = CUSTOMERS.filter((c) => c.status === 'ACTIVE' || params.includeInactive === true)
  const matched = keyword
    ? visible.filter(
        (c) =>
          searchKey(c.name).includes(keyword) ||
          searchKey(c.phone).includes(keyword) ||
          c.vehicles.some((v) => searchKey(v.plateNumber).includes(keyword)),
      )
    : visible

  // (P2-E5, chagok-docs#335) sort `필드,방향`: 검색 결과 전체를 정렬한 뒤 쪽을 자른다. 값 없음은 맨 뒤, 같은 값은 id 내림차순.
  // 점검 예정일(nextDueDate)은 Mock에 값이 없어 모두 「값 없음」(id 내림차순)이다. 범위 밖 쪽은 마지막 쪽(서버와 같다)
  const sort = parseMockSort(params.sort)
  if (sort === null) return invalid([{ field: 'sort', reason: '허용하지 않는 정렬입니다.' }])
  const sorted = [...matched].sort((a, b) => compareMock(sortKey(a, sort.field), sortKey(b, sort.field), sort.desc) || b.customerId - a.customerId)
  const totalPages = Math.ceil(sorted.length / size)
  const shown = Math.min(page, Math.max(totalPages - 1, 0))
  return ok({
    items: sorted.slice(shown * size, shown * size + size).map((c) => ({ ...c, phone: maskPhone(c.phone) })),
    page: shown,
    size,
    totalElements: sorted.length,
    totalPages,
    totalAll: visible.length,
  })
}

const MOCK_SORTS: Record<string, boolean> = {
  createdAt: true,
  lastVisitDate: true,
  name: false,
  visitCount: true,
  vehicleCount: true,
  nextDueDate: false,
}

function parseMockSort(raw: string | undefined): { field: string; desc: boolean } | null {
  return parseSortWith(raw, MOCK_SORTS)
}

function parseSortWith(raw: string | undefined, allowed: Record<string, boolean>): { field: string; desc: boolean } | null {
  if (!raw) return { field: 'createdAt', desc: true }
  const [field, dir, extra] = raw.split(',')
  if (extra !== undefined || !Object.prototype.hasOwnProperty.call(allowed, field)) return null
  if (dir === undefined) return { field, desc: allowed[field] }
  if (dir !== 'asc' && dir !== 'desc') return null
  return { field, desc: dir === 'desc' }
}

function sortKey(c: (typeof CUSTOMERS)[number], field: string): string | number | null {
  switch (field) {
    case 'createdAt': return c.customerId // Mock 고객은 id 순서로 등록됐다고 본다
    case 'name': return c.name
    case 'lastVisitDate': return c.lastVisitDate ?? null
    case 'visitCount': return c.visitCount ?? 0
    case 'vehicleCount': return c.vehicles.length
    default: return null
  }
}

function compareMock(a: string | number | null, b: string | number | null, desc: boolean): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1
  const c = a < b ? -1 : a > b ? 1 : 0
  return desc ? -c : c
}

const MOCK_VEHICLE_SORTS: Record<string, boolean> = {
  createdAt: true,
  lastVisitDate: true,
  modelYear: true,
  latestMileage: true,
  visitCount: true,
  nextDueDate: false,
  plateNumber: false,
}

/** 시드 차량을 차량 목록 줄로. 방문 값은 고객의 첫 차량에만 고객 값을 싣는다(Mock 근사 — 차량별 방문 시드가 없음), 다음 정비일은 없음 */
function vehicleRows(includeInactive: boolean): VehicleListItem[] {
  return CUSTOMERS.filter((c) => c.status === 'ACTIVE' || includeInactive).flatMap((c) =>
    c.vehicles.map((v, i) => {
      const spec = VEHICLE_SPECS[v.vehicleId]
      return {
        vehicleId: v.vehicleId,
        plateNumber: v.plateNumber,
        model: spec?.model ?? null,
        modelYear: spec?.modelYear ?? null,
        latestMileage: spec?.latestMileage ?? null,
        active: true,
        customerId: c.customerId,
        customerName: c.name,
        customerStatus: c.status,
        phone: c.phone,
        lastVisitDate: i === 0 ? (c.lastVisitDate ?? null) : null,
        visitCount: i === 0 ? (c.visitCount ?? 0) : 0,
        nextDueDate: null,
      }
    }),
  )
}

function vehicleSortKey(v: VehicleListItem, field: string): string | number | null {
  switch (field) {
    case 'createdAt': return v.vehicleId
    case 'plateNumber': return v.plateNumber
    case 'modelYear': return v.modelYear
    case 'latestMileage': return v.latestMileage
    case 'lastVisitDate': return v.lastVisitDate
    case 'visitCount': return v.visitCount
    default: return v.nextDueDate
  }
}

/** (P2-E5) 차량 목록 — 서버(BE 차량 목록)와 같은 규칙: q(차량번호·차종·고객 이름, 공백·하이픈·대소문자 무시), sort, 마지막 쪽, totalAll */
export function mockListVehicles(params: VehicleListParams = {}): MockResponse {
  const page = params.page ?? 0
  const requested = params.size ?? DEFAULT_SIZE
  if (!Number.isInteger(page) || page < 0) return invalid([{ field: 'page', reason: '0 이상이어야 합니다.' }])
  if (!Number.isInteger(requested) || requested <= 0) return invalid([{ field: 'size', reason: '1 이상이어야 합니다.' }])
  const size = Math.min(requested, MAX_SIZE)
  const sort = parseSortWith(params.sort, MOCK_VEHICLE_SORTS)
  if (sort === null) return invalid([{ field: 'sort', reason: '허용하지 않는 정렬입니다.' }])

  const all = vehicleRows(params.includeInactive === true)
  const keyword = searchKey(params.q ?? '').toLowerCase()
  const matched = keyword
    ? all.filter((v) => [v.plateNumber, v.model ?? '', v.customerName].some((text) => searchKey(text).toLowerCase().includes(keyword)))
    : all
  const sorted = [...matched].sort(
    (a, b) => compareMock(vehicleSortKey(a, sort.field), vehicleSortKey(b, sort.field), sort.desc) || b.vehicleId - a.vehicleId,
  )
  const totalPages = Math.ceil(sorted.length / size)
  const shown = Math.min(page, Math.max(totalPages - 1, 0))
  return ok({
    items: sorted.slice(shown * size, shown * size + size).map((v) => ({ ...v, phone: maskPhone(v.phone) })),
    page: shown,
    size,
    totalElements: sorted.length,
    totalPages,
    totalAll: all.length,
  })
}

/** 08 06 차량 칸 검사 (서버 검증 문구와 같게). prefix: 06은 `vehicle.`, 08은 없음 */
function vehicleFieldErrors(vehicle: Partial<VehicleInput> | null | undefined, prefix: string): FieldError[] {
  const M = REGISTER_MESSAGES
  const errors: FieldError[] = []
  const plate = (vehicle?.plateNumber ?? '').replace(/\s+/g, '')
  const model = (vehicle?.model ?? '').trim()
  if (!plate) errors.push({ field: `${prefix}plateNumber`, reason: M.REQUIRED })
  else if (plate.length > 20) errors.push({ field: `${prefix}plateNumber`, reason: M.PLATE_MAX })
  if (!model) errors.push({ field: `${prefix}model`, reason: M.REQUIRED })
  else if (model.length > 50) errors.push({ field: `${prefix}model`, reason: M.MODEL_MAX })

  const currentYear = new Date().getFullYear()
  const modelYear = vehicle?.modelYear
  if (modelYear != null && modelYear < MIN_MODEL_YEAR) errors.push({ field: `${prefix}modelYear`, reason: M.MODEL_YEAR_MIN })
  else if (modelYear != null && modelYear > currentYear + 1) {
    errors.push({ field: `${prefix}modelYear`, reason: modelYearRangeMessage(currentYear) })
  }
  const mileage = vehicle?.mileage
  if (mileage != null && mileage < 0) errors.push({ field: `${prefix}mileage`, reason: M.MILEAGE_MIN })
  else if (mileage != null && mileage > MAX_MILEAGE) errors.push({ field: `${prefix}mileage`, reason: M.MILEAGE_MAX })
  return errors
}

/** 08 06 — 차량번호 중복은 막지 않는다 */
export function mockCreateCustomer(body: CustomerCreateRequest): MockResponse {
  const M = REGISTER_MESSAGES
  const errors: FieldError[] = []
  const name = (body.name ?? '').trim()
  const phone = (body.phone ?? '').trim()
  if (!name) errors.push({ field: 'name', reason: M.REQUIRED })
  else if (name.length > 50) errors.push({ field: 'name', reason: M.NAME_MAX })
  if (!phone) errors.push({ field: 'phone', reason: M.REQUIRED })
  else if (!/^[0-9-]+$/.test(phone)) errors.push({ field: 'phone', reason: M.PHONE_PATTERN })
  else if (phone.length < 9 || phone.length > 20) errors.push({ field: 'phone', reason: M.PHONE_LENGTH })
  if (typeof body.consent !== 'boolean') errors.push({ field: 'consent', reason: M.REQUIRED })
  if (!body.vehicle) errors.push({ field: 'vehicle', reason: M.REQUIRED })
  else errors.push(...vehicleFieldErrors(body.vehicle, 'vehicle.'))
  if (errors.length > 0) return invalid(errors)

  return ok({ customerId: NEXT_CUSTOMER_ID, vehicleId: NEXT_VEHICLE_ID })
}

/** 08 07 */
export function mockGetCustomer(customerId: number): MockResponse {
  if (customerId === customerDetailOk.data.customerId) return { status: 200, body: customerDetailOk }
  const customer = CUSTOMERS.find((c) => c.customerId === customerId)
  if (!customer) return notFound()
  const detail: CustomerDetail = {
    customerId: customer.customerId,
    name: customer.name,
    phone: customer.phone,
    consent: customer.consent,
    version: 0,
    // 지표(P1, F-CUS-09)는 목록(05)과 같은 값 — 05·07 같은 계산(08)
    lastVisitDate: customer.lastVisitDate,
    visitCount: customer.visitCount,
    hasUpcomingCheck: customer.hasUpcomingCheck,
    // 노쇼 횟수(P2-B2a, 08 07): 화면 확인용 값. 장미래(9)만 2회, 나머지 0 (reservation Mock과 feature끼리 import하지 않아 따로 둔다)
    noShowCount: customerId === 9 ? 2 : 0,
    status: customer.status,
    vehicles: customer.vehicles.map((v) => ({ vehicleId: v.vehicleId, plateNumber: v.plateNumber, active: true, ...VEHICLE_SPECS[v.vehicleId] })),
  }
  return ok(detail)
}

/** 08 08 — 서버처럼 본문 검증(400)이 먼저, 그다음 없는 고객·다른 정비소 고객이면 404 (X17) */
export function mockAddVehicle(customerId: number, body: VehicleInput): MockResponse {
  const errors = vehicleFieldErrors(body, '')
  if (errors.length > 0) return invalid(errors)
  if (!CUSTOMERS.some((c) => c.customerId === customerId)) return notFound()
  return ok({ customerId, vehicleId: NEXT_VEHICLE_ID })
}

/** 08 09 */
export function mockGetVehicle(vehicleId: number): MockResponse {
  if (vehicleId === vehicleDetailOk.data.vehicleId) return { status: 200, body: vehicleDetailOk }
  const owner = CUSTOMERS.find((c) => c.vehicles.some((v) => v.vehicleId === vehicleId))
  const vehicle = owner?.vehicles.find((v) => v.vehicleId === vehicleId)
  if (!owner || !vehicle) return notFound()
  const { model, modelYear, latestMileage } = VEHICLE_SPECS[vehicleId]
  const detail: VehicleDetail = {
    vehicleId,
    plateNumber: vehicle.plateNumber,
    model,
    modelYear,
    latestMileage,
    active: true,
    version: 0,
    customer: { customerId: owner.customerId, name: owner.name, phone: owner.phone, consent: owner.consent },
  }
  return ok(detail)
}

// 08 8.5 43~47. 상태를 쌓지 않으므로 시드 상태(고객 ACTIVE·차량 활성) 기준으로 답한다. 확인 순서는 08 8.5대로
// 소유(404) → 지금 상태(409 INVALID_STATUS_TRANSITION, 멱등 아님) → 업무 조건(409 HAS_ACTIVE_RESERVATION·HAS_HISTORY).
// 409 문구는 서버 ErrorCode와 같다(chagok-backend global/error/ErrorCode). A 정비소에 없는 id는 404(X15).
/** 07 7.3 A 정비소 예약 차량: 유효 예약(오늘·D+2 예약, 진행중) 2·4·5·7, 어제 예약(처리 필요, 유효 예약 아님) 10 */
const ACTIVE_RESERVATION_VEHICLES = new Set([2, 4, 5, 7])
const RESERVATION_VEHICLES = new Set([2, 4, 5, 7, 10])
const transition = () => error(409, 'INVALID_STATUS_TRANSITION', '지금 상태에서는 할 수 없는 변경입니다.')
const hasHistory = () => error(409, 'HAS_HISTORY', '정비 기록·예약·연락 기록이 있어 삭제할 수 없습니다. 비활성화를 사용해 주세요.')
const hasActiveReservation = () => error(409, 'HAS_ACTIVE_RESERVATION', '유효한 예약이 있어 처리할 수 없습니다. 예약을 먼저 정리해 주세요.')
const findCustomer = (customerId: number) => CUSTOMERS.find((c) => c.customerId === customerId)
const vehicleExists = (vehicleId: number) => CUSTOMERS.some((c) => c.vehicles.some((v) => v.vehicleId === vehicleId))

/** 08 43 — 고객 차량 중 하나라도 유효 예약이면 409 HAS_ACTIVE_RESERVATION */
export function mockDeactivateCustomer(customerId: number): MockResponse {
  const customer = findCustomer(customerId)
  if (!customer) return notFound()
  if (customer.status !== 'ACTIVE') return transition()
  if (customer.vehicles.some((v) => ACTIVE_RESERVATION_VEHICLES.has(v.vehicleId))) return hasActiveReservation()
  return ok({ customerId, status: 'INACTIVE' })
}

/** 08 44 */
export function mockActivateCustomer(customerId: number): MockResponse {
  const customer = findCustomer(customerId)
  if (!customer) return notFound()
  return customer.status === 'INACTIVE' ? ok({ customerId, status: 'ACTIVE' }) : transition()
}

/** 08 45 — 이력(방문 기록·예약(취소·노쇼 포함)·연락 기록)이 있으면 409 HAS_HISTORY, 없으면 data null. 시드 연락 기록은 0건 */
export function mockDeleteCustomer(customerId: number): MockResponse {
  const customer = findCustomer(customerId)
  if (!customer) return notFound()
  const hasReservation = customer.vehicles.some((v) => RESERVATION_VEHICLES.has(v.vehicleId))
  return customer.visitCount > 0 || hasReservation ? hasHistory() : ok(null)
}

/** 08 46 — 그 차량의 유효 예약이 있으면 409 HAS_ACTIVE_RESERVATION */
export function mockDeactivateVehicle(vehicleId: number): MockResponse {
  if (!vehicleExists(vehicleId)) return notFound()
  return ACTIVE_RESERVATION_VEHICLES.has(vehicleId) ? hasActiveReservation() : ok({ vehicleId, active: false })
}

/** 08 47 — 시드 차량은 모두 활성이라 409 */
export function mockActivateVehicle(vehicleId: number): MockResponse {
  if (!vehicleExists(vehicleId)) return notFound()
  return transition()
}

/** Mock의 07·09 version (상태를 쌓지 않아 늘 0) */
const MOCK_VERSION = 0
const CANNOT_CLEAR = '비울 수 없습니다.'
const concurrent = () => error(409, 'CONCURRENT_MODIFICATION', '다른 직원이 먼저 수정했습니다. 최신 내용을 다시 불러와 주세요.')

/**
 * 22·23 공통 version 검사(400). 누락은 version 칸 오류, 숫자가 아니면 본문을 읽을 수 없는 경우라 fieldErrors 없이(08 0.2).
 * 반환 null이면 통과.
 */
function versionError(version: unknown): MockResponse | null {
  if (version === undefined || version === null) return invalid([{ field: 'version', reason: REGISTER_MESSAGES.REQUIRED }])
  return typeof version === 'number' && Number.isInteger(version) ? null : invalid()
}

/**
 * 08 22 — 08의 확인 순서 그대로(chagok-docs#153): ① 요청 형식(version 누락·숫자 아님, 값 형식, 400) → ② 정비소 소유(없는 고객·다른 정비소 고객 404)
 * → ③ version 다르면 409.
 */
export function mockUpdateCustomer(customerId: number, body: CustomerUpdateRequest): MockResponse {
  const M = REGISTER_MESSAGES
  const badVersion = versionError(body.version)
  if (badVersion) return badVersion
  const errors: FieldError[] = []
  const name = body.name?.trim()
  const phone = body.phone?.trim()
  if (name !== undefined && !name) errors.push({ field: 'name', reason: CANNOT_CLEAR })
  else if (name !== undefined && name.length > 50) errors.push({ field: 'name', reason: M.NAME_MAX })
  if (phone !== undefined && !/^[0-9-]*$/.test(phone)) errors.push({ field: 'phone', reason: M.PHONE_PATTERN })
  else if (phone !== undefined && (phone.length < 9 || phone.length > 20)) errors.push({ field: 'phone', reason: M.PHONE_LENGTH })
  if (errors.length > 0) return invalid(errors)

  const detail = mockGetCustomer(customerId)
  if (detail.status !== 200) return detail
  if (body.version !== MOCK_VERSION) return concurrent()
  const current = (detail.body as { data: CustomerDetail }).data
  const next = { name: name ?? current.name, phone: phone ?? current.phone, consent: body.consent ?? current.consent }
  const changed = next.name !== current.name || next.phone !== current.phone || next.consent !== current.consent
  return ok({ customerId, ...next, version: changed ? MOCK_VERSION + 1 : MOCK_VERSION })
}

/** 08 23 — 22와 같은 순서(형식 → 소유 → version). 고객은 바꾸지 않는다 */
export function mockUpdateVehicle(vehicleId: number, body: VehicleUpdateRequest): MockResponse {
  const M = REGISTER_MESSAGES
  const badVersion = versionError(body.version)
  if (badVersion) return badVersion
  const errors: FieldError[] = []
  const plateNumber = body.plateNumber?.replace(/\s+/g, '')
  const model = body.model?.trim()
  if (plateNumber !== undefined && !plateNumber) errors.push({ field: 'plateNumber', reason: CANNOT_CLEAR })
  else if (plateNumber !== undefined && plateNumber.length > 20) errors.push({ field: 'plateNumber', reason: M.PLATE_MAX })
  if (model !== undefined && !model) errors.push({ field: 'model', reason: CANNOT_CLEAR })
  else if (model !== undefined && model.length > 50) errors.push({ field: 'model', reason: M.MODEL_MAX })
  const currentYear = new Date().getFullYear()
  if (body.modelYear != null && body.modelYear < MIN_MODEL_YEAR) errors.push({ field: 'modelYear', reason: M.MODEL_YEAR_MIN })
  else if (body.modelYear != null && body.modelYear > currentYear + 1) {
    errors.push({ field: 'modelYear', reason: modelYearRangeMessage(currentYear) })
  }
  const mileage = body.latestMileage
  if (mileage != null && mileage < 0) errors.push({ field: 'latestMileage', reason: M.MILEAGE_MIN })
  else if (mileage != null && mileage > MAX_MILEAGE) errors.push({ field: 'latestMileage', reason: M.MILEAGE_MAX })
  if (errors.length > 0) return invalid(errors)

  const detail = mockGetVehicle(vehicleId)
  if (detail.status !== 200) return detail
  if (body.version !== MOCK_VERSION) return concurrent()
  const current = (detail.body as { data: VehicleDetail }).data
  const next = {
    plateNumber: plateNumber ?? current.plateNumber,
    model: model ?? current.model,
    modelYear: body.modelYear ?? current.modelYear,
    latestMileage: mileage ?? current.latestMileage,
  }
  const changed = (Object.keys(next) as (keyof typeof next)[]).some((key) => next[key] !== current[key])
  return ok({ vehicleId, ...next, version: changed ? MOCK_VERSION + 1 : MOCK_VERSION })
}

/**
 * 08 61 우리 정비소 등록 차종 (P1-보완 02-2 A, chagok-docs#317 issuecomment-7364602686). A 정비소 시드 차량 11대의 차종을 묶는다
 * (아반떼 3·쏘나타 2·나머지 1). 시드에는 등록 시각이 없어 Mock 고정 값(차량 id 순으로 하루씩 뒤)을 쓴다. 정렬은 08 그대로
 * (최근 등록 내림차순 → 같으면 글자 오름차순). B 정비소 차량 12는 없다(X22).
 */
export function mockGetVehicleModels(): MockResponse {
  const groups = new Map<string, VehicleModelItem>()
  for (const [id, spec] of Object.entries(VEHICLE_SPECS)) {
    if (!spec.model) continue
    const at = `2026-11-${String(10 + Number(id)).padStart(2, '0')}T10:00:00`
    const group = groups.get(spec.model)
    if (group) {
      group.vehicleCount += 1
      if (at > group.lastRegisteredAt) group.lastRegisteredAt = at
    } else groups.set(spec.model, { model: spec.model, vehicleCount: 1, lastRegisteredAt: at })
  }
  const items = [...groups.values()].sort((a, b) =>
    a.lastRegisteredAt === b.lastRegisteredAt ? (a.model < b.model ? -1 : 1) : a.lastRegisteredAt < b.lastRegisteredAt ? 1 : -1)
  return ok({ items, totalModels: items.length })
}

/**
 * (P2-B5) API 66 — 최신순. 남의 고객·없는 고객은 404. 고객 1은 여러 건, 고객 2는 이력 없음(기록 시작 전), 그 밖은 동의 중이면 등록 1건.
 * 응답 함수는 상태를 쌓지 않는다(22로 바꿔도 이력이 늘지 않음).
 */
export function mockGetConsentHistory(customerId: number): MockResponse {
  const customer = CUSTOMERS.find((c) => c.customerId === customerId)
  if (!customer) return notFound()
  const entries: ConsentHistoryEntry[] =
    customerId === 1
      ? [
          { consent: true, changedAt: '2026-11-20T15:20:00', source: 'UPDATE', changedByStaffId: 2, changedByName: '김정비' },
          { consent: false, changedAt: '2026-11-12T09:05:00', source: 'UPDATE', changedByStaffId: 1, changedByName: '박사장' },
          { consent: true, changedAt: '2026-11-01T10:00:00', source: 'REGISTER', changedByStaffId: 1, changedByName: '박사장' },
        ]
      : customerId === 2 || !customer.consent
        ? []
        : [{ consent: true, changedAt: '2026-11-05T11:30:00', source: 'REGISTER', changedByStaffId: 1, changedByName: '박사장' }]
  return ok(entries)
}
