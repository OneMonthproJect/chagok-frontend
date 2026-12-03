// 개발용 Mock (CONVENTIONS 7장 「Mock」) — 08 25·26·50·51. 계약의 기준은 08이다.
// 값은 07 7.1 시드: A 정비소(차곡카센터)의 owner_a(1, 사장)·mech_a(2, 정비사). B 정비소 owner_b(3)는 다른 정비소라 25에 나오지 않고 51은 404(X15).
// 26으로 만든 계정은 메모리에만 둔다(새로 고치면 처음으로). 임시 비밀번호는 검사만 하고 저장·기록하지 않는다(08 8.1, POL-142).
// LIMIT: Mock은 로그인 계정을 모른다. 다른 Mock과 같이 A 정비소 사장으로 본다 — 정비사 토큰의 403 FORBIDDEN은 실제 서버로 확인한다.
// api.ts만 동적 import()로 부른다. 화면·pages는 import하지 않는다.

import type { MockResponse } from '@/shared/api/client'
import { isValidNewLoginId, isValidNewPassword, NEW_PASSWORD_ERROR } from '@/shared/lib/accountRules'
import type { StaffAccount, StaffCreateRequest, StaffPasswordResetRequest } from '../types'

// 비밀번호 400 문구는 08 8.1 공통 입력 규칙(24·26·32·35·51 같은 문구, chagok-docs#288) = 백엔드 PasswordRule = auth·admin Mock과 같다
const PASSWORD_REASON = NEW_PASSWORD_ERROR

const SEED_ACCOUNTS: StaffAccount[] = [
  { staffId: 1, loginId: 'owner_a', name: '박사장', role: 'OWNER' },
  { staffId: 2, loginId: 'mech_a', name: '김정비', role: 'MECHANIC' },
]
/** 다른 정비소의 정비소 계정 — 25에는 안 나오지만 아이디 중복(staff.login_id 전체에서 유일)에는 걸린다 (07 7.1) */
const OTHER_LOGIN_IDS = ['owner_b']

let accounts: StaffAccount[] = [...SEED_ACCOUNTS]
let nextId = 100

export function resetStaffMocks(): void {
  accounts = [...SEED_ACCOUNTS]
  nextId = 100
  deactivated = new Set()
}

function error(status: number, code: string, message: string, fieldErrors: unknown[] = [], details: unknown = null): MockResponse {
  return { status, body: { success: false, data: null, error: { code, message, fieldErrors, details } } }
}

/**
 * 50: 07 7.3 시드에서 유효 예약의 담당인 계정과, 그 가운데 가장 이른 예약 id (reservation Mock seed.json의 예약 5 — 오늘 09:00 진행 중).
 * feature끼리 import하지 않으므로(CONVENTIONS 7장) 예약 Mock을 읽지 않고 시드 값을 적어 둔다.
 * LIMIT: 개발 서버에서 예약 담당을 바꿔도 여기에는 반영되지 않는다 — 재배정 뒤 비활성화는 실제 서버로 확인한다
 */
const ACTIVE_RESERVATION_OF: Record<number, number> = { 2: 5 }
/** 50으로 비활성화한 계정 (25에서 빠짐, 다시 보내면 409) */
let deactivated = new Set<number>()

/** 08 25 */
export function mockGetStaff(): MockResponse {
  const data = accounts.filter((a) => !deactivated.has(a.staffId)).sort((a, b) => a.staffId - b.staffId)
  return { status: 200, body: { success: true, data, error: null } }
}

/** 08 26 */
export function mockCreateStaff(body: StaffCreateRequest): MockResponse {
  const fieldErrors = []
  if (!isValidNewLoginId(body.loginId ?? '')) fieldErrors.push({ field: 'loginId', reason: '6~20자, 영문 소문자로 시작하고 소문자·숫자·밑줄만 쓸 수 있습니다.' }) // 백엔드 LoginIdRule 문구 그대로
  // 백엔드 StaffCreateRequest와 같게: 앞뒤 공백을 뺀 뒤 비었으면 「필수 입력입니다.」, 50자 넘으면 「1~50자로 입력해 주세요.」(32 owner.name과 같음)
  const name = (body.name ?? '').trim()
  if (name.length < 1) fieldErrors.push({ field: 'name', reason: '필수 입력입니다.' })
  else if (name.length > 50) fieldErrors.push({ field: 'name', reason: '1~50자로 입력해 주세요.' })
  if (!isValidNewPassword(body.temporaryPassword ?? '')) fieldErrors.push({ field: 'temporaryPassword', reason: PASSWORD_REASON })
  if (fieldErrors.length > 0) return error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)

  const taken = accounts.some((a) => a.loginId === body.loginId) || OTHER_LOGIN_IDS.includes(body.loginId)
  if (taken) return error(409, 'CONFLICT', '이미 사용 중인 값입니다.')

  const staffId = nextId++
  accounts = [...accounts, { staffId, loginId: body.loginId, name, role: 'MECHANIC' }]
  return { status: 200, body: { success: true, data: { staffId }, error: null } }
}

/** 08 51 */
export function mockResetPassword(staffId: number, body: StaffPasswordResetRequest): MockResponse {
  const target = accounts.find((a) => a.staffId === staffId)
  if (!target) return error(404, 'NOT_FOUND', '찾을 수 없습니다.')
  if (target.role === 'OWNER') {
    return error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'staffId', reason: '사장 계정은 여기서 재발급할 수 없습니다.' }])
  }
  if (deactivated.has(staffId)) {
    // 비활성 정비사는 재발급 대상이 아니다(08 8.1 51, 백엔드와 같은 문구)
    return error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'staffId', reason: '비활성화된 계정입니다.' }])
  }
  if (!isValidNewPassword(body.temporaryPassword ?? '')) {
    return error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'temporaryPassword', reason: PASSWORD_REASON }])
  }
  return { status: 200, body: { success: true, data: null, error: null } }
}

/** 08 50 — 서버 확인 순서: 소유(404) → 사장 400 → 이미 비활성 409 → 유효 예약 409 → 저장 (08 8.1 50) */
export function mockDeactivateStaff(staffId: number): MockResponse {
  const target = accounts.find((a) => a.staffId === staffId)
  if (!target) return error(404, 'NOT_FOUND', '찾을 수 없습니다.')
  if (target.role === 'OWNER') {
    return error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'staffId', reason: '사장 계정은 비활성화할 수 없습니다.' }])
  }
  if (deactivated.has(staffId)) return error(409, 'INVALID_STATUS_TRANSITION', '지금 상태에서는 할 수 없는 변경입니다.')
  const reservationId = ACTIVE_RESERVATION_OF[staffId]
  if (reservationId !== undefined) {
    return error(409, 'HAS_ACTIVE_RESERVATION', '유효한 예약이 있어 처리할 수 없습니다. 예약을 먼저 정리해 주세요.', [], { reservationId })
  }
  deactivated = new Set(deactivated).add(staffId)
  return { status: 200, body: { success: true, data: { staffId, active: false }, error: null } }
}
