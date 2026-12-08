// 개발용 Mock (CONVENTIONS 7장 「Mock」). 08 01·02·03·(P1) 24·52의 사본이며 계약의 기준은 08이다.
// 값은 07 7.1 시드 계정(비밀번호 1234 — 시연용 가상 계정)과 08 JSON 예시. 실제 개인정보 없음.
// api.ts만 동적 import()로 부른다. 화면·pages는 import하지 않는다.

import type { MockResponse } from '@/shared/api/client'
import { isValidNewPassword, NEW_PASSWORD_ERROR } from '@/shared/lib/accountRules'
import type { LoginRequest, Me, PasswordChangeRequest, TermsAgreement, TermsAgreementRequest } from '../types'
import adminLoginOk from './admin-login.json'
import loginOk from './login.json'
import meOk from './me.json'

type AccountState = Pick<Me, 'passwordChangeRequired' | 'termsAgreementRequired' | 'termsVersion' | 'shopProfileRequired'>

/** 08 03·52 예시의 현재 약관 버전 */
export const MOCK_TERMS_VERSION = '2026-11-23'

// shopProfileRequired는 늘 false — Mock은 사업장정보 단계(0.6 5번)를 흉내 내지 않는다(shop Mock 머리 주석 LIMIT)
const OWNER_P1: AccountState = { passwordChangeRequired: false, termsAgreementRequired: true, termsVersion: MOCK_TERMS_VERSION, shopProfileRequired: false }
const MECHANIC_P1: AccountState = { passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null, shopProfileRequired: false }

// 07 7.1 사장·정비사 계정 (A 정비소 2명, B 정비소 1명)
const ACCOUNTS: Record<string, Me> = {
  // P1 계정 상태(08 03): 시드 계정은 비밀번호 변경 불필요, 시드에 약관 동의 행이 없어 사장은 약관 단계(08 0.6, 07 4.4 A안)
  owner_a: { staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터', ...OWNER_P1 },
  mech_a: { staffId: 2, name: '김정비', role: 'MECHANIC', shopId: 1, shopName: '차곡카센터', ...MECHANIC_P1 },
  owner_b: { staffId: 3, name: '최사장', role: 'OWNER', shopId: 2, shopName: '바른카센터', ...OWNER_P1 },
  // ── Mock 전용 가상 계정 (07 시드에 없음). S-01 단계 가드(09 S-01)를 개발 서버에서 확인하려고 둔다
  // 임시 비밀번호로 막 개설된 정비소(S-10)의 사장: 비밀번호 변경 → 약관 동의 (D-60·D-61). 다른 feature Mock은 정비소를 가리지 않는다
  owner_new: { staffId: 101, name: '새사장', role: 'OWNER', shopId: 3, shopName: '새정비소', passwordChangeRequired: true, termsAgreementRequired: true, termsVersion: MOCK_TERMS_VERSION, shopProfileRequired: false },
  // 임시 비밀번호를 받은 정비사: 비밀번호 변경만(정비사에게 약관 단계 없음, D-61)
  mech_new: { staffId: 102, name: '새정비', role: 'MECHANIC', shopId: 1, shopName: '차곡카센터', passwordChangeRequired: true, termsAgreementRequired: false, termsVersion: null, shopProfileRequired: false },
}
/** Mock 전용: 비활성 정비사(staff.active = false). 01 로그인이 403 ACCOUNT_INACTIVE (08 01·0.6, D-57) */
const INACTIVE_LOGIN_IDS: ReadonlySet<string> = new Set(['mech_off'])
const DEMO_PASSWORD = '1234'
const DEFAULT_LOGIN_ID = 'owner_a' // me.json(08 03 예시)과 같은 계정

// 서버 쪽 상태 흉내: 마지막으로 로그인한 계정과, 그 계정이 24·52로 마친 단계. 메모리에만 둔다
// (CONVENTIONS 7장 Mock 「브라우저 저장소에 데이터 쌓지 않음」, 비밀번호·입력값도 두지 않음 — POL-148).
// LIMIT: 새로 고치면 Mock 상태가 처음(owner_a, 약관 동의 전 — 07 4.4 A안)으로 돌아가 S-01 약관 단계가 다시 나온다.
//        새로 고침 뒤 단계 유지는 실제 서버로 확인한다(서버가 상태를 들고 있음, 08 0.6).
interface MockAuthState {
  loginId: string
  updates: Record<string, Partial<AccountState>>
}

function initialState(): MockAuthState {
  return { loginId: DEFAULT_LOGIN_ID, updates: {} }
}

let state: MockAuthState = initialState()

function currentAccount(): Me {
  return { ...ACCOUNTS[state.loginId], ...state.updates[state.loginId] }
}

function updateCurrent(update: Partial<AccountState>): void {
  state = { ...state, updates: { ...state.updates, [state.loginId]: { ...state.updates[state.loginId], ...update } } }
}

/** 테스트 전용: Mock 계정 상태를 처음(owner_a, 마친 단계 없음)으로 */
export function resetAuthMocks(): void {
  state = initialState()
}

function error(status: number, code: string, message: string, fieldErrors: unknown[] = []): MockResponse {
  return { status, body: { success: false, data: null, error: { code, message, fieldErrors, details: null } } }
}

/** 08 01 */
export function mockLogin(body: LoginRequest): MockResponse {
  const fieldErrors = []
  if (!body.loginId) fieldErrors.push({ field: 'loginId', reason: '필수 값입니다.' })
  if (!body.password) fieldErrors.push({ field: 'password', reason: '필수 값입니다.' })
  if (fieldErrors.length > 0) return error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)

  if (INACTIVE_LOGIN_IDS.has(body.loginId) && body.password === DEMO_PASSWORD) {
    return error(403, 'ACCOUNT_INACTIVE', '사용할 수 없는 계정입니다.')
  }
  if (!ACCOUNTS[body.loginId] || body.password !== DEMO_PASSWORD) {
    // 아이디 없음·비밀번호 틀림은 같은 응답 (08 0.3)
    return error(401, 'LOGIN_FAILED', '아이디 또는 비밀번호를 확인해 주세요.')
  }
  state = { ...state, loginId: body.loginId }
  return { status: 200, body: { ...loginOk, data: { ...loginOk.data, staff: currentAccount() } } }
}

