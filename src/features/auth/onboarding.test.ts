import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, parseResponse } from '@/shared/api/client'
import { NEW_PASSWORD_ERROR, PASSWORD_CONFIRM_ERROR } from '@/shared/lib/accountRules'
import { agreeTerms, changePassword } from './api'
import { MOCK_TERMS_VERSION, mockAgreeTerms, mockChangePassword, mockLogin, mockMe, resetAuthMocks } from './mocks'
import {
  isTermsVersionMismatch, nextOnboardingStep, passwordFieldError, passwordSubmitDisabled, passwordSubmitFailure,
} from './onboardingFlow'
import type { Me, TermsAgreement } from './types'

// S-01 P1 단계 (08 24·52, 09 S-01, chagok-frontend#128): API 호출·Mock·화면 판단. 비밀번호 값은 시험용 가상 값이다.

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

describe('changePassword·agreeTerms (08 24·52)', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: () => 'token', setItem: () => {}, removeItem: () => {} })
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('24: POST /api/me/password, 확인 칸은 보내지 않는다', async () => {
    fetchMock.mockResolvedValue(json(200, { success: true, data: null, error: null }))
    await expect(changePassword({ currentPassword: 'temp!234', newPassword: 'newpass1!' })).resolves.toBeNull()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/me/password')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ currentPassword: 'temp!234', newPassword: 'newpass1!' })
  })

  it('24: 현재 비밀번호가 틀리면 400 fieldErrors — 401이 아니라 로그아웃하지 않는다', async () => {
    fetchMock.mockResolvedValue(json(400, { success: false, data: null, error: { code: 'INVALID_INPUT', message: '입력값을 확인해 주세요.', fieldErrors: [{ field: 'currentPassword', reason: '현재 비밀번호가 맞지 않습니다.' }], details: null } }))
    const err = await changePassword({ currentPassword: 'wrong', newPassword: 'newpass1!' }).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(400)
    expect(passwordSubmitFailure(err)).toEqual({ fieldErrors: { currentPassword: '현재 비밀번호가 맞지 않습니다.' }, notice: null })
  })

  it('52: POST /api/me/terms-agreement { termsVersion }, 응답은 08 예시 모양', async () => {
    const data = { shopId: 1, termsVersion: '2026-11-23', acceptedAt: '2026-11-24T09:10:00' }
    fetchMock.mockResolvedValue(json(200, { success: true, data, error: null }))
    await expect(agreeTerms({ termsVersion: '2026-11-23' })).resolves.toEqual(data)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/me/terms-agreement')
    expect(JSON.parse(init.body)).toEqual({ termsVersion: '2026-11-23' })
  })
})

describe('mock 24·52', () => {
  beforeEach(() => resetAuthMocks())

  it('24: 시연 비밀번호(1234)가 현재 비밀번호면 성공, 틀리면 400 currentPassword, 조합 미충족은 400 newPassword', () => {
    expect(mockChangePassword({ currentPassword: '1234', newPassword: 'newpass1!' }).status).toBe(200)
    const wrong = mockChangePassword({ currentPassword: 'nope', newPassword: 'newpass1!' })
    expect(wrong.status).toBe(400)
    expect(JSON.stringify(wrong.body)).toContain('현재 비밀번호가 맞지 않습니다.')
    const weak = mockChangePassword({ currentPassword: '1234', newPassword: 'short' })
    expect(JSON.stringify(weak.body)).toContain('"field":"newPassword"')
    // 응답에 비밀번호 원문이 없다 (08 8.1)
    expect(JSON.stringify(wrong.body)).not.toContain('nope')
  })

  it('52: 사장·현재 버전이면 08 예시, 버전이 다르면 400, 정비사는 403', () => {
    mockLogin({ loginId: 'owner_a', password: '1234' })
    const ok = mockAgreeTerms({ termsVersion: MOCK_TERMS_VERSION })
    expect(parseResponse<TermsAgreement>(ok.status, ok.body)).toEqual({ shopId: 1, termsVersion: '2026-11-23', acceptedAt: '2026-11-24T09:10:00' })
    expect(mockAgreeTerms({ termsVersion: '2025-01-01' }).status).toBe(400)
    mockLogin({ loginId: 'mech_a', password: '1234' })
    expect(mockAgreeTerms({ termsVersion: MOCK_TERMS_VERSION }).status).toBe(403)
    mockLogin({ loginId: 'owner_a', password: '1234' })
  })

  const meNow = () => parseResponse<Me>(mockMe().status, mockMe().body)

  it('(단계 가드) 새 사장: 03 비밀번호 단계 → 24 성공 → 약관 단계 → 52 성공 → 단계 없음 (08 0.6 같은 토큰으로 다음 단계)', () => {
    expect(mockLogin({ loginId: 'owner_new', password: '1234' }).status).toBe(200)
    expect(nextOnboardingStep(meNow())).toBe('password')
    // 비밀번호를 바꾸기 전 52는 403 PASSWORD_CHANGE_REQUIRED (08 52 에러)
    expect((mockAgreeTerms({ termsVersion: MOCK_TERMS_VERSION }).body as { error: { code: string } }).error.code).toBe('PASSWORD_CHANGE_REQUIRED')
    expect(mockChangePassword({ currentPassword: '1234', newPassword: 'newpass1!' }).status).toBe(200)
    expect(nextOnboardingStep(meNow())).toBe('terms')
    expect(meNow().termsVersion).toBe(MOCK_TERMS_VERSION)
    expect(mockAgreeTerms({ termsVersion: MOCK_TERMS_VERSION }).status).toBe(200)
    expect(meNow()).toMatchObject({ passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null })
    expect(nextOnboardingStep(meNow())).toBeNull()
  })

  it('(P2-E1 0.6 새 5번) 비밀번호 → 약관 → 사업장정보 순서로 하나씩, 필드가 없거나 false면 단계 없음(서버 판정만 읽음)', () => {
    const base = { passwordChangeRequired: false, termsAgreementRequired: false }
    expect(nextOnboardingStep({ ...base, passwordChangeRequired: true, termsAgreementRequired: true, shopProfileRequired: true })).toBe('password')
    expect(nextOnboardingStep({ ...base, termsAgreementRequired: true, shopProfileRequired: true })).toBe('terms')
    expect(nextOnboardingStep({ ...base, shopProfileRequired: true })).toBe('shopProfile')
    expect(nextOnboardingStep({ ...base, shopProfileRequired: false })).toBeNull()
    expect(nextOnboardingStep(base)).toBeNull() // chagok-backend#232 전 서버(필드 없음) — 지금 동작 그대로
  })

  it('(단계 가드) 새 정비사: 비밀번호 단계만, 약관 단계 없음 (D-61)', () => {
    mockLogin({ loginId: 'mech_new', password: '1234' })
    expect(nextOnboardingStep(meNow())).toBe('password')
    mockChangePassword({ currentPassword: '1234', newPassword: 'newpass1!' })
    expect(nextOnboardingStep(meNow())).toBeNull()
  })

  it('(단계 가드) 비활성 정비사는 01이 403 ACCOUNT_INACTIVE, 비밀번호가 틀리면 같은 LOGIN_FAILED', () => {
    const inactive = mockLogin({ loginId: 'mech_off', password: '1234' })
    expect(inactive.status).toBe(403)
    expect((inactive.body as { error: { code: string } }).error.code).toBe('ACCOUNT_INACTIVE')
    expect(mockLogin({ loginId: 'mech_off', password: 'x' }).status).toBe(401)
  })
})

