// features/auth의 API 호출 (08 01·02·03, P1 24·52). 요청은 shared/api/client를 거친다(fetch 직접 호출 없음).
// Mock은 개발 서버에서 VITE_USE_MOCK=true일 때만, 동적 import()로 불러 운영 번들에 들어가지 않는다 (CONVENTIONS 7장 「Mock」).

import { MOCK_ENABLED, request } from '@/shared/api/client'
import { clearToken, setToken } from '@/shared/lib/tokenStore'
import type {
  AdminLoginResponse,
  LoginRequest,
  LoginResponse,
  Me,
  PasswordChangeRequest,
  StaffRole,
  TermsAgreement,
  TermsAgreementRequest,
} from './types'

/** 화면에 보이는 역할 이름 (06·09 0장 머리 영역) */
export const ROLE_LABEL: Record<StaffRole, string> = { OWNER: '사장', MECHANIC: '정비사' }

/** 로그아웃은 화면에서 토큰을 지우는 것뿐이다 (05 POL-12, 서버 호출 없음) */
export function logout(): void {
  clearToken()
}

/** 08 01. 성공하면 토큰을 저장하고 응답을 돌려준다. 실패는 ApiError(LOGIN_FAILED 등) */
export async function login(body: LoginRequest): Promise<LoginResponse> {
  const data = await request<LoginResponse>('POST', '/api/auth/login', {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockLogin(body)) : undefined,
  })
  setToken(data.accessToken, 'staff')
  return data
}

/**
 * 08 02 서비스 관리자 로그인 (S-01 「서비스 관리자 로그인」 전환, chagok-frontend#128 31-b). 요청·실패 응답은 01과 같다
 * (LOGIN_FAILED·INVALID_INPUT). 성공하면 토큰을 관리자 종류로 저장한다 — 화면은 03을 부르지 않고 S-10으로 간다.
 */
export async function adminLogin(body: LoginRequest): Promise<AdminLoginResponse> {
  const data = await request<AdminLoginResponse>('POST', '/api/admin/auth/login', {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockAdminLogin(body)) : undefined,
  })
  setToken(data.accessToken, 'admin')
  return data
}

/** 08 24 (P1). 성공하면 data 없음. 다음 단계는 03을 다시 불러 정한다. 현재 비밀번호가 틀리면 400 fieldErrors[currentPassword] */
export function changePassword(body: PasswordChangeRequest): Promise<null> {
  return request<null>('POST', '/api/me/password', {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockChangePassword(body)) : undefined,
  })
}

/** 08 52 (P1, 사장). 버전이 현재 버전과 다르면 400 INVALID_INPUT → 화면은 03을 다시 불러 최신 버전을 보인다 */
export function agreeTerms(body: TermsAgreementRequest): Promise<TermsAgreement> {
  return request<TermsAgreement>('POST', '/api/me/terms-agreement', {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockAgreeTerms(body)) : undefined,
  })
}

/** 08 03. 로그인한 계정·정비소 (공통 머리 등에서 사용) */
export function getMe(): Promise<Me> {
  return request<Me>('GET', '/api/me', {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockMe()) : undefined,
    // 08 0.6: 03은 단계가 남아도 부를 수 있다. 단계 403이 와도 S-01로 다시 보내지 않는다(반복 이동 방지, client.ts)
    onboardingAllowed: true,
  })
}
