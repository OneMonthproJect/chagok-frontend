// S-09 정비사 계정 탭의 입력 판단 (09 S-09, 08 8.1 26·51, 05 11장, chagok-frontend#115). 순수 함수.
// 아이디·임시 비밀번호 규칙은 shared/lib/accountRules 한 곳을 쓴다(S-01·S-10과 같은 규칙, 09 S-09 「S-01과 같은 규칙·blur 검사」).
// 빈 칸은 오류 문구 없이 버튼만 비활성(S-01 비밀번호 단계와 같음).

import { ApiError } from '@/shared/api/client'
import { isValidNewLoginId, isValidNewPassword, NEW_PASSWORD_ERROR } from '@/shared/lib/accountRules'

/** 아이디 형식 오류 💡 — 09에 문구가 없어 규칙(08 8.1)을 그대로 풀어 쓴다 ❓(09 S-09 보완 대상) */
export const LOGIN_ID_ERROR = '영문 소문자로 시작하는 6~20자(영문 소문자·숫자·_)로 입력해 주세요.'
/** 아이디 중복 409 CONFLICT → 아이디 칸 오류 (09 S-09) 💡 문구 */
export const LOGIN_ID_TAKEN = '이미 사용 중인 아이디입니다.'
/** 이름 50자 초과 (08 26 `name` 1~50자) 💡 문구 — 09 S-10 「200자 이하로 입력해 주세요.」와 같은 모양 */
export const NAME_TOO_LONG = '1~50자로 입력해 주세요.' // 08 26 name 문구와 같다(칸마다 문구 하나, chagok-docs#338)
/** 임시 비밀번호 전달 안내 (09 S-09, D-60 A03) */
export const HANDOVER_NOTICE = '임시 비밀번호는 저장 후 다시 보여 주지 않습니다. 정비사에게 별도 채널로 직접 전달해 주세요.'
/** 임시 비밀번호 칸 도움말 — 새 비밀번호와 같은 규칙 (08 8.1) */
export { NEW_PASSWORD_HINT as TEMP_PASSWORD_HINT } from '@/shared/lib/accountRules'

export interface StaffFormValues {
  loginId: string
  name: string
  temporaryPassword: string
}
export type StaffFormField = keyof StaffFormValues
export type StaffFormErrors = Partial<Record<StaffFormField, string>>

/** 칸 하나의 화면 규칙 오류. 빈 칸은 undefined */
export function staffFieldError(field: StaffFormField, values: StaffFormValues): string | undefined {
  if (field === 'loginId') {
    const id = values.loginId.trim()
    return id !== '' && !isValidNewLoginId(id) ? LOGIN_ID_ERROR : undefined
  }
  if (field === 'name') return values.name.trim().length > 50 ? NAME_TOO_LONG : undefined
  return values.temporaryPassword !== '' && !isValidNewPassword(values.temporaryPassword) ? NEW_PASSWORD_ERROR : undefined
}

/** 「추가」 버튼 비활성: 빈 칸 / 규칙 미충족 / 요청 중 */
export function staffSubmitDisabled(values: StaffFormValues, pending: boolean): boolean {
  if (pending) return true
  if (values.loginId.trim() === '' || values.name.trim() === '' || values.temporaryPassword === '') return true
  return (['loginId', 'name', 'temporaryPassword'] as const).some((f) => staffFieldError(f, values) !== undefined)
}

/** 26으로 보낼 본문. 아이디·이름 앞뒤 공백은 화면이 자른다(05 신규 아이디, 08 0.1). 임시 비밀번호는 그대로 */
export function staffCreateBody(values: StaffFormValues): StaffFormValues {
  return { loginId: values.loginId.trim(), name: values.name.trim(), temporaryPassword: values.temporaryPassword }
}

/** 26·51 실패를 칸 오류와 공통 안내로 나눈다. 409 CONFLICT → 아이디 칸, 400 fieldErrors → 그 칸, 나머지 → 공통 안내 */
export function staffSubmitFailure(error: unknown, fields: readonly StaffFormField[]): { fieldErrors: StaffFormErrors; notice: unknown } {
  if (error instanceof ApiError && error.status === 409 && error.code === 'CONFLICT' && fields.includes('loginId')) {
    return { fieldErrors: { loginId: LOGIN_ID_TAKEN }, notice: null }
  }
  if (error instanceof ApiError && error.code === 'INVALID_INPUT' && error.fieldErrors.length > 0) {
    const fieldErrors: StaffFormErrors = {}
    for (const fe of error.fieldErrors) {
      if ((fields as readonly string[]).includes(fe.field)) fieldErrors[fe.field as StaffFormField] = fe.reason
    }
    if (Object.keys(fieldErrors).length > 0) return { fieldErrors, notice: null }
    // 화면에 없는 칸(51의 staffId: 비활성·사장 계정)은 그 이유를 공통 안내 제목으로 보인다 (08 8.1 51)
    const reasons = error.fieldErrors.map((fe) => fe.reason).filter(Boolean)
    if (reasons.length > 0) return { fieldErrors: {}, notice: new ApiError(error.status, error.code, reasons.join(' '), error.fieldErrors) }
  }
  return { fieldErrors: {}, notice: error }
}
