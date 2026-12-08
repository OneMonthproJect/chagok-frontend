// features/auth의 API 호출 (08 01·02·03, P1 24·52). 요청은 shared/api/client를 거친다(fetch 직접 호출 없음).
// Mock은 개발 서버에서 VITE_USE_MOCK=true일 때만, 동적 import()로 불러 운영 번들에 들어가지 않는다 (CONVENTIONS 7장 「Mock」).

import { ApiError, MOCK_ENABLED, request } from '@/shared/api/client'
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
 * 08 02 서비스 관리자 로그인. 요청·실패 응답은 01과 같다(LOGIN_FAILED·INVALID_INPUT).
 * 성공하면 토큰을 관리자 종류로 저장한다 — 화면은 03을 부르지 않고 S-10으로 간다. S-01은 {@link loginAnyAccount}로만 부른다.
 */
export async function adminLogin(body: LoginRequest): Promise<AdminLoginResponse> {
  const data = await request<AdminLoginResponse>('POST', '/api/admin/auth/login', {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockAdminLogin(body)) : undefined,
  })
  setToken(data.accessToken, 'admin')
  return data
}

/** 01·02 중 어느 쪽으로 로그인했는지 */
export type LoginResult = { kind: 'staff'; data: LoginResponse } | { kind: 'admin'; data: AdminLoginResponse }

/**
 * S-01 한 카드에서 아이디로 정비소·서비스 관리자를 가른다(전환 버튼 없음). 01을 먼저 부르고,
 * 01이 아이디·비밀번호 실패(401 LOGIN_FAILED)나 시도 제한(429 LOGIN_TOO_MANY_ATTEMPTS)이면 같은 값으로 02를 한 번 부른다.
 * - 그 밖의 01 실패(입력 검증 400, 비활성·정지 403, 응답 없음 등)는 02를 부르지 않고 그대로 던진다 — 비밀번호가 맞은 정비소 계정이다.
 * - 02도 LOGIN_FAILED면 01의 오류를 던진다(정비소 계정의 시도 제한 429 문구가 가려지지 않게). 02의 다른 오류(429·응답 없음·500)는 그대로 — 09 S-01.
 * 왜 429에도 02를 부르나: 서버는 01의 없는 아이디 실패도 센다(D-97). 관리자 아이디는 01에서 늘 실패로 세져
 * 15분 안에 다섯 번 로그인하면 01이 429가 되는데, 여기서 멈추면 관리자가 잠긴다.
 * LIMIT: 정비소와 관리자가 같은 아이디·비밀번호를 쓰면 정비소로 로그인된다(두 표의 아이디 겹침은 서버가 아직 막지 않음 — 시연 뒤 후속).
 * LIMIT: 관리자 로그인마다 01 실패가 한 번씩 서버 감사 로그(LOGIN_FAILED)에 남고, IP 기준 요청 수(1분 30회)를 두 번 쓴다.
 */
export async function loginAnyAccount(body: LoginRequest): Promise<LoginResult> {
  try {
    return { kind: 'staff', data: await login(body) }
  } catch (staffError) {
    if (!(staffError instanceof ApiError) || (staffError.code !== 'LOGIN_FAILED' && staffError.code !== 'LOGIN_TOO_MANY_ATTEMPTS')) throw staffError
    try {
      return { kind: 'admin', data: await adminLogin(body) }
    } catch (adminError) {
      throw adminError instanceof ApiError && adminError.code === 'LOGIN_FAILED' ? staffError : adminError
    }
  }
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
