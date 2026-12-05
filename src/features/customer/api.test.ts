import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, NETWORK_ERROR, parseResponse } from '@/shared/api/client'
import {
  activateCustomer,
  activateVehicle,
  addVehicle,
  anonymizeCustomer,
  createCustomer,
  customerSearchQuery,
  deactivateCustomer,
  deactivateVehicle,
  deleteCustomer,
  getCustomer,
  getVehicle,
  getVehicleModels,
  searchCustomers,
  updateCustomer,
  updateVehicle,
} from './api'
import {
  mockActivateCustomer,
  mockActivateVehicle,
  mockDeactivateCustomer,
  mockDeactivateVehicle,
  mockDeleteCustomer,
  mockAddVehicle,
  mockCreateCustomer,
  mockGetCustomer,
  mockGetVehicle,
  mockGetVehicleModels,
  maskPhone,
  mockSearchCustomers,
  mockUpdateCustomer,
  mockUpdateVehicle,
} from './mocks'
import customersOk from './mocks/customers.json'
import customerDetailOk from './mocks/customer-detail.json'
import vehicleDetailOk from './mocks/vehicle-detail.json'
import type {
  CustomerAnonymizeResponse,
  CustomerCreateRequest,
  CustomerDetail,
  CustomerSearchItem,
  CustomerSearchResponse,
  CustomerUpdateRequest,
  CustomerUpdateResponse,
  VehicleDetail,
  VehicleUpdateRequest,
  VehicleUpdateResponse,
} from './types'

// 08 05~09·22·23: 실제 fetch 없이 확인한다 (fetch 대역, auth/api.test.ts와 같은 방식). Mock은 client의 같은 해석(parseResponse)을 거친다.

// fixture가 types.ts(08) 모양과 맞는지 컴파일 때(tsc) 확인한다. JSON import는 status를 string으로 넓히므로
// 그 칸만 08 값(CustomerStatus)으로 좁혀 넘기고, 실제 값은 아래 「Mock JSON 상태 값」 테스트가 확인한다(P1 #134)
type Widened<T> = Omit<T, 'items'> & { items: (Omit<CustomerSearchItem, 'status'> & { status: string })[] }
const searchFixture: Widened<CustomerSearchResponse> = customersOk.data
const detailFixture: Omit<CustomerDetail, 'status'> & { status: string } = customerDetailOk.data
const FIXTURES: [CustomerSearchResponse, CustomerDetail, VehicleDetail] = [
  searchFixture as CustomerSearchResponse,
  detailFixture as CustomerDetail,
  vehicleDetailOk.data,
]

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const okBody = (data: unknown) => ({ success: true, data, error: null })

async function caught(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise
  } catch (e) {
    return e as ApiError
  }
  throw new Error('should have thrown')
}

/** Mock 응답을 client와 같은 방식으로 해석 */
function parse<T>(response: { status: number; body: unknown }): T {
  return parseResponse<T>(response.status, response.body)
}

const NEW_CUSTOMER: CustomerCreateRequest = {
  name: '정우성',
  phone: '010-0000-0005',
  consent: true,
  vehicle: { plateNumber: '90마0005', model: '아반떼', modelYear: 2019, mileage: null },
}

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('customerSearchQuery (05 쿼리)', () => {
  it('빈 검색어·정하지 않은 쪽은 빼서 서버 기본값을 쓴다', () => {
    expect(customerSearchQuery()).toBe('')
    expect(customerSearchQuery({ q: '   ' })).toBe('')
  })

  it('검색어는 앞뒤 공백만 빼고 넘긴다 (공백·하이픈 무시는 서버가)', () => {
    expect(customerSearchQuery({ q: ' 010-0000 ', page: 1, size: 20 })).toBe('?q=010-0000&page=1&size=20')
  })

  it('(P1 #134) includeInactive는 true일 때만 붙인다 — 기본 false는 서버 기본값', () => {
    expect(customerSearchQuery({ includeInactive: true })).toBe('?includeInactive=true')
    expect(customerSearchQuery({ q: '김', includeInactive: false })).toBe(`?q=${encodeURIComponent('김')}`)
  })
})

