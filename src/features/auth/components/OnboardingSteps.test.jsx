// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import PasswordChangeStep from './PasswordChangeStep.jsx'
import TermsAgreementStep from './TermsAgreementStep.jsx'

// S-01 P1 단계 컴포넌트 (09 S-01, 08 24·52, chagok-frontend#128). 비밀번호 값은 시험용 가상 값이다.

let fetchMock
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => json(200, { success: true, data, error: null })
const fail = (status, code, fieldErrors = []) => json(status, { success: false, data: null, error: { code, message: '오류 문구', fieldErrors, details: null } })

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => 'token', setItem: vi.fn(), removeItem: () => {} })
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: () => {} })
  fetchMock = vi.fn(() => Promise.resolve(ok(null)))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const input = (id) => document.getElementById(`pw-step-${id}`)
const submitButton = () => document.querySelector('button[type="submit"]')
function type(el, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const blur = (el) => act(() => { el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
const describedText = (el) => document.getElementById(el.getAttribute('aria-describedby'))?.textContent ?? ''
const fill = (cur, next, confirm) => {
  type(input('currentPassword'), cur)
  type(input('newPassword'), next)
  type(input('confirmPassword'), confirm)
}

describe('PasswordChangeStep (F-AUTH-03)', () => {
  it('칸 3개, 새 비밀번호 아래 중립 도움말, 처음엔 버튼 비활성', () => {
    render(<PasswordChangeStep />)
    expect(input('currentPassword').type).toBe('password')
    expect(describedText(input('newPassword'))).toBe('영문·숫자·특수문자를 포함해 8~20자')
    expect(input('newPassword').getAttribute('aria-invalid')).toBe('false')
    expect(submitButton().disabled).toBe(true)
  })

  it('blur 때 오류(aria-invalid·aria-describedby), 오류가 보인 뒤에는 입력 중 맞는 순간 지운다', () => {
    render(<PasswordChangeStep />)
    type(input('newPassword'), 'short')
    expect(input('newPassword').getAttribute('aria-invalid')).toBe('false') // 입력 중에는 아직 안 보임
    blur(input('newPassword'))
    expect(input('newPassword').getAttribute('aria-invalid')).toBe('true')
    expect(describedText(input('newPassword'))).toContain('영문·숫자·특수문자를 모두 포함하여 8~20자로 입력해 주세요.')
    type(input('newPassword'), 'short12!')
    expect(input('newPassword').getAttribute('aria-invalid')).toBe('false')

    type(input('confirmPassword'), 'short12?')
    blur(input('confirmPassword'))
    expect(describedText(input('confirmPassword'))).toContain('새 비밀번호가 일치하지 않습니다.')
    type(input('confirmPassword'), 'short12!')
    expect(input('confirmPassword').getAttribute('aria-invalid')).toBe('false')
  })

  it('표시/숨김 토글: aria-label·aria-pressed, 값 유지', () => {
    render(<PasswordChangeStep />)
    type(input('newPassword'), 'abc12!xy')
    const toggle = input('newPassword').parentElement.querySelector('button')
    expect(toggle.getAttribute('aria-label')).toBe('비밀번호 보기')
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    click(toggle)
    expect(input('newPassword').type).toBe('text')
    expect(input('newPassword').value).toBe('abc12!xy')
    expect(toggle.getAttribute('aria-label')).toBe('비밀번호 숨기기')
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
  })

  it('성공: 확인 칸은 보내지 않고, 「비밀번호를 바꿨습니다.」 + onChanged (다음 단계 판단은 화면 몫)', async () => {
    const onChanged = vi.fn()
    render(<PasswordChangeStep onChanged={onChanged} />)
    fill('temp!234', 'newpass1!', 'newpass1!')
    expect(submitButton().disabled).toBe(false)
    click(submitButton())
    click(submitButton()) // 두 번 눌러도 요청 하나
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ currentPassword: 'temp!234', newPassword: 'newpass1!' })
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).toContain('비밀번호를 바꿨습니다.')
  })

  it('현재 비밀번호 틀림(400) → 그 칸 오류, 값 유지, 다음 단계로 가지 않음', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(fail(400, 'INVALID_INPUT', [{ field: 'currentPassword', reason: '현재 비밀번호가 맞지 않습니다.' }])))
    const onChanged = vi.fn()
    render(<PasswordChangeStep onChanged={onChanged} />)
    fill('wrong-pw', 'newpass1!', 'newpass1!')
    click(submitButton())
    await settle()
    expect(input('currentPassword').getAttribute('aria-invalid')).toBe('true')
    expect(describedText(input('currentPassword'))).toContain('현재 비밀번호가 맞지 않습니다.')
    expect(input('currentPassword').value).toBe('wrong-pw')
    expect(input('newPassword').value).toBe('newpass1!')
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('서버 칸 오류는 칸을 지나가기만 해서는 지워지지 않고, 그 칸 값을 바꿀 때 지워진다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(fail(400, 'INVALID_INPUT', [{ field: 'currentPassword', reason: '현재 비밀번호가 맞지 않습니다.' }])))
    render(<PasswordChangeStep />)
    fill('wrong-pw', 'newpass1!', 'newpass1!')
    click(submitButton())
    await settle()
    blur(input('currentPassword'))
    expect(describedText(input('currentPassword'))).toContain('현재 비밀번호가 맞지 않습니다.')
    type(input('currentPassword'), 'wrong-pw2')
    expect(input('currentPassword').getAttribute('aria-invalid')).toBe('false')
  })

  it('성공 뒤에는 버튼을 다시 켜지 않는다(03 재호출 사이 재요청 방지)', async () => {
    render(<PasswordChangeStep />)
    fill('temp!234', 'newpass1!', 'newpass1!')
    click(submitButton())
    await settle()
    expect(submitButton().disabled).toBe(true)
    click(submitButton())
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('토글해도 커서 위치를 유지한다', () => {
    render(<PasswordChangeStep />)
    const el = input('newPassword')
    type(el, 'abc12!xy')
    act(() => { el.focus(); el.setSelectionRange(3, 3) })
    click(el.parentElement.querySelector('button'))
    expect(input('newPassword').selectionStart).toBe(3)
    expect(input('newPassword').selectionEnd).toBe(3)
  })

  it('500 → 공통 안내 + 수동 다시 시도(자동 재전송 없음)', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(fail(500, 'INTERNAL_ERROR')))
    render(<PasswordChangeStep />)
    fill('temp!234', 'newpass1!', 'newpass1!')
    click(submitButton())
    await settle()
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[role="alert"]')).not.toBeNull()
    fetchMock.mockImplementation(() => Promise.resolve(ok(null)))
    click(Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === '다시 시도'))
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('비밀번호를 브라우저 저장소에 쓰지 않는다', async () => {
    render(<PasswordChangeStep />)
    fill('temp!234', 'newpass1!', 'newpass1!')
    click(submitButton())
    await settle()
    expect(localStorage.setItem).not.toHaveBeenCalled()
    expect(sessionStorage.setItem).not.toHaveBeenCalled()
  })
})

