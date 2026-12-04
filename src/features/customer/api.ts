// features/customer의 API 호출 (08 05~09). 요청은 shared/api/client를 거친다(fetch 직접 호출 없음).
// 오류는 client가 ApiError로 던진다(05 POL-120~129). 자동으로 다시 보내지 않는다(POL-125).
// Mock은 개발 서버에서 VITE_USE_MOCK=true일 때만, 동적 import()로 불러 운영 번들에 들어가지 않는다 (CONVENTIONS 7장 「Mock」).
// 다른 화면(S-06·S-07·M-02 등)도 이 파일만 부른다 — 05~09는 #19가, 22·23 고객·차량 수정은 #32가 만든다(STARTER 08).

import { MOCK_ENABLED, request } from '@/shared/api/client'
import type {
  ConsentHistoryEntry,
  CustomerAnonymizeResponse,
  RetentionDuePage,
  RetentionDueQuery,
  CustomerCreateRequest,
  CustomerCreateResponse,
  CustomerDetail,
  CustomerSearchParams,
  CustomerSearchResponse,
  CustomerStatusResponse,
  CustomerUpdateRequest,
  CustomerUpdateResponse,
  VehicleAddRequest,
  VehicleActiveResponse,
  VehicleAddResponse,
  VehicleDetail,
  VehicleListParams,
  VehicleListResponse,
  VehicleModelListResponse,
  VehicleUpdateRequest,
  VehicleUpdateResponse,
} from './types'

/** 05 쿼리 문자열. 빈 검색어·정하지 않은 쪽은 빼서 서버 기본값(page 0·size 20)을 쓴다 */
export function customerSearchQuery(params: CustomerSearchParams = {}): string {
  const query = new URLSearchParams()
  const q = params.q?.trim()
  if (q) query.set('q', q)
  if (params.page !== undefined) query.set('page', String(params.page))
  if (params.size !== undefined) query.set('size', String(params.size))
  if (params.includeInactive) query.set('includeInactive', 'true') // (P1) 기본 false는 보내지 않는다
  if (params.sort) query.set('sort', params.sort) // (P2-E5) 없으면 서버 기본 정렬
  const text = query.toString()
  return text ? `?${text}` : ''
}

/** 08 05 검색·목록 (S-05, M-01 중복 확인, M-02 차량 검색) */
export function searchCustomers(params: CustomerSearchParams = {}): Promise<CustomerSearchResponse> {
  return request<CustomerSearchResponse>('GET', `/api/customers${customerSearchQuery(params)}`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockSearchCustomers(params)) : undefined,
  })
}

/** (P2-E5) 차량 목록 — S-05 「차량」 보기 (API 74, chagok-docs#335 규약 3장). 쿼리는 05와 같은 이름 */
export function listVehicles(params: VehicleListParams = {}): Promise<VehicleListResponse> {
  return request<VehicleListResponse>('GET', `/api/vehicles${customerSearchQuery(params)}`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockListVehicles(params)) : undefined,
  })
}

/** 08 06 신규 고객 + 첫 차량 (M-01) */
export function createCustomer(body: CustomerCreateRequest): Promise<CustomerCreateResponse> {
  return request<CustomerCreateResponse>('POST', '/api/customers', {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockCreateCustomer(body)) : undefined,
  })
}

/** 08 07 고객 상세 (S-06) */
export function getCustomer(customerId: number): Promise<CustomerDetail> {
  return request<CustomerDetail>('GET', `/api/customers/${encodeURIComponent(customerId)}`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockGetCustomer(customerId)) : undefined,
  })
}

/** 08 08 기존 고객에 차량 추가 (S-06) */
export function addVehicle(customerId: number, body: VehicleAddRequest): Promise<VehicleAddResponse> {
  return request<VehicleAddResponse>('POST', `/api/customers/${encodeURIComponent(customerId)}/vehicles`, {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockAddVehicle(customerId, body)) : undefined,
  })
}

/** 08 09 차량 정보 (S-07, S-08) */
export function getVehicle(vehicleId: number): Promise<VehicleDetail> {
  return request<VehicleDetail>('GET', `/api/vehicles/${encodeURIComponent(vehicleId)}`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockGetVehicle(vehicleId)) : undefined,
  })
}

/** 08 22 고객 수정 (S-06). 07에서 읽은 version을 함께 보낸다. 다르면 409 CONCURRENT_MODIFICATION */
export function updateCustomer(customerId: number, body: CustomerUpdateRequest): Promise<CustomerUpdateResponse> {
  return request<CustomerUpdateResponse>('PATCH', `/api/customers/${encodeURIComponent(customerId)}`, {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockUpdateCustomer(customerId, body)) : undefined,
  })
}

/** 08 23 차량 수정 (S-07). 09에서 읽은 version을 함께 보낸다. 다르면 409 CONCURRENT_MODIFICATION */
export function updateVehicle(vehicleId: number, body: VehicleUpdateRequest): Promise<VehicleUpdateResponse> {
  return request<VehicleUpdateResponse>('PATCH', `/api/vehicles/${encodeURIComponent(vehicleId)}`, {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockUpdateVehicle(vehicleId, body)) : undefined,
  })
}