describe('43~47 고객·차량 비활성화·활성화·삭제 (08 8.5, F-CUS-10, P1 — #134)', () => {
  it('경로·메서드가 08 표 그대로이고 요청 본문이 없다, data는 08 예시 그대로', async () => {
    const cases: [() => Promise<unknown>, string, string, unknown][] = [
      [() => deactivateCustomer(10), 'POST', '/api/customers/10/deactivate', { customerId: 10, status: 'INACTIVE' }],
      [() => activateCustomer(10), 'POST', '/api/customers/10/activate', { customerId: 10, status: 'ACTIVE' }],
      [() => deleteCustomer(10), 'DELETE', '/api/customers/10', null],
      [() => deactivateVehicle(11), 'POST', '/api/vehicles/11/deactivate', { vehicleId: 11, active: false }],
      [() => activateVehicle(11), 'POST', '/api/vehicles/11/activate', { vehicleId: 11, active: true }],
    ]
    for (const [call, method, url, data] of cases) {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, okBody(data)))
      expect(await call()).toEqual(data)
      const [calledUrl, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1]
      expect(calledUrl).toBe(url)
      expect(init.method).toBe(method)
      expect(init.body).toBeUndefined()
    }
  })

  it('409 HAS_HISTORY·HAS_ACTIVE_RESERVATION·INVALID_STATUS_TRANSITION은 그 코드의 ApiError (자동으로 다시 보내지 않음)', async () => {
    for (const code of ['HAS_HISTORY', 'HAS_ACTIVE_RESERVATION', 'INVALID_STATUS_TRANSITION']) {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(409, { success: false, data: null, error: { code, message: '서버 문구', fieldErrors: [], details: null } }),
      )
      const error = await caught(deleteCustomer(10))
      expect(error).toMatchObject({ code, status: 409, message: '서버 문구' })
    }
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })
})

