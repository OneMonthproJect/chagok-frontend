// S-01 로그인 화면의 판단 규칙 (09 S-01, D-68, 디자인 v3.0 S-01 상태 01~07). 화면 없이 테스트할 수 있게 순수 함수로 둔다.

import { DEFAULT_MESSAGES, NETWORK_ERROR } from '@/shared/api/client'

/** 로그인 실패 문구 하나 — 실패 이유를 나누지 않는다 (09 S-01) */
export const LOGIN_FAILED_MESSAGE = '아이디 또는 비밀번호를 확인해 주세요.'

/** 응답 없음 (디자인 S-01 상태 05). 자동으로 다시 보내지 않는다 (05 POL-125) */
export const LOGIN_NETWORK_MESSAGE = '서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'

/** 빈 칸으로 로그인을 누르면 칸 아래에 (디자인 S-01 상태 02) */
export const EMPTY_LOGIN_ID_MESSAGE = '아이디를 입력해 주세요.'
export const EMPTY_PASSWORD_MESSAGE = '비밀번호를 입력해 주세요.'

/** 로그인 화면 위 안내 (디자인 S-01 상태 06·07, D-68) */
export const EXPIRED_MESSAGE = '로그인이 만료되었습니다. 다시 로그인해 주세요.'
export const LOGGED_OUT_MESSAGE = '로그아웃했습니다.'

/** 다른 탭에서 로그아웃해 이동해 왔을 때 (09 S-01, D-90) */
export const OTHER_TAB_LOGOUT_MESSAGE = '다른 탭에서 로그아웃했습니다.'

/** (P1) 로그인 종류 전환 버튼·카드 문구 (09 S-01 「"서비스 관리자 로그인" 전환」 💡, #128 31-b) */
export const ADMIN_LOGIN_LABEL = '서비스 관리자 로그인'
export const STAFF_LOGIN_LABEL = '정비소 계정으로 로그인'

/** (P1) 403 ACCOUNT_INACTIVE로 이동해 왔을 때 (09 S-01 「단계 가드」 💡, 08 0.2 표) */
export const INACTIVE_MESSAGE = '사용할 수 없는 계정입니다. 사장에게 문의해 주세요.'

/** (P2 S6) 403 SHOP_SUSPENDED로 이동해 왔을 때 — ErrorCode 문구 그대로 (09 S-01, chagok-docs#323 계약 확정본 ⓔ) */
export const SUSPENDED_MESSAGE = '정지된 정비소입니다. 서비스 관리자에게 문의해 주세요.'

/** 로그인 화면이 받는 router state: 로그인 가드·401 처리·로그아웃이 넘긴다 */
export interface LoginLocationState {
  from?: unknown
  reason?: unknown
}

export interface LoginNotice {
  kind: 'expired' | 'logout' | 'inactive' | 'suspended'
  message: string
}

/**
 * 로그인 뒤 돌아갈 앱 안 경로. 없거나 쓸 수 없으면 null.
 * 앱 안 경로('/'로 시작, '//'로 시작하지 않음)만 받고, 로그인 화면 자신은 제외한다.
 */
export function returnPath(state: LoginLocationState | null | undefined, loginPath: string): string | null {
  const from = state?.from
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return null
  const pathname = from.split(/[?#]/)[0]
  return pathname === loginPath ? null : from
}

/**
 * (P1) 로그인 화면을 「서비스 관리자 로그인」으로 열지 (chagok-frontend#128 31-b). 돌아갈 곳(from)이 관리자 화면이면 true —
 * 관리자 화면에서 401·다른 탭 로그아웃·로그아웃으로 왔을 때. 그 밖에는 사장·정비사 로그인으로 연다.
 */
export function isAdminReturn(state: LoginLocationState | null | undefined, loginPath: string, adminPath: string): boolean {
  const from = returnPath(state, loginPath)
  if (from === null) return false
  const pathname = from.split(/[?#]/)[0]
  return pathname === adminPath || pathname.startsWith(`${adminPath}/`)
}

export function isExpired(state: LoginLocationState | null | undefined): boolean {
  return state?.reason === 'expired'
}

/** 로그인 화면 위 안내: 401 만료, 로그아웃 (디자인 S-01 상태 06·07), 다른 탭 로그아웃 (D-90, 로그아웃과 같은 모양), (P1) 비활성 계정, (P2 S6) 정지 정비소 (09 S-01) */
export function loginNotice(state: LoginLocationState | null | undefined): LoginNotice | null {
  if (state?.reason === 'expired') return { kind: 'expired', message: EXPIRED_MESSAGE }
  if (state?.reason === 'logout') return { kind: 'logout', message: LOGGED_OUT_MESSAGE }
  if (state?.reason === 'other-tab-logout') return { kind: 'logout', message: OTHER_TAB_LOGOUT_MESSAGE }
  if (state?.reason === 'inactive') return { kind: 'inactive', message: INACTIVE_MESSAGE }
  if (state?.reason === 'suspended') return { kind: 'suspended', message: SUSPENDED_MESSAGE }
  return null
}

/** 403 PASSWORD_CHANGE_REQUIRED·TERMS_AGREEMENT_REQUIRED로 S-01에 보내져 왔는지 (09 S-01 「단계 가드」) */
export function isOnboardingRedirect(state: LoginLocationState | null | undefined): boolean {
  return state?.reason === 'onboarding'
}

/** 빈 칸 검사. 로그인 칸에는 신규 아이디·비밀번호 규칙을 적용하지 않는다 (08 01, 시연 1234) */
export function emptyFieldErrors(loginId: string, password: string): { loginId?: string; password?: string } {
  const errors: { loginId?: string; password?: string } = {}
  if (loginId.trim() === '') errors.loginId = EMPTY_LOGIN_ID_MESSAGE
  if (password === '') errors.password = EMPTY_PASSWORD_MESSAGE
  return errors
}

/**
 * 실패 문구. 아이디·비밀번호 문제(LOGIN_FAILED, 입력 검증 INVALID_INPUT)는 문구 하나로,
 * 응답 없음은 연결 확인 문구로, 그 밖의 서버 오류는 client가 정한 문구(05 POL-128)로 보인다.
 * (P1) ACCOUNT_INACTIVE, (P2 S6) SHOP_SUSPENDED는 null — client가 로그인 화면으로 다시 보내 위 안내(INACTIVE_MESSAGE·SUSPENDED_MESSAGE)로 한 번만 보인다(08 0.2 표).
 */
export function loginErrorMessage(error: unknown): string | null {
  const code = (error as { code?: unknown } | null)?.code
  if (code === 'ACCOUNT_INACTIVE' || code === 'SHOP_SUSPENDED') return null
  if (code === 'LOGIN_FAILED' || code === 'INVALID_INPUT') return LOGIN_FAILED_MESSAGE
  if (code === NETWORK_ERROR) return LOGIN_NETWORK_MESSAGE
  const message = (error as { message?: unknown } | null)?.message
  return typeof message === 'string' && message ? message : DEFAULT_MESSAGES.INTERNAL_ERROR
}