describe('nextOnboardingStep (09 S-01 순서, 단계는 03이 정함)', () => {
  it('비밀번호 → 약관 → 없음. true일 때만 단계(P1 필드가 없는 서버는 단계 없음)', () => {
    expect(nextOnboardingStep({ passwordChangeRequired: true, termsAgreementRequired: true })).toBe('password')
    expect(nextOnboardingStep({ passwordChangeRequired: false, termsAgreementRequired: true })).toBe('terms')
    expect(nextOnboardingStep({ passwordChangeRequired: false, termsAgreementRequired: false })).toBeNull()
    expect(nextOnboardingStep({} as Me)).toBeNull()
    expect(nextOnboardingStep(null)).toBeNull()
  })
})

describe('onboardingFlow (09 S-01)', () => {
  const v = (currentPassword: string, newPassword: string, confirmPassword: string) => ({ currentPassword, newPassword, confirmPassword })

  it('칸 오류: 새 비밀번호 조합, 확인 불일치. 빈 칸과 현재 비밀번호는 문구 없음', () => {
    expect(passwordFieldError('newPassword', v('a', 'short', ''))).toBe(NEW_PASSWORD_ERROR)
    expect(passwordFieldError('newPassword', v('a', 'newpass1!', ''))).toBeUndefined()
    expect(passwordFieldError('newPassword', v('a', '', ''))).toBeUndefined()
    expect(passwordFieldError('confirmPassword', v('a', 'newpass1!', 'newpass1?'))).toBe(PASSWORD_CONFIRM_ERROR)
    expect(passwordFieldError('confirmPassword', v('a', 'newpass1!', 'newpass1!'))).toBeUndefined()
    expect(passwordFieldError('currentPassword', v('', 'x', 'y'))).toBeUndefined()
  })

  it('버튼 비활성 4조건: 빈 칸 / 조합 / 불일치 / 요청 중', () => {
    expect(passwordSubmitDisabled(v('', 'newpass1!', 'newpass1!'), false)).toBe(true)
    expect(passwordSubmitDisabled(v('temp', 'newpass1', 'newpass1'), false)).toBe(true)
    expect(passwordSubmitDisabled(v('temp', 'newpass1!', 'newpass1?'), false)).toBe(true)
    expect(passwordSubmitDisabled(v('temp', 'newpass1!', 'newpass1!'), true)).toBe(true)
    expect(passwordSubmitDisabled(v('temp', 'newpass1!', 'newpass1!'), false)).toBe(false)
  })

  it('500·네트워크는 칸 오류가 아니라 공통 안내', () => {
    const e500 = new ApiError(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    expect(passwordSubmitFailure(e500)).toEqual({ fieldErrors: {}, notice: e500 })
  })

  it('52 버전 불일치는 400 INVALID_INPUT만', () => {
    expect(isTermsVersionMismatch(new ApiError(400, 'INVALID_INPUT', 'x'))).toBe(true)
    expect(isTermsVersionMismatch(new ApiError(403, 'FORBIDDEN', 'x'))).toBe(false)
    expect(isTermsVersionMismatch(new Error('x'))).toBe(false)
  })
})