// 07 7.1 시드 서비스 관리자(platform_admin) 아이디. 아이디가 staff와 겹쳐도 되는 별도 계정이다(07 3.3, 로그인 API가 다름)
const ADMIN_LOGIN_ID = 'admin'

/** 08 02. 요청 검증·실패 응답은 01과 같다(08 02 「요청 검증이 01과 같다」 — 빈 칸 검사도 mockLogin과 같은 모양). 정비소 계정(owner_a 등)으로는 로그인되지 않는다(다른 표) */
export function mockAdminLogin(body: LoginRequest): MockResponse {
  const fieldErrors = []
  if (!body.loginId) fieldErrors.push({ field: 'loginId', reason: '필수 값입니다.' })
  if (!body.password) fieldErrors.push({ field: 'password', reason: '필수 값입니다.' })
  if (fieldErrors.length > 0) return error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)
  // 아이디는 대소문자를 가리지 않는다(08 0.1 D-72, 서버는 DB 콜레이션)
  if (body.loginId.toLowerCase() !== ADMIN_LOGIN_ID || body.password !== DEMO_PASSWORD) {
    return error(401, 'LOGIN_FAILED', '아이디 또는 비밀번호를 확인해 주세요.')
  }
  return { status: 200, body: adminLoginOk }
}

/** 08 03 */
export function mockMe(): MockResponse {
  return { status: 200, body: { ...meOk, data: currentAccount() } }
}

// ── P1 (08 8.1). 비밀번호 원문은 저장·기록하지 않는다(검사만 하고 버림, POL-142).
// 성공하면 그 계정의 단계 값만 바꾼다 — 다음 03이 남은 단계를 알려 준다(08 0.6 「같은 토큰으로 바로 다음 단계」).

/** 08 24 */
export function mockChangePassword(body: PasswordChangeRequest): MockResponse {
  const fieldErrors = []
  if (!body.currentPassword) fieldErrors.push({ field: 'currentPassword', reason: '필수 값입니다.' })
  if (!isValidNewPassword(body.newPassword ?? '')) fieldErrors.push({ field: 'newPassword', reason: NEW_PASSWORD_ERROR })
  if (fieldErrors.length > 0) return error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)
  if (body.currentPassword !== DEMO_PASSWORD) {
    // 401이 아니라 400 — 화면이 로그아웃되지 않게 (08 24)
    return error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'currentPassword', reason: '현재 비밀번호가 맞지 않습니다.' }])
  }
  updateCurrent({ passwordChangeRequired: false })
  return { status: 200, body: { success: true, data: null, error: null } }
}

/** 08 52 */
export function mockAgreeTerms(body: TermsAgreementRequest): MockResponse {
  const account = currentAccount()
  if (account.passwordChangeRequired) return error(403, 'PASSWORD_CHANGE_REQUIRED', '비밀번호를 먼저 변경해 주세요.')
  if (account.role !== 'OWNER') return error(403, 'FORBIDDEN', '권한이 없습니다.')
  if (body.termsVersion !== MOCK_TERMS_VERSION) {
    return error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'termsVersion', reason: '현재 약관 버전과 다릅니다.' }])
  }
  updateCurrent({ termsAgreementRequired: false, termsVersion: null })
  const data: TermsAgreement = { shopId: account.shopId, termsVersion: body.termsVersion, acceptedAt: '2026-11-24T09:10:00' }
  return { status: 200, body: { success: true, data, error: null } }
}
