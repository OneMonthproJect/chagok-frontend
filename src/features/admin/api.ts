// features/admin의 API 호출 (08 31~35, 53·54(chagok-docs#301), 서비스 관리자, S-10). 요청은 shared/api/client를 거친다(fetch 직접 호출 없음).
// 오류는 client가 ApiError로 던진다(05 POL-120~129). 자동으로 다시 보내지 않는다(POL-125).
// Mock은 개발 서버에서 VITE_USE_MOCK=true일 때만, 동적 import()로 불러 운영 번들에 들어가지 않는다 (CONVENTIONS 7장 「Mock」).
// 사장·정비사 토큰이면 서버가 403 FORBIDDEN(X18). 관리자 토큰(02)·라우팅은 features/auth(adminLogin)·app(RequireAdmin)이 맡는다(#128 31-b).

import { MOCK_ENABLED, request } from '@/shared/api/client'
import type {
  OwnerPasswordResetRequest,
  ShopCreateRequest,
  ShopCreateResponse,
  ShopInfo,
  ShopInfoUpdateRequest,
  ShopStatusResponse,
  ShopSummary,
} from './types'

const shopPath = (shopId: number) => `/api/admin/shops/${encodeURIComponent(shopId)}`

/** 08 31 정비소 목록 */
export function listShops(): Promise<ShopSummary[]> {
  return request<ShopSummary[]>('GET', '/api/admin/shops', {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockListShops()) : undefined,
  })
}

/** 08 32 정비소 개설 + 사장 계정 발급. 400 fieldErrors(brn·shopAddress·owner.*), 409 CONFLICT(사장 아이디 중복 — 정비소도 만들지 않음) */
export function createShop(body: ShopCreateRequest): Promise<ShopCreateResponse> {
  return request<ShopCreateResponse>('POST', '/api/admin/shops', {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockCreateShop(body)) : undefined,
  })
}

/** 53 정비소 정보 조회 (chagok-docs#301). 수정 모달이 열 때 최신 값을 채운다. 없는 정비소 404 */
export function getShopInfo(shopId: number): Promise<ShopInfo> {
  return request<ShopInfo>('GET', shopPath(shopId), {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockGetShopInfo(shopId)) : undefined,
  })
}

/** 54 정비소 정보 수정 (chagok-docs#301). 400 fieldErrors(name·phone·brn·shopAddress), 없는 정비소 404. 정지 정비소도 된다 */
export function updateShopInfo(shopId: number, body: ShopInfoUpdateRequest): Promise<ShopInfo> {
  return request<ShopInfo>('PATCH', shopPath(shopId), {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockUpdateShopInfo(shopId, body)) : undefined,
  })
}

/** 08 33 이용 정지. 이미 정지면 409 INVALID_STATUS_TRANSITION, 없는 정비소 404 */
export function suspendShop(shopId: number): Promise<ShopStatusResponse> {
  return request<ShopStatusResponse>('POST', `${shopPath(shopId)}/suspend`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockSuspendShop(shopId)) : undefined,
  })
}

/** 08 34 재개. 이미 이용 중이면 409 INVALID_STATUS_TRANSITION, 없는 정비소 404 */
export function resumeShop(shopId: number): Promise<ShopStatusResponse> {
  return request<ShopStatusResponse>('POST', `${shopPath(shopId)}/resume`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockResumeShop(shopId)) : undefined,
  })
}

/** 08 35 사장 임시 비밀번호 재발급. data null. 400 fieldErrors[temporaryPassword], 없는 정비소 404 */
export function resetOwnerPassword(shopId: number, body: OwnerPasswordResetRequest): Promise<null> {
  return request<null>('POST', `${shopPath(shopId)}/owner-password-reset`, {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockResetOwnerPassword(shopId, body)) : undefined,
  })
}
