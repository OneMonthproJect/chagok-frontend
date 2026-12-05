// S-01 P1 단계(비밀번호 변경·약관 동의)의 화면 판단 (09 S-01, 08 24·52). 순수 함수 — 단계 자체(어느 단계인지)는 03 응답이 정하고
// 여기서는 계산하지 않는다(08 0.6 「판정은 서버」).

import { ApiError } from '@/shared/api/client'
import { isValidNewPassword, NEW_PASSWORD_ERROR, PASSWORD_CONFIRM_ERROR } from '@/shared/lib/accountRules'
import type { Me } from './types'

/** S-01 안의 P1 단계 (09 S-01) */
export type OnboardingStep = 'password' | 'terms' | 'shopProfile'

/**
 * 03 응답이 남겼다고 한 단계 하나. 09 S-01·08 0.6 순서대로 읽기만 한다:
 * passwordChangeRequired → termsAgreementRequired → shopProfileRequired(P2-E1 새 5번, 사장만) → 없음.
 * 값이 true일 때만 단계다 — P1 필드를 아직 보내지 않는 서버(chagok-backend#151 전)에서는 단계 없음(P0 동작 그대로).
 */
export function nextOnboardingStep(
  me: Pick<Me, 'passwordChangeRequired' | 'termsAgreementRequired' | 'shopProfileRequired'> | null | undefined,
): OnboardingStep | null {
  if (me?.passwordChangeRequired === true) return 'password'
  if (me?.termsAgreementRequired === true) return 'terms'
  if (me?.shopProfileRequired === true) return 'shopProfile'
  return null
}

export interface PasswordStepValues {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}
export type PasswordStepField = keyof PasswordStepValues
export type PasswordStepErrors = Partial<Record<PasswordStepField, string>>

/** 칸 하나의 오류 문구(09 S-01). 비어 있으면 문구 없이 버튼만 비활성(빈 칸은 오류로 표시하지 않음) */
export function passwordFieldError(field: PasswordStepField, values: PasswordStepValues): string | undefined {
  if (field === 'newPassword') {
    return values.newPassword !== '' && !isValidNewPassword(values.newPassword) ? NEW_PASSWORD_ERROR : undefined
  }
  if (field === 'confirmPassword') {
    return values.confirmPassword !== '' && values.confirmPassword !== values.newPassword ? PASSWORD_CONFIRM_ERROR : undefined
  }
  return undefined // 현재(임시) 비밀번호는 조합 규칙 없음
}

/** 「비밀번호 변경」 버튼 비활성 4조건 (09 S-01): 빈 칸 / 조합 미충족 / 확인 불일치 / 요청 중 */
export function passwordSubmitDisabled(values: PasswordStepValues, pending: boolean): boolean {
  return (
    pending ||
    values.currentPassword === '' ||
    values.newPassword === '' ||
    values.confirmPassword === '' ||
    !isValidNewPassword(values.newPassword) ||
    values.confirmPassword !== values.newPassword
  )
}

/** 24 실패를 칸 오류와 공통 안내로 나눈다. 400 fieldErrors는 그 칸에(currentPassword → 「현재 비밀번호가 맞지 않습니다.」), 나머지는 공통 안내 */
export function passwordSubmitFailure(error: unknown): { fieldErrors: PasswordStepErrors; notice: unknown } {
  if (error instanceof ApiError && error.code === 'INVALID_INPUT' && error.fieldErrors.length > 0) {
    const fieldErrors: PasswordStepErrors = {}
    for (const fe of error.fieldErrors) {
      if (fe.field === 'currentPassword' || fe.field === 'newPassword') fieldErrors[fe.field] = fe.reason
    }
    if (Object.keys(fieldErrors).length > 0) return { fieldErrors, notice: null }
  }
  return { fieldErrors: {}, notice: error }
}

/** 52 실패 중 「버전이 현재 버전과 다름」(400 INVALID_INPUT)인지 — 화면은 03을 다시 불러 최신 버전을 보이고 다시 체크하게 한다 */
export function isTermsVersionMismatch(error: unknown): boolean {
  return error instanceof ApiError && error.status === 400 && error.code === 'INVALID_INPUT'
}
