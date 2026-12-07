// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import CorrectDialog from './CorrectDialog.jsx'
import PanelConfirmDialog from './PanelConfirmDialog.jsx'
import StartVisitDialog from './StartVisitDialog.jsx'

// 확인창의 예약 일시 (D-21 개정 후속, chagok-frontend#279): 소요 칸 2칸 이상이면 패널 머리와 같이 「10:00~11:30 (1시간 30분)」 범위로,
// 1칸(또는 slotCount 없음)이면 지금처럼 시작 시각만

afterEach(() => cleanup())

const AT = '2030-03-13T10:00:00'
const target = (slotCount) => ({ plateNumber: '55차0010', customerName: '오세훈', reservedAt: AT, ...(slotCount ? { slotCount } : {}) })
const text = () => document.body.textContent

describe('확인창 일시 범위', () => {
  it('취소·노쇼 확인창: 3칸이면 범위, 칸 수 없으면 시작 시각만', () => {
    render(<PanelConfirmDialog action="cancel" target={target(3)} onConfirm={() => {}} onClose={() => {}} />)
    expect(text()).toContain('10:00~11:30')
    cleanup()
    render(<PanelConfirmDialog action="noShow" target={target()} onConfirm={() => {}} onClose={() => {}} />)
    expect(text()).toContain('10:00')
    expect(text()).not.toContain('10:00~')
  })

  it('방문 접수 확인창: 2칸이면 범위', () => {
    render(<StartVisitDialog target={target(2)} missing={{ modelYear: false, mileage: false }} onSubmit={() => Promise.resolve({ kind: 'changed' })} onClose={() => {}} />)
    expect(text()).toContain('10:00~11:00')
  })

  it('정정 창: 예약의 칸 수로 범위', () => {
    render(
      <CorrectDialog
        reservation={{ status: 'NO_SHOW', purpose: { memo: null }, reservedAt: AT, slotCount: 4 }}
        target={target()}
        role="OWNER"
        onSubmit={() => Promise.resolve({ kind: 'changed' })}
        onClose={() => {}}
      />,
    )
    expect(text()).toContain('10:00~12:00')
  })
})