describe('TermsAgreementStep (F-AUTH-04)', () => {
  const checkbox = () => document.querySelector('input[type="checkbox"]')

  it('버전 표시, 체크박스 기본 미선택·라벨로 체크, 체크 전 버튼 비활성, 처리방침은 체크박스와 따로', () => {
    render(<TermsAgreementStep termsVersion="2026-11-23" privacyHref="/privacy" privacyNotice="고지 문구" />)
    expect(document.body.textContent).toContain('버전 2026-11-23')
    expect(checkbox().checked).toBe(false)
    expect(submitButton().disabled).toBe(true)
    click(document.querySelector(`label[for="${checkbox().id}"]`))
    expect(checkbox().checked).toBe(true)
    expect(submitButton().disabled).toBe(false)
    const link = Array.from(document.querySelectorAll('a')).find((a) => a.textContent === '개인정보 처리방침')
    expect(link.getAttribute('href')).toBe('/privacy')
    expect(link.closest('label')).toBeNull() // 동의 대상이 아님
  })

  it('52 성공 → onAgreed, 요청은 { termsVersion }만', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(ok({ shopId: 1, termsVersion: '2026-11-23', acceptedAt: '2026-11-24T09:10:00' })))
    const onAgreed = vi.fn()
    render(<TermsAgreementStep termsVersion="2026-11-23" onAgreed={onAgreed} />)
    click(checkbox())
    click(submitButton())
    click(submitButton())
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ termsVersion: '2026-11-23' })
    expect(onAgreed).toHaveBeenCalledTimes(1)
  })

  it('400 버전 불일치 → onVersionMismatch(03 재호출은 화면 몫), 새 버전이 오면 체크가 풀려 다시 체크해야 한다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(fail(400, 'INVALID_INPUT', [{ field: 'termsVersion', reason: 'x' }])))
    const onAgreed = vi.fn()
    const onVersionMismatch = vi.fn()
    const view = render(<TermsAgreementStep termsVersion="2026-11-23" onAgreed={onAgreed} onVersionMismatch={onVersionMismatch} />)
    click(checkbox())
    click(submitButton())
    await settle()
    expect(onVersionMismatch).toHaveBeenCalledTimes(1)
    expect(onAgreed).not.toHaveBeenCalled()
    view.rerender(<TermsAgreementStep termsVersion="2026-12-01" onAgreed={onAgreed} onVersionMismatch={onVersionMismatch} />)
    expect(document.body.textContent).toContain('버전 2026-12-01')
    expect(checkbox().checked).toBe(false)
    expect(submitButton().disabled).toBe(true)
  })

  it('버전이 없으면(03 전) 체크·요청할 수 없다', () => {
    render(<TermsAgreementStep termsVersion={null} />)
    expect(checkbox().disabled).toBe(true)
    click(checkbox())
    expect(checkbox().checked).toBe(false)
    expect(submitButton().disabled).toBe(true)
  })

  it('전문·확정 전 표시는 화면이 넘긴 것만 보인다(컴포넌트가 문구를 정하지 않음)', () => {
    render(<TermsAgreementStep termsVersion="2026-11-23" />)
    expect(document.querySelector('.onboarding-step__terms-body')).toBeNull()
    expect(document.querySelector('.onboarding-step__draft')).toBeNull()
    cleanup()
    render(<TermsAgreementStep termsVersion="2026-11-23" draftNotice="표시 문구" terms={<p>전문</p>} />)
    expect(document.querySelector('.onboarding-step__draft').textContent).toBe('표시 문구')
    expect(document.querySelector('.onboarding-step__terms-body').textContent).toBe('전문')
  })
})
