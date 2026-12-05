// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import ContactResultDialog from './ContactResultDialog.jsx'

// P2-E2 3단계: 연락 결과 저장 뒤 29 응답 contactId를 넘긴다(「예약함」 → M-02 16 contactLogId).

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const settle = async () => { for (let i = 0; i < 4; i += 1) await act(() => new Promise((r) => setTimeout(r, 0))) }

describe('연락 결과 저장 — contactId를 넘긴다', () => {
  it('29 응답의 contactId를 onSaved(result, contactId)로 넘긴다(「예약함」이면 M-02가 16 contactLogId로 보냄)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ success: true, data: { contactId: 77 }, error: null }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }))))
    const onSaved = vi.fn()
    render(<ContactResultDialog customerId={3} customerName="김민수" onClose={() => {}} onSaved={onSaved} />)
    await settle()
    const radio = Array.from(document.querySelectorAll('input[type="radio"]')).find((r) => r.value === 'RESERVED')
    click(radio)
    const save = Array.from(document.querySelectorAll('button')).find((b) => /저장|기록/.test(b.textContent))
    click(save)
    await settle()
    expect(onSaved).toHaveBeenCalledWith('RESERVED', 77)
  })
})
