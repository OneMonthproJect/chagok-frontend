// 개발용 Mock (CONVENTIONS 7장 「Mock」). 08 01·03·(P1) 24·52의 사본이며 계약의 기준은 08이다.
// 값은 07 7.1 시드 계정(비밀번호 1234 — 시연용 가상 계정)과 08 JSON 예시. 실제 개인정보 없음.
// api.ts만 동적 import()로 부른다. 화면·pages는 import하지 않는다.

import type { MockResponse } from '@/shared/api/client'
import { isValidNewPassword, NEW_PASSWORD_ERROR } from '@/shared/lib/accountRules'
import type { LoginRequest, Me, PasswordChangeRequest, TermsAgreement, TermsAgreementRequest } from '../types'
import loginOk from './login.json'
import meOk from './me.json'

const OWNER_P1 = { passwordChangeRequired: false, termsAgreementRequired: true, termsVersion: '2026-11-23' }
const MECHANIC_P1 = { passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null }

// 07 7.1 사장·정비사 계정 (A 정비소 2명, B 정비소 1명)
const ACCOUNTS: Record<string, Me> = {
  // P1 계정 상태(08 03): 시드 계정은 비밀번호 변경 불필요, 시드에 약관 동의 행이 없어 사장은 약관 단계(08 0.6, 07 4.4 A안)
  owner_a: { staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터', ...OWNER_P1 },
  mech_a: { staffId: 2, name: '김정비', role: 'MECHANIC', shopId: 1, shopName: '차곡카센터', ...MECHANIC_P1 },
  owner_b: { staffId: 3, name: '최사장', role: 'OWNER', shopId: 2, shopName: '바른카센터', ...OWNER_P1 },
}
const DEMO_PASSWORD = '1234'

// 마지막으로 로그인한 Mock 계정 (메모리에만, 브라우저 저장소에 두지 않음)
let current: Me = meOk.data as Me

function error(status: number, code: string, message: string, fieldErrors: unknown[] = []): MockResponse {
  return { status, body: { success: false, data: null, error: { code, message, fieldErrors, details: null } } }
}

/** 08 01 */
export function mockLogin(body: LoginRequest): MockResponse {
  const fieldErrors = []
  if (!body.loginId) fieldErrors.push({ field: 'loginId', reason: '필수 값입니다.' })
  if (!body.password) fieldErrors.push({ field: 'password', reason: '필수 값입니다.' })
  if (fieldErrors.length > 0) return error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)

  const staff = ACCOUNTS[body.loginId]
  if (!staff || body.password !== DEMO_PASSWORD) {
    // 아이디 없음·비밀번호 틀림은 같은 응답 (08 0.3)
    return error(401, 'LOGIN_FAILED', '아이디 또는 비밀번호를 확인해 주세요.')
  }
  current = staff
  return { status: 200, body: { ...loginOk, data: { ...loginOk.data, staff } } }
}

/** 08 03 */
export function mockMe(): MockResponse {
  return { status: 200, body: { ...meOk, data: current } }
}

// ── P1 (08 8.1). 비밀번호 원문은 저장·기록하지 않는다(검사만 하고 버림, POL-142). 계정 상태를 바꾸는 단계 흐름은
// 단계 가드(L3)를 붙일 때 함께 정한다 — 지금은 요청 하나의 응답 모양만 08과 같게 둔다.

/** 08 03·52 예시의 현재 약관 버전 */
export const MOCK_TERMS_VERSION = OWNER_P1.termsVersion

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
  return { status: 200, body: { success: true, data: null, error: null } }
}

/** 08 52 */
export function mockAgreeTerms(body: TermsAgreementRequest): MockResponse {
  if (current.role !== 'OWNER') return error(403, 'FORBIDDEN', '권한이 없습니다.')
  if (body.termsVersion !== MOCK_TERMS_VERSION) {
    return error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'termsVersion', reason: '현재 약관 버전과 다릅니다.' }])
  }
  const data: TermsAgreement = { shopId: current.shopId, termsVersion: body.termsVersion, acceptedAt: '2026-11-24T09:10:00' }
  return { status: 200, body: { success: true, data, error: null } }
}
