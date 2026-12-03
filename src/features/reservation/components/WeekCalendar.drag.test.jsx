// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import WeekCalendar from './WeekCalendar.jsx'

// 주 보기 드래그 이동 (P2-B2b, #198): 「예약」 카드만 끌고, 놓을 수 있는 칸에 놓으면 onMoveReservation(예약, 새 일시)만 부른다

afterEach(() => cleanup())

const NOW = '2026-12-03T10:10:00' // 목요일
const makeItem = (id, reservedAt, status = 'RESERVED') => ({
  reservationId: id,
  reservedAt,
  status,
  needsAction: false,
  version: 3,
  vehicleId: id,
  plateNumber: `12가${id}000`,
  customerName: `고객${id}`,
  customerId: id,
  phone: '010-0000-0000',
  purposeSummary: null,
})
const ITEMS = [makeItem(1, '2026-12-04T10:00:00'), makeItem(2, '2026-12-04T11:00:00', 'IN_PROGRESS')]

/** jsdom에는 DragEvent·DataTransfer가 없어 같은 이름의 이벤트에 dataTransfer를 붙여 보낸다 */
function fire(type, element) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', { value: { setData: vi.fn(), effectAllowed: '', dropEffect: '' } })
  act(() => {
    element.dispatchEvent(event)
  })
  return event
}

const card = (id) => document.querySelector(`[data-reservation-id="${id}"]`)
/** 끄는 요소는 카드를 감싼 li (button에 draggable을 두면 브라우저에 따라 끌리지 않음) */
const item = (id) => card(id).closest('li')
/** 시간 줄(왼쪽 th) × 날짜 열(머리 th의 data-date) */
function cellAt(date, slot) {
  const heads = Array.from(document.querySelectorAll('thead th'))
  const index = heads.findIndex((th) => th.dataset.date === date)
  const row = Array.from(document.querySelectorAll('tbody tr')).find((tr) => tr.querySelector('th').textContent === slot)
  return row.children[index]
}

function show(props = {}) {
  render(
    <WeekCalendar
      date="2026-12-03"
      today="2026-12-03"
      now={NOW}
      state={{ kind: 'ok', items: ITEMS }}
      onSelectDate={() => {}}
      onSelectReservation={() => {}}
      onReload={() => {}}
      {...props}
    />,
  )
}

describe('WeekCalendar 드래그 이동', () => {
  it('onMoveReservation이 없으면 끌 수 없다(기존과 같음)', () => {
    show()
    expect(item(1).getAttribute('draggable')).toBeNull()
  })

  it('「예약」 카드만 끌 수 있다', () => {
    show({ onMoveReservation: vi.fn() })
    expect(item(1).getAttribute('draggable')).toBe('true')
    expect(item(2).getAttribute('draggable')).toBeNull()
  })

  it('놓을 수 있는 칸에 놓으면 새 일시로 onMoveReservation', () => {
    const onMove = vi.fn()
    show({ onMoveReservation: onMove })
    fire('dragstart', item(1))
    const target = cellAt('2026-12-05', '14:30')
    expect(target.classList.contains('is-drop-ok')).toBe(true)
    expect(fire('dragover', target).defaultPrevented).toBe(true)
    expect(target.classList.contains('is-drop-over')).toBe(true)
    fire('drop', target)
    expect(onMove).toHaveBeenCalledTimes(1)
    expect(onMove.mock.calls[0][0].reservationId).toBe(1)
    expect(onMove.mock.calls[0][1]).toBe('2026-12-05T14:30:00')
    // 놓은 뒤 표시는 지운다
    expect(document.querySelector('.wcal').classList.contains('is-dragging')).toBe(false)
  })

  it('지난 날짜·오늘의 지난 칸·같은 칸은 막고 놓아도 부르지 않는다', () => {
    const onMove = vi.fn()
    show({ onMoveReservation: onMove })
    fire('dragstart', item(1))
    for (const [date, slot] of [['2026-12-01', '15:00'], ['2026-12-03', '10:00'], ['2026-12-04', '10:00']]) {
      const blocked = cellAt(date, slot)
      expect(blocked.classList.contains('is-drop-blocked')).toBe(true)
      expect(fire('dragover', blocked).defaultPrevented).toBe(false)
      fire('drop', blocked)
    }
    expect(onMove).not.toHaveBeenCalled()
    expect(cellAt('2026-12-03', '10:30').classList.contains('is-drop-ok')).toBe(true)
  })

  it('08:00 전·20:00 이후 열에는 놓을 수 없다', () => {
    const onMove = vi.fn()
    render(
      <WeekCalendar
        date="2026-12-03"
        today="2026-12-03"
        now={NOW}
        state={{ kind: 'ok', items: [...ITEMS, makeItem(3, '2026-12-05T07:30:00'), makeItem(4, '2026-12-05T20:30:00')] }}
        onSelectDate={() => {}}
        onSelectReservation={() => {}}
        onReload={() => {}}
        onMoveReservation={onMove}
      />,
    )
    fire('dragstart', item(1))
    for (const edge of [cellAt('2026-12-06', '08:00 전'), cellAt('2026-12-06', '20:00 이후')]) {
      expect(edge.classList.contains('is-drop-blocked')).toBe(true)
      fire('drop', edge)
    }
    expect(onMove).not.toHaveBeenCalled()
  })

  it('끌기를 끝내면(dragend) 놓기 표시를 지운다', () => {
    show({ onMoveReservation: vi.fn() })
    fire('dragstart', item(1))
    expect(card(1).classList.contains('is-dragging')).toBe(true)
    fire('dragend', item(1))
    expect(card(1).classList.contains('is-dragging')).toBe(false)
    expect(document.querySelector('.is-drop-ok')).toBeNull()
  })
})