/**
 * 08 8.4 48 보관 기간 경과 고객 목록 (S-09, 사장, F-CUS-11, #134 34-5-b). 쪽 나누기(0.1, size 기본 20·최대 50).
 * 오류: 400 INVALID_INPUT(쪽 값), 403 FORBIDDEN. 기준일·5년 경과는 서버가 정한다(화면은 계산하지 않음).
 */
export function getRetentionDue(page = 0, size = 20, params: RetentionDueQuery = {}): Promise<RetentionDuePage> {
  const query = new URLSearchParams({ page: String(page), size: String(size) })
  const q = params.q?.trim()
  if (q) query.set('q', q) // (P2-E5) 이름·연락처 일부
  if (params.sort) query.set('sort', params.sort)
  return request<RetentionDuePage>('GET', `/api/customers/retention-due?${query}`, {
    mock: MOCK_ENABLED ? () => import('./mocks/retention').then((m) => m.mockRetentionDue(page, size, params)) : undefined,
  })
}

/**
 * 08 49 보관 기간 경과 고객 익명화 (S-09, 사장, F-CUS-11). 요청 본문 없음, 되돌릴 수 없다(05 POL-43).
 * 오류: 409 INVALID_STATUS_TRANSITION(이미 익명화)·RETENTION_NOT_REACHED·HAS_ACTIVE_RESERVATION·CONCURRENT_MODIFICATION, 404 NOT_FOUND, 403 FORBIDDEN (08 8.4).
 */
export function anonymizeCustomer(customerId: number): Promise<CustomerAnonymizeResponse> {
  return request<CustomerAnonymizeResponse>('POST', `/api/customers/${encodeURIComponent(customerId)}/anonymize`, {
    mock: MOCK_ENABLED ? () => import('./mocks/retention').then((m) => m.mockAnonymize(customerId)) : undefined,
  })
}

// 08 8.5 43~47 고객·차량 비활성화·활성화·삭제 (S-06·S-07, 사장, F-CUS-10). 모두 요청 본문이 없다.
// 같은 요청을 다시 부르면 409 INVALID_STATUS_TRANSITION(멱등 아님). 409·404를 받으면 화면이 07·09를 다시 불러온다.

/** 08 43 고객 비활성화. 409 INVALID_STATUS_TRANSITION·HAS_ACTIVE_RESERVATION */
export function deactivateCustomer(customerId: number): Promise<CustomerStatusResponse> {
  return request<CustomerStatusResponse>('POST', `/api/customers/${encodeURIComponent(customerId)}/deactivate`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockDeactivateCustomer(customerId)) : undefined,
  })
}

/** 08 44 고객 활성화. 409 INVALID_STATUS_TRANSITION */
export function activateCustomer(customerId: number): Promise<CustomerStatusResponse> {
  return request<CustomerStatusResponse>('POST', `/api/customers/${encodeURIComponent(customerId)}/activate`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockActivateCustomer(customerId)) : undefined,
  })
}

/** 08 45 고객 삭제(이력 없는 차량도 함께). 응답 data null. 409 INVALID_STATUS_TRANSITION·HAS_HISTORY */
export function deleteCustomer(customerId: number): Promise<null> {
  return request<null>('DELETE', `/api/customers/${encodeURIComponent(customerId)}`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockDeleteCustomer(customerId)) : undefined,
  })
}

/** 08 46 차량 비활성화. 409 INVALID_STATUS_TRANSITION(이미 비활성·고객이 ACTIVE 아님)·HAS_ACTIVE_RESERVATION */
export function deactivateVehicle(vehicleId: number): Promise<VehicleActiveResponse> {
  return request<VehicleActiveResponse>('POST', `/api/vehicles/${encodeURIComponent(vehicleId)}/deactivate`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockDeactivateVehicle(vehicleId)) : undefined,
  })
}

/** 08 47 차량 활성화. 409 INVALID_STATUS_TRANSITION(이미 활성·고객이 ACTIVE 아님) */
export function activateVehicle(vehicleId: number): Promise<VehicleActiveResponse> {
  return request<VehicleActiveResponse>('POST', `/api/vehicles/${encodeURIComponent(vehicleId)}/activate`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockActivateVehicle(vehicleId)) : undefined,
  })
}

/** 08 61 우리 정비소 등록 차종(차종 칸 추천, P1-보완 02-2 A). 쿼리·본문 없음 — 정비소는 토큰으로 서버가 정한다(X8·X22) */
export function getVehicleModels(): Promise<VehicleModelListResponse> {
  return request<VehicleModelListResponse>('GET', '/api/vehicle-models', {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockGetVehicleModels()) : undefined,
  })
}

/**
 * (P2-B5) API 66 고객 동의 이력 (S-06, 사장·정비사, 최신순). 요청 본문·쿼리 없음, 쪽 나누기 없는 배열.
 * 오류: 404 NOT_FOUND(없는 고객·다른 정비소 고객). 기록 시작 전 변경은 이력에 없다(빈 배열일 수 있음). 계약: chagok-docs#323
 */
export function getConsentHistory(customerId: number): Promise<ConsentHistoryEntry[]> {
  return request<ConsentHistoryEntry[]>('GET', `/api/customers/${encodeURIComponent(customerId)}/consent-history`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockGetConsentHistory(customerId)) : undefined,
  })
}
