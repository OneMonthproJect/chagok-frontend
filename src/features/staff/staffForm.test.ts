import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/api/client'
import { NEW_PASSWORD_ERROR } from '@/shared/lib/accountRules'
import { LOGIN_ID_ERROR, LOGIN_ID_TAKEN, NAME_TOO_LONG, staffCreateBody, staffFieldError, staffSubmitDisabled, staffSubmitFailure } from './staffForm'

// S-09 정비사 추가·재발급 칸 규칙 (08 8.1, 05 11장, 09 S-09 「S-01과 같은 규칙·blur 검사」, chagok-frontend#115)
const ok = { loginId: 'mech_kim01', name: '이정비', temporaryPassword: 'Temp#2026a' }

describe('staffFieldError', () => {
  it.each([
    ['5자', 'mech1'],
    ['21자', 'a'.repeat(21)],
    ['숫자로 시작', '1mechanic'],
    ['대문자', 'Mech_kim'],
    ['하이픈', 'mech-kim'],
    ['가운데 공백', 'mech kim'],
  ])('아이디 형식 오류: %s', (_, loginId) => {
    expect(staffFieldError('loginId', { ...ok, loginId })).toBe(LOGIN_ID_ERROR)
  })

  it('아이디 경계: 6자·20자, 앞뒤 공백은 잘라서 본다', () => {
    expect(staffFieldError('loginId', { ...ok, loginId: 'mech_a' })).toBeUndefined()
    expect(staffFieldError('loginId', { ...ok, loginId: 'a'.repeat(20) })).toBeUndefined()
    expect(staffFieldError('loginId', { ...ok, loginId: '  mech_kim01 ' })).toBeUndefined()
  })

  it.each([
    ['7자', 'Ab1!xyz'],
    ['21자', 'Ab1!' + 'x'.repeat(17)],
    ['특수문자 없음', 'Abcdef12'],
    ['숫자 없음', 'Abcdef!!'],
    ['공백 포함', 'Ab1! cdef'],
  ])('임시 비밀번호 규칙 오류: %s', (_, temporaryPassword) => {
    expect(staffFieldError('temporaryPassword', { ...ok, temporaryPassword })).toBe(NEW_PASSWORD_ERROR)
  })

  it('이름은 50자까지(앞뒤 공백 제외)', () => {
    expect(staffFieldError('name', { ...ok, name: '가'.repeat(50) })).toBeUndefined()
    expect(staffFieldError('name', { ...ok, name: '가'.repeat(51) })).toBe(NAME_TOO_LONG)
  })

  it('빈 칸은 문구 없이(버튼만 비활성)', () => {
    const empty = { loginId: '', name: '', temporaryPassword: '' }
    expect(staffFieldError('loginId', empty)).toBeUndefined()
    expect(staffFieldError('name', empty)).toBeUndefined()
    expect(staffFieldError('temporaryPassword', empty)).toBeUndefined()
  })
})

describe('staffSubmitDisabled', () => {
  it('세 칸이 모두 맞고 요청 중이 아닐 때만 누를 수 있다', () => {
    expect(staffSubmitDisabled(ok, false)).toBe(false)
    expect(staffSubmitDisabled(ok, true)).toBe(true)
    expect(staffSubmitDisabled({ ...ok, name: '   ' }, false)).toBe(true)
    expect(staffSubmitDisabled({ ...ok, loginId: 'Mech' }, false)).toBe(true)
    expect(staffSubmitDisabled({ ...ok, temporaryPassword: 'short' }, false)).toBe(true)
  })
})

describe('staffCreateBody', () => {
  it('아이디·이름 앞뒤 공백은 자르고, 임시 비밀번호는 그대로 보낸다', () => {
    expect(staffCreateBody({ loginId: ' mech_kim01 ', name: ' 이정비 ', temporaryPassword: 'Temp#2026a' }))
      .toEqual({ loginId: 'mech_kim01', name: '이정비', temporaryPassword: 'Temp#2026a' })
  })
})

describe('staffSubmitFailure', () => {
  const fields = ['loginId', 'name', 'temporaryPassword'] as const

  it('409 CONFLICT는 아이디 칸 오류 (09 S-09)', () => {
    expect(staffSubmitFailure(new ApiError(409, 'CONFLICT', '이미 있음'), fields)).toEqual({ fieldErrors: { loginId: LOGIN_ID_TAKEN }, notice: null })
  })

  it('400 fieldErrors는 그 칸에, 화면에 없는 칸(51 staffId)은 그 이유를 공통 안내 제목으로', () => {
    const e = new ApiError(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'name', reason: '1~50자로 입력해 주세요.' }])
    expect(staffSubmitFailure(e, fields)).toEqual({ fieldErrors: { name: '1~50자로 입력해 주세요.' }, notice: null })
    const other = new ApiError(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'staffId', reason: '비활성화된 계정입니다.' }])
    const failure = staffSubmitFailure(other, ['temporaryPassword'])
    expect(failure.fieldErrors).toEqual({})
    expect(failure.notice).toBeInstanceOf(ApiError)
    expect((failure.notice as ApiError).message).toBe('비활성화된 계정입니다.')
  })

  it('403·500·네트워크는 공통 안내', () => {
    const forbidden = new ApiError(403, 'FORBIDDEN', '권한이 없습니다.')
    expect(staffSubmitFailure(forbidden, fields)).toEqual({ fieldErrors: {}, notice: forbidden })
  })
})
