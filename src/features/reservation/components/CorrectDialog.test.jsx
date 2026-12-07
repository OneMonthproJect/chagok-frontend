// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import CorrectDialog from './CorrectDialog.jsx'

// 정정 대화상자 (#33): 요청 중에 대화상자가 사라진 뒤 늦게 온 결과가 그사이 열린 다른 대화상자를 닫지 않는다 (StartVisitDialog와 같음, #288 m12)

afterEach(() => cleanup())

const reservation = { status: 'CANCELED', purpose: { memo: null }, reservedAt: '2030-03-13T10:00:00' }
const target = { plateNumber: '55차0010', customerName: '오세훈' }
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const confirmButton = () => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === '정정')

function pickStatus() {
  const select = document.querySelector('select')
  select.value = select.options[1].value
  act(() => {
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

describe('CorrectDialog', () => {
  it('성공하면 닫는다', async () => {
    const onClose = vi.fn()
    render(<CorrectDialog reservation={reservation} target={target} role="OWNER" onSubmit={() => Promise.resolve({ kind: 'changed' })} onClose={onClose} />)
    pickStatus()
    click(confirmButton())
    await settle()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('요청 중에 대화상자가 사라지면 늦게 온 결과로 닫기를 부르지 않는다', async () => {
    const onClose = vi.fn()
    let finish
    const onSubmit = vi.fn(() => new Promise((resolve) => { finish = resolve }))
    render(<CorrectDialog reservation={reservation} target={target} role="OWNER" onSubmit={onSubmit} onClose={onClose} />)
    pickStatus()
    click(confirmButton())
    await settle()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    cleanup() // 다른 예약으로 바뀌어 이 대화상자가 언마운트됨
    await act(async () => {
      finish({ kind: 'changed' })
    })
    expect(onClose).not.toHaveBeenCalled()
  })
})