describe('API 호출 (08 05~09)', () => {
  it('05 GET /api/customers 에 검색어·쪽을 붙이고 data를 돌려준다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, customersOk))
    const page = await searchCustomers({ q: '오세훈', page: 0 })
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/customers?q=${encodeURIComponent('오세훈')}&page=0`)
    expect(fetchMock.mock.calls[0][1].method).toBe('GET')
    expect(page.totalElements).toBe(10)
  })

  it('06 POST /api/customers 에 08 요청 본문 그대로 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, okBody({ customerId: 12, vehicleId: 13 })))
    const result = await createCustomer(NEW_CUSTOMER)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/customers')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual(NEW_CUSTOMER)
    expect(result).toEqual({ customerId: 12, vehicleId: 13 })
  })

  it('06 400 INVALID_INPUT은 fieldErrors를 담은 ApiError', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(400, {
        success: false,
        data: null,
        error: { code: 'INVALID_INPUT', message: '입력값을 확인해 주세요.', fieldErrors: [{ field: 'vehicle.model', reason: '필수 입력입니다.' }], details: null },
      }),
    )
    const error = await caught(createCustomer(NEW_CUSTOMER))
    expect(error.code).toBe('INVALID_INPUT')
    expect(error.fieldErrors).toEqual([{ field: 'vehicle.model', reason: '필수 입력입니다.' }])
  })

  it('응답이 없으면 NETWORK_ERROR이고 다시 보내지 않는다 (POL-125)', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const error = await caught(createCustomer(NEW_CUSTOMER))
    expect(error.code).toBe(NETWORK_ERROR)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('07·08·09 경로', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, okBody({}))))
    await getCustomer(10)
    await addVehicle(10, NEW_CUSTOMER.vehicle)
    await getVehicle(4)
    expect(fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url}`)).toEqual([
      'GET /api/customers/10',
      'POST /api/customers/10/vehicles',
      'GET /api/vehicles/4',
    ])
  })

  it('22·23 PATCH 경로에 08 요청 본문 그대로(version + 보낸 칸만)', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, okBody({}))))
    await updateCustomer(1, { version: 0, consent: false })
    await updateVehicle(4, { version: 0, model: 'K5 하이브리드' })
    expect(fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url} ${init.body}`)).toEqual([
      'PATCH /api/customers/1 {"version":0,"consent":false}',
      'PATCH /api/vehicles/4 {"version":0,"model":"K5 하이브리드"}',
    ])
  })

  it('22 409 CONCURRENT_MODIFICATION은 그 코드의 ApiError (자동으로 다시 보내지 않음)', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(409, {
        success: false,
        data: null,
        error: { code: 'CONCURRENT_MODIFICATION', message: '다른 직원이 먼저 수정했습니다.', fieldErrors: [], details: null },
      }),
    )
    const error = await caught(updateCustomer(1, { version: 0, name: '김민수' }))
    expect(error).toMatchObject({ status: 409, code: 'CONCURRENT_MODIFICATION' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('49 익명화 (08 8장 49, F-CUS-11, P1 — #134)', () => {
  const failBody = (code: string, message: string) => ({ success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

  it('POST /api/customers/{customerId}/anonymize, 요청 본문 없음, data { customerId, anonymizedAt } 그대로', async () => {
    const data: CustomerAnonymizeResponse = { customerId: 7, anonymizedAt: '2026-11-24T10:00:00' }
    fetchMock.mockResolvedValue(jsonResponse(200, okBody(data)))
    const result = await anonymizeCustomer(7)
    const [url, init] = fetchMock.mock.calls[0]
    expect(`${init.method} ${url}`).toBe('POST /api/customers/7/anonymize')
    expect(init.body).toBeUndefined()
    expect(init.headers['Content-Type']).toBeUndefined()
    expect(result).toEqual(data)
  })

  it.each([
    ['RETENTION_NOT_REACHED', '보관 5년이 지나지 않았습니다.'],
    ['HAS_ACTIVE_RESERVATION', '유효한 예약이 있습니다.'],
  ])('409 %s는 그 코드의 ApiError이고 다시 보내지 않는다 (POL-125)', async (code, message) => {
    fetchMock.mockResolvedValue(jsonResponse(409, failBody(code, message)))
    const error = await caught(anonymizeCustomer(7))
    expect(error).toMatchObject({ status: 409, code, message })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('정비사 토큰 403 FORBIDDEN·남의 정비소 고객 404 NOT_FOUND는 그 코드의 ApiError', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(403, failBody('FORBIDDEN', '권한이 없습니다.')))
    fetchMock.mockResolvedValueOnce(jsonResponse(404, failBody('NOT_FOUND', '찾을 수 없습니다.')))
    expect(await caught(anonymizeCustomer(7))).toMatchObject({ status: 403, code: 'FORBIDDEN' })
    expect(await caught(anonymizeCustomer(11))).toMatchObject({ status: 404, code: 'NOT_FOUND' })
  })
})

describe('Mock (CONVENTIONS 7장, 07 7.2·7.4 시드)', () => {
  it('fixture는 08 0.2 공통 응답 모양', () => {
    for (const fixture of [customersOk, customerDetailOk, vehicleDetailOk]) {
      expect(fixture).toMatchObject({ success: true, error: null })
    }
    expect(FIXTURES).toHaveLength(3)
  })

  it('05 전체: A 정비소 고객 10명·차량 11대, 최근 등록순', () => {
    const page = parse<CustomerSearchResponse>(mockSearchCustomers())
    expect(page.totalElements).toBe(10)
    expect(page.items.flatMap((c) => c.vehicles)).toHaveLength(11)
    expect(page.items[0].name).toBe('오세훈')
    expect(page.items[0].vehicles.map((v) => v.plateNumber)).toEqual(['55차0010', '66카0011'])
  })

  it('05 검색: 이름·연락처·차량번호 일부, 공백·하이픈 무시', () => {
    expect(parse<CustomerSearchResponse>(mockSearchCustomers({ q: '12 가0001' })).items.map((c) => c.name)).toEqual(['김민수'])
    expect(parse<CustomerSearchResponse>(mockSearchCustomers({ q: '0100000 0009' })).items.map((c) => c.name)).toEqual(['장미래'])
    expect(parse<CustomerSearchResponse>(mockSearchCustomers({ q: '세훈' })).items.map((c) => c.customerId)).toEqual([10])
  })

  it('05 연락처는 가린 값, 찾기는 실제 번호로 — 07·09는 전체 번호 (08 0.5, D-40)', () => {
    const [kim] = parse<CustomerSearchResponse>(mockSearchCustomers({ q: '010-0000-0001' })).items
    expect(kim.phone).toBe('010-****-0001')
    expect(parse<CustomerDetail>(mockGetCustomer(1)).phone).toBe('010-0000-0001')
    expect(parse<VehicleDetail>(mockGetVehicle(4)).customer.phone).toBe('010-0000-0004')
  })

  it('마스킹 규칙 (08 0.5 예시)', () => {
    expect(maskPhone('010-0000-0001')).toBe('010-****-0001')
    expect(maskPhone('02-123-4567')).toBe('02-***-4567')
    expect(maskPhone('0311234567')).toBe('031-***-4567')
    expect(maskPhone('1588-1234')).toBe('****-1234')
    expect(maskPhone('1234')).toBe('****')
    expect(maskPhone('')).toBe('')
  })

  it('05 결과 없음: items [] · totalElements 0', () => {
    const page = parse<CustomerSearchResponse>(mockSearchCustomers({ q: '홍길동' }))
    expect(page.items).toEqual([])
    expect(page.totalElements).toBe(0)
    expect(page.totalPages).toBe(0)
  })

  it('05 쪽 나누기: size 50 초과는 50, page 음수는 400', () => {
    expect(parse<CustomerSearchResponse>(mockSearchCustomers({ size: 100 })).size).toBe(50)
    const second = parse<CustomerSearchResponse>(mockSearchCustomers({ page: 1, size: 4 }))
    expect(second.items.map((c) => c.customerId)).toEqual([6, 5, 4, 3])
    expect(second.totalPages).toBe(3)
    expect(() => parse(mockSearchCustomers({ page: -1 }))).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT', fieldErrors: [{ field: 'page', reason: '0 이상이어야 합니다.' }] }),
    )
    expect(() => parse(mockSearchCustomers({ size: 0 }))).toThrowError(
      expect.objectContaining({ fieldErrors: [{ field: 'size', reason: '1 이상이어야 합니다.' }] }),
    )
  })

  it('06 차종 누락은 400 + vehicle.model (D-58)', () => {
    const body = { ...NEW_CUSTOMER, vehicle: { ...NEW_CUSTOMER.vehicle, model: '' } }
    expect(() => parse(mockCreateCustomer(body))).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT', fieldErrors: [{ field: 'vehicle.model', reason: '필수 입력입니다.' }] }),
    )
  })

  it('06 동의 false·연식·주행거리 비움은 저장된다', () => {
    const body = { ...NEW_CUSTOMER, consent: false, vehicle: { ...NEW_CUSTOMER.vehicle, modelYear: null, mileage: null } }
    expect(parse(mockCreateCustomer(body))).toEqual({ customerId: 12, vehicleId: 13 })
  })

  it('06 연식·주행거리 범위 밖은 400 (08 0.1)', async () => {
    const body = { ...NEW_CUSTOMER, vehicle: { ...NEW_CUSTOMER.vehicle, modelYear: 1979, mileage: 2_000_001 } }
    const error = await caught(Promise.resolve().then(() => parse(mockCreateCustomer(body))))
    expect(error.fieldErrors).toEqual([
      { field: 'vehicle.modelYear', reason: '1980년 이후여야 합니다.' },
      { field: 'vehicle.mileage', reason: '2,000,000 이하여야 합니다.' },
    ])
  })

  it('07 오세훈은 08 예시 그대로, 다른 A 고객은 07 7.2 값', () => {
    expect(parse(mockGetCustomer(10))).toEqual(customerDetailOk.data)
    const detail = parse<CustomerDetail>(mockGetCustomer(5))
    expect(detail.vehicles).toEqual([
      { vehicleId: 5, plateNumber: '90마0005', active: true, model: '아반떼', modelYear: 2019, latestMileage: null, dueCount: 0, soonCount: 0 },
    ])
  })

  it('09 최지은 차량은 08 예시 그대로, 다른 A 차량은 07 7.2 값', () => {
    expect(parse(mockGetVehicle(4))).toEqual(vehicleDetailOk.data)
    const vehicle = parse<VehicleDetail>(mockGetVehicle(11))
    expect(vehicle).toMatchObject({ plateNumber: '66카0011', model: 'K3', modelYear: null, latestMileage: null })
    expect(vehicle.customer.name).toBe('오세훈')
  })

  it('격리: B 정비소 고객 11·차량 12는 404 (07 7.4, X1·X2·X17)', () => {
    for (const response of [mockGetCustomer(11), mockGetVehicle(12), mockAddVehicle(11, NEW_CUSTOMER.vehicle)]) {
      expect(() => parse(response)).toThrowError(expect.objectContaining({ code: 'NOT_FOUND', status: 404 }))
    }
  })

  it('07·09 version은 0 (Mock은 상태를 쌓지 않음)', () => {
    expect(parse<CustomerDetail>(mockGetCustomer(5)).version).toBe(0)
    expect(parse<VehicleDetail>(mockGetVehicle(11)).version).toBe(0)
  })

  it('22 08 예시: version 0 + consent false → 바뀐 값과 version 1', () => {
    const body: CustomerUpdateRequest = { version: 0, consent: false }
    expect(parse<CustomerUpdateResponse>(mockUpdateCustomer(1, body))).toEqual({
      customerId: 1,
      name: '김민수',
      phone: '010-0000-0001',
      consent: false,
      version: 1,
    })
  })

  it('22·23 같은 값만 보내면 version을 올리지 않는다 (chagok-docs#148)', () => {
    expect(parse<CustomerUpdateResponse>(mockUpdateCustomer(1, { version: 0, name: '김민수' })).version).toBe(0)
    expect(parse<VehicleUpdateResponse>(mockUpdateVehicle(4, { version: 0, model: 'K5' })).version).toBe(0)
  })

  it('23 08 예시: model만 바꾸면 나머지는 그대로, 고객은 응답에 없다', () => {
    const body: VehicleUpdateRequest = { version: 0, model: 'K5 하이브리드' }
    expect(parse<VehicleUpdateResponse>(mockUpdateVehicle(4, body))).toEqual({
      vehicleId: 4,
      plateNumber: '78라0004',
      model: 'K5 하이브리드',
      modelYear: 2020,
      latestMileage: 45000,
      version: 1,
    })
  })

  it('22·23 version이 다르면 409, 없으면 400 version, 비우면 400 "비울 수 없습니다."', () => {
    for (const response of [mockUpdateCustomer(1, { version: 3, name: '김' }), mockUpdateVehicle(4, { version: -1, model: 'K7' })]) {
      expect(() => parse(response)).toThrowError(expect.objectContaining({ status: 409, code: 'CONCURRENT_MODIFICATION' }))
    }
    expect(() => parse(mockUpdateCustomer(1, { name: '김' } as CustomerUpdateRequest))).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT', fieldErrors: [{ field: 'version', reason: '필수 입력입니다.' }] }),
    )
    expect(() => parse(mockUpdateVehicle(4, { version: 0, plateNumber: ' ' }))).toThrowError(
      expect.objectContaining({ fieldErrors: [{ field: 'plateNumber', reason: '비울 수 없습니다.' }] }),
    )
  })

  it('22·23 08의 확인 순서: 형식(400) → 소유(404) → version(409). version이 숫자가 아니면 fieldErrors 없이 400 (08 0.2, chagok-docs#153)', () => {
    // 형식 오류는 남의 정비소 고객이어도 404보다 먼저 400 (서버와 같게, #106)
    expect(() => parse(mockUpdateCustomer(11, { version: 0, name: '' }))).toThrowError(expect.objectContaining({ code: 'INVALID_INPUT' }))
    expect(() => parse(mockUpdateCustomer(11, { version: 0, consent: true }))).toThrowError(expect.objectContaining({ code: 'NOT_FOUND' }))
    expect(() => parse(mockUpdateVehicle(12, { version: 0, model: '' }))).toThrowError(expect.objectContaining({ code: 'INVALID_INPUT' }))
    expect(() => parse(mockUpdateVehicle(4, { version: 9, model: '' }))).toThrowError(expect.objectContaining({ code: 'INVALID_INPUT' }))
    expect(() => parse(mockUpdateVehicle(4, { version: 9, model: 'K3' }))).toThrowError(expect.objectContaining({ code: 'CONCURRENT_MODIFICATION' }))
    expect(() => parse(mockUpdateCustomer(1, { version: '0' } as unknown as CustomerUpdateRequest))).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT', fieldErrors: [] }),
    )
  })

  it('22·23 격리: B 정비소 고객 11·차량 12는 404 (X12)', () => {
    for (const response of [mockUpdateCustomer(11, { version: 0, consent: true }), mockUpdateVehicle(12, { version: 0, model: 'K3' })]) {
      expect(() => parse(response)).toThrowError(expect.objectContaining({ code: 'NOT_FOUND', status: 404 }))
    }
  })

  it('08 차량 추가: 필드 이름에 vehicle. 접두가 없다', () => {
    expect(() => parse(mockAddVehicle(10, { ...NEW_CUSTOMER.vehicle, model: ' ' }))).toThrowError(
      expect.objectContaining({ fieldErrors: [{ field: 'model', reason: '필수 입력입니다.' }] }),
    )
    expect(parse(mockAddVehicle(10, NEW_CUSTOMER.vehicle))).toEqual({ customerId: 10, vehicleId: 13 })
  })

  it('08 차량 추가: 서버처럼 본문 검증(400)이 404보다 먼저', () => {
    expect(() => parse(mockAddVehicle(11, { ...NEW_CUSTOMER.vehicle, model: '' }))).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT' }),
    )
  })

  it('(P1 #134) Mock JSON 상태 값: 05 status는 ACTIVE·INACTIVE, 07 status·vehicles[].active, 09 active — 08 예시 그대로', () => {
    const items = (customersOk.data.items as unknown as CustomerSearchItem[])
    expect(items.every((c) => c.status === 'ACTIVE')).toBe(true)
    expect(customerDetailOk.data.status).toBe('ACTIVE')
    expect(customerDetailOk.data.vehicles.map((v) => v.active)).toEqual([true, true])
    expect(vehicleDetailOk.data.active).toBe(true)
    const generated = parse<CustomerDetail>(mockGetCustomer(1))
    expect(generated.status).toBe('ACTIVE')
    expect(generated.vehicles.every((v) => v.active)).toBe(true)
    expect(parse<VehicleDetail>(mockGetVehicle(1)).active).toBe(true)
  })

  it('(P1 #134) 05 includeInactive: 시드는 모두 ACTIVE라 켜도 결과가 같다', () => {
    const off = parse<CustomerSearchResponse>(mockSearchCustomers())
    const on = parse<CustomerSearchResponse>(mockSearchCustomers({ includeInactive: true }))
    expect(on.totalElements).toBe(off.totalElements)
  })

  it('(P1 #134) 43~47 Mock: 시드 상태 기준 — 비활성화 성공, 이미 그 상태면 409 INVALID_STATUS_TRANSITION, 이력 있으면 45 409 HAS_HISTORY', () => {
    expect(parse(mockDeactivateCustomer(10))).toEqual({ customerId: 10, status: 'INACTIVE' })
    expect(() => parse(mockActivateCustomer(10))).toThrowError(expect.objectContaining({ code: 'INVALID_STATUS_TRANSITION', status: 409 }))
    expect(() => parse(mockDeleteCustomer(10))).toThrowError(
      expect.objectContaining({ code: 'HAS_HISTORY', message: '정비 기록·예약·연락 기록이 있어 삭제할 수 없습니다. 비활성화를 사용해 주세요.' }),
    )
    expect(parse(mockDeactivateVehicle(11))).toEqual({ vehicleId: 11, active: false })
    expect(() => parse(mockActivateVehicle(11))).toThrowError(expect.objectContaining({ code: 'INVALID_STATUS_TRANSITION' }))
  })

  it('(P1 #134) 43·46 유효 예약(07 7.3 차량 2·4·5·7)이면 409 HAS_ACTIVE_RESERVATION, 45는 예약도 이력(방문 0회 고객 5도 409 HAS_HISTORY)', () => {
    expect(() => parse(mockDeactivateCustomer(4))).toThrowError(expect.objectContaining({ code: 'HAS_ACTIVE_RESERVATION', status: 409 }))
    expect(() => parse(mockDeactivateVehicle(5))).toThrowError(expect.objectContaining({ code: 'HAS_ACTIVE_RESERVATION' }))
    expect(parse(mockDeactivateVehicle(10))).toEqual({ vehicleId: 10, active: false }) // 어제 예약(처리 필요)은 유효 예약이 아니다
    expect(() => parse(mockDeleteCustomer(5))).toThrowError(expect.objectContaining({ code: 'HAS_HISTORY' }))
  })

  it('(P1 #134) 43~47 격리: B 정비소 고객 11·차량 12는 404 (X15)', () => {
    for (const response of [mockDeactivateCustomer(11), mockActivateCustomer(11), mockDeleteCustomer(11), mockDeactivateVehicle(12), mockActivateVehicle(12)]) {
      expect(() => parse(response)).toThrowError(expect.objectContaining({ code: 'NOT_FOUND', status: 404 }))
    }
  })
})

describe('61 우리 정비소 등록 차종 (P1-보완 02-2 A, chagok-docs#317)', () => {
  it('GET /api/vehicle-models, 쿼리·본문 없음, data 그대로', async () => {
    const data = { items: [{ model: '쏘렌토', vehicleCount: 3, lastRegisteredAt: '2026-12-02T15:20:00' }], totalModels: 1 }
    fetchMock.mockResolvedValue(jsonResponse(200, okBody(data)))
    expect(await getVehicleModels()).toEqual(data)
    const [url, init] = fetchMock.mock.calls[0]
    expect(`${init.method} ${url}`).toBe('GET /api/vehicle-models')
    expect(init.body).toBeUndefined()
  })

  it('Mock: A 정비소 시드 차량 11대의 묶음, 세 키만, 최근 등록 내림차순, B 정비소 차량 없음', () => {
    const { items, totalModels } = parse<{ items: Record<string, unknown>[]; totalModels: number }>(mockGetVehicleModels())
    expect(totalModels).toBe(items.length)
    for (const item of items) expect(Object.keys(item).sort()).toEqual(['lastRegisteredAt', 'model', 'vehicleCount'])
    expect(items.reduce((sum, i) => sum + (i.vehicleCount as number), 0)).toBe(11)
    expect(items.find((i) => i.model === '아반떼')?.vehicleCount).toBe(3)
    const times = items.map((i) => i.lastRegisteredAt as string)
    expect([...times].sort().reverse()).toEqual(times)
  })
})
