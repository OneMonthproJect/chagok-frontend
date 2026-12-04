// features/shop의 API 호출 (P2-E1, 08 8.14 API 67~73). 요청은 shared/api/client를 거친다.
// 개발 서버 Mock(VITE_USE_MOCK=true)과 실서버(chagok-backend#249) 모두 같은 모양 — Mock과 실제 연동 완료는 구분한다.
// 막는 것은 서버다: 68·70·71·72는 사장만(정비사·관리자 403), 정비소는 토큰 shopId만.

import { MOCK_ENABLED, request } from '@/shared/api/client'
import type {
  AddressSearchResponse, BusinessHours, BusinessHoursRequest, ClosureRequest, ClosureResponse, SavedBusinessHours, SavedShopProfile, ShopProfile,
  ShopProfileRequest,
} from './types'

const mocks = () => import('./mocks')

/** 67 사업장정보(+ 오늘 운영시간) */
export function getShopProfile(): Promise<ShopProfile> {
  return request<ShopProfile>('GET', '/api/shop/profile', { mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockGetShopProfile()) : undefined })
}

/** 68 사업장정보 저장(사장). 400 fieldErrors, 409 CONCURRENT_MODIFICATION(version)·CONFLICT(BRN 중복) */
export function saveShopProfile(body: ShopProfileRequest): Promise<SavedShopProfile> {
  return request<SavedShopProfile>('PUT', '/api/shop/profile', {
    body,
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockSaveShopProfile(body)) : undefined,
  })
}

/** 69 운영시간·임시 휴무 */
export function getBusinessHours(): Promise<BusinessHours> {
  return request<BusinessHours>('GET', '/api/shop/business-hours', {
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockGetBusinessHours()) : undefined,
  })
}

/** 70 운영시간 저장(사장) — 응답에 충돌 예약 목록(자동 취소 없음) */
export function saveBusinessHours(body: BusinessHoursRequest): Promise<SavedBusinessHours> {
  return request<SavedBusinessHours>('PUT', '/api/shop/business-hours', {
    body,
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockSaveBusinessHours(body)) : undefined,
  })
}

/** 71 임시 휴무 추가(사장) — 같은 날짜 409 CONFLICT */
export function addClosure(body: ClosureRequest): Promise<ClosureResponse> {
  return request<ClosureResponse>('POST', '/api/shop/closures', {
    body,
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockAddClosure(body)) : undefined,
  })
}

/** 72 임시 휴무 삭제(사장) — 없는 날짜 404 */
export function deleteClosure(date: string): Promise<{ date: string }> {
  return request<{ date: string }>('DELETE', `/api/shop/closures/${encodeURIComponent(date)}`, {
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockDeleteClosure(date)) : undefined,
  })
}

/** 73 주소 검색(사장) — 59와 같은 규칙·모양. 외부 장애·키 없음은 200 status UNAVAILABLE */
export function searchShopAddress(keyword: string, page: number): Promise<AddressSearchResponse> {
  const query = new URLSearchParams({ keyword, page: String(page) })
  return request<AddressSearchResponse>('GET', `/api/shop/address-search?${query}`, {
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockSearchShopAddress(keyword, page)) : undefined,
  })
}
