// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import ContactResultDialog from './ContactResultDialog.jsx'

// FE2-10: 저장 중에는 선택지를 잠근다. 실패하면 다시 풀리고 보낸 값이 그대로 선택돼 있다(POL-121·125).

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const settle = async () => { for (let i = 0; i < 4; i += 1) await act(() => new Promise((r) => setTimeout(r, 0))) }
const radios = () => Array.from(document.querySelectorAll('input[type="radio"]'))
const saveButton = () => Array.from(document.querySelectorAll('button')).find((b) => /저장/.test(b.textContent))

describe('연락 결과 저장 중 선택지 잠금 (FE2-10)', () => {
  it('요청 중에는 선택지를 바꿀 수 없고, 실패하면 풀리며 보낸 값이 남는다', async () => {
    let fail
    vi.stubGlobal('fetch', vi.fn(() => new Promise((_, reject) => { fail = reject })))
    render(<ContactResultDialog customerId={3} customerName="김민수" onClose={() => {}} onSaved={() => {}} />)
    await settle()
    click(radios().find((r) => r.value === 'RESERVED'))
    click(saveButton())
    await settle()
    expect(document.querySelector('fieldset.contact-result').disabled).toBe(true)
    // 잠긴 동안 다른 값을 눌러도 바뀌지 않는다
    click(radios().find((r) => r.value !== 'RESERVED'))
    expect(radios().find((r) => r.checked)?.value).toBe('RESERVED')

    fail(new TypeError('Failed to fetch'))
    await settle()
    expect(document.querySelector('fieldset.contact-result').disabled).toBe(false)
    expect(radios().find((r) => r.checked)?.value).toBe('RESERVED')
    expect(fetch).toHaveBeenCalledTimes(1) // 자동 재전송 없음
  })
})
