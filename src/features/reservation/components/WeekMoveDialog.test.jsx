// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api/client'
import { cleanup, click, render } from '@/shared/lib/domTest'

// 주 보기 드래그 이동 확인 (P2-B2b, #198): 19에 version·reservedAt만 보내고, 실패하면 대화상자 안에 안내(자동 재전송 없음)

const updateReservation = vi.fn()
vi.mock('../api', () => ({ updateReservation: (...args) => updateReservation(...args) }))
const { default: WeekMoveDialog } = await import('./WeekMoveDialog.jsx')

const move = {
  reservation: { reservationId: 7, version: 3, reservedAt: '2026-12-04T10:00:00', plateNumber: '12가3456', customerName: '김고객', status: 'RESERVED' },
  reservedAt: '2026-12-05T14:30:00',
}
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)

let props
beforeEach(() => {
  updateReservation.mockReset()
  props = { move, onMoved: vi.fn(), onConflict: vi.fn(), onClose: vi.fn() }
})
afterEach(() => cleanup())

describe('WeekMoveDialog', () => {
  it('이전·새 일시를 보인다', () => {
    render(<WeekMoveDialog {...props} />)
    const text = document.body.textContent
    expect(text).toContain('12가3456 · 김고객')
    expect(text).toContain('12월 4일 (금) 10:00')
    expect(text).toContain('12월 5일 (토) 14:30')
  })

  it('확인하면 version·reservedAt만 보내고 성공하면 onMoved 후 닫는다', async () => {
    const saved = { reservationId: 7, status: 'RESERVED', reservedAt: move.reservedAt, vehicleId: 1, version: 4 }
    updateReservation.mockResolvedValue(saved)
    render(<WeekMoveDialog {...props} />)
    click(button('옮기기'))
    await settle()
    expect(updateReservation).toHaveBeenCalledWith(7, { version: 3, reservedAt: '2026-12-05T14:30:00' })
    expect(props.onMoved).toHaveBeenCalledWith(saved)
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('돌아가기는 요청 없이 닫는다', async () => {
    render(<WeekMoveDialog {...props} />)
    click(button('돌아가기'))
    await settle()
    expect(updateReservation).not.toHaveBeenCalled()
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('저장 중 두 번 눌러도 요청은 한 번', async () => {
    let finish
    updateReservation.mockReturnValue(new Promise((resolve) => { finish = resolve }))
    render(<WeekMoveDialog {...props} />)
    click(button('옮기기'))
    click(button('옮기기') ?? button('옮기는 중…'))
    await settle()
    click(button('옮기기') ?? button('옮기는 중…'))
    await settle()
    expect(updateReservation).toHaveBeenCalledTimes(1)
    await act(async () => finish({ version: 4 }))
  })

  it('400 지난 날짜면 문구를 보이고 확인 버튼을 거둔다(닫지 않음, 다시 부르지 않음)', async () => {
    updateReservation.mockRejectedValue(new ApiError(400, 'RESERVATION_PAST_DATE', '오늘 이후 날짜만 예약할 수 있습니다.'))
    render(<WeekMoveDialog {...props} />)
    click(button('옮기기'))
    await settle()
    expect(document.querySelector('[role="alert"]').textContent).toContain('오늘 이후 날짜만 예약할 수 있습니다.')
    expect(button('옮기기')).toBeUndefined()
    expect(props.onClose).not.toHaveBeenCalled()
    expect(props.onConflict).not.toHaveBeenCalled()
  })

  it.each([
    ['RESERVATION_ACTIVE_EXISTS', false],
    ['MECHANIC_SLOT_CONFLICT', false],
    ['CONCURRENT_MODIFICATION', true],
    ['INVALID_STATUS_TRANSITION', true],
  ])('409 %s: 문구 + 확인 버튼 거둠, 동시 수정·상태 바뀜만 다시 부른다', async (code, reload) => {
    updateReservation.mockRejectedValue(new ApiError(409, code, '서버 문구'))
    render(<WeekMoveDialog {...props} />)
    click(button('옮기기'))
    await settle()
    expect(document.body.textContent).toContain('서버 문구')
    expect(button('옮기기')).toBeUndefined()
    expect(props.onConflict).toHaveBeenCalledTimes(reload ? 1 : 0)
    expect(props.onClose).not.toHaveBeenCalled()
  })

  it('네트워크 오류는 사람이 다시 누를 수 있다(자동 재전송 없음)', async () => {
    updateReservation.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', '서버에 연결하지 못했습니다.'))
    render(<WeekMoveDialog {...props} />)
    click(button('옮기기'))
    await settle()
    expect(updateReservation).toHaveBeenCalledTimes(1)
    expect(button('옮기기')).toBeDefined()
  })
})
