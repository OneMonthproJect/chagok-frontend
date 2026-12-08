// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import WeekCalendar from './WeekCalendar.jsx'

// 주 보기 소요 칸 덩어리 (D-21 개정, chagok-frontend#220 후속): 2칸 이상 예약은 시작 칸 카드부터 끝 칸까지
// head·mid·end 띠로 이어 그리고, 그 사이에 시작하는 다른 예약은 옆 레인에 둔다

afterEach(() => cleanup())

const makeItem = (id, reservedAt, slotCount = 1) => ({
  reservationId: id,
  reservedAt,
  slotCount,
  status: 'RESERVED',
  needsAction: false,
  version: 0,
  vehicleId: id,
  plateNumber: `12가${id}000`,
  customerName: `고객${id}`,
  customerId: id,
  phone: '010-0000-0000',
  purposeSummary: null,
})

function show(items, onSelectReservation = () => {}) {
  render(
    <WeekCalendar
      date="2027-01-02"
      today="2026-12-07"
      now="2026-12-07T10:00:00"
      state={{ kind: 'ok', items }}
      onSelectDate={() => {}}
      onSelectReservation={onSelectReservation}
      onReload={() => {}}
    />,
  )
}

/** 시간 줄(왼쪽 th) × 날짜 열(머리 th의 data-date) */
function cellAt(date, slot) {
  const heads = Array.from(document.querySelectorAll('thead th'))
  const index = heads.findIndex((th) => th.dataset.date === date)
  const row = Array.from(document.querySelectorAll('tbody tr')).find((tr) => tr.querySelector('th').textContent === slot)
  return row.children[index]
}
const stripKinds = (date, slot) => Array.from(cellAt(date, slot).querySelectorAll('.wcal__strip')).map((el) => el.className.match(/wcal__strip--(\w+)/)[1])

describe('WeekCalendar 소요 칸 덩어리', () => {
  it('11:30 4칸: 시작 칸은 카드 + head, 12:00·12:30은 mid, 13:00은 end, 13:30은 없음', () => {
    show([makeItem(1, '2027-01-02T11:30:00', 4)])
    const card = cellAt('2027-01-02', '11:30').querySelector('.wcal-card')
    expect(card.textContent).toContain('11:30~13:30')
    expect(card.classList.contains('is-joined')).toBe(true)
    expect(stripKinds('2027-01-02', '11:30')).toEqual(['head'])
    expect(stripKinds('2027-01-02', '12:00')).toEqual(['mid'])
    expect(stripKinds('2027-01-02', '12:30')).toEqual(['mid'])
    expect(stripKinds('2027-01-02', '13:00')).toEqual(['end'])
    expect(stripKinds('2027-01-02', '13:30')).toEqual([])
    // 띠는 화면 읽기에서 숨기고(카드의 「11:30~13:30」으로 안다) 칸 전체 폭
    expect(cellAt('2027-01-02', '12:00').querySelector('.wcal__strips').getAttribute('aria-hidden')).toBe('true')
    expect(cellAt('2027-01-02', '12:00').querySelector('.wcal__strip').dataset.lane).toBe('0/1')
  })

  it('1칸 예약은 띠도 이어 붙이기도 없다 (기존과 같음)', () => {
    show([makeItem(1, '2027-01-02T10:00:00')])
    expect(document.querySelectorAll('.wcal__strip')).toHaveLength(0)
    expect(document.querySelector('.wcal-card').classList.contains('is-joined')).toBe(false)
  })

  it('띠를 누르면 그 예약을 연다', () => {
    const onSelect = vi.fn()
    show([makeItem(7, '2027-01-02T11:30:00', 3)], onSelect)
    act(() => {
      cellAt('2027-01-02', '12:30').querySelector('.wcal__strip').click()
    })
    expect(onSelect).toHaveBeenCalledWith(7)
  })

  it('여러 칸 예약 중간에 시작한 예약은 옆 레인(칸을 반씩), 덩어리 띠는 왼쪽 레인', () => {
    show([makeItem(1, '2027-01-02T11:30:00', 4), makeItem(2, '2027-01-02T12:00:00')])
    const cell = cellAt('2027-01-02', '12:00')
    const cards = cell.querySelector('.wcal__cards')
    expect(cards.classList.contains('wcal__cards--lanes')).toBe(true)
    expect(cards.style.gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))')
    expect(cell.querySelector('[data-reservation-id="2"]').closest('li').style.gridColumn).toBe('2')
    expect(cell.querySelector('.wcal__strip').dataset.lane).toBe('0/2')
  })
})
