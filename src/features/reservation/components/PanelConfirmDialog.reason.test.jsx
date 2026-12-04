// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import PanelConfirmDialog from './PanelConfirmDialog.jsx'

// P2-E2 3단계(계약 chagok-docs#335 issuecomment-7401267187): 취소 확인 대화상자의 취소 사유(선택), Mock 20 사유 검사.

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const settle = async () => { for (let i = 0; i < 4; i += 1) await act(() => new Promise((r) => setTimeout(r, 0))) }
const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const TARGET = { plateNumber: '12가0001', customerName: '김민수', reservedAt: '2026-12-05T10:00:00' }

describe('취소 확인 대화상자 — 취소 사유(선택)', () => {
  it('취소면 「취소 사유(선택)」를 보이고, 고른 값을 onConfirm에 넘긴다 / 고르지 않으면 null', async () => {
    const onConfirm = vi.fn(() => Promise.resolve())
    render(<PanelConfirmDialog action="cancel" target={TARGET} onConfirm={onConfirm} onClose={() => {}} />)
    await settle()
    const select = document.querySelector('.rsv-confirm__reason select')
    expect(document.querySelector('.rsv-confirm__reason label').textContent).toBe('취소 사유(선택)')
    act(() => { select.value = 'DONE_ELSEWHERE'; select.dispatchEvent(new Event('change', { bubbles: true })) })
    click(button('예약 취소'))
    await settle()
    expect(onConfirm).toHaveBeenCalledWith('DONE_ELSEWHERE')
    cleanup()
    const plain = vi.fn(() => Promise.resolve())
    render(<PanelConfirmDialog action="cancel" target={TARGET} onConfirm={plain} onClose={() => {}} />)
    await settle()
    click(button('예약 취소'))
    await settle()
    expect(plain).toHaveBeenCalledWith(null)
  })

  it('노쇼에는 사유 칸이 없다', async () => {
    render(<PanelConfirmDialog action="noShow" target={TARGET} onConfirm={() => Promise.resolve()} onClose={() => {}} />)
    await settle()
    expect(document.querySelector('.rsv-confirm__reason')).toBeNull()
  })

})
