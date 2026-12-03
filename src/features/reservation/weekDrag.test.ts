import { describe, expect, it } from 'vitest'
import { canDragReservation, canDropAt, slotDateTime } from './weekDrag'

// 주 보기 드래그 이동 판정 (P2-B2b, #198)

const now = '2026-12-03T10:10:00'
const item = { reservedAt: '2026-12-04T10:00:00' }

describe('canDragReservation', () => {
  it('상태 「예약」만 끌 수 있다', () => {
    expect(canDragReservation({ status: 'RESERVED' })).toBe(true)
    for (const status of ['IN_PROGRESS', 'COMPLETED', 'CANCELED', 'NO_SHOW'] as const) {
      expect(canDragReservation({ status })).toBe(false)
    }
  })
})

describe('slotDateTime', () => {
  it('칸의 날짜·시각을 오프셋 없는 일시로', () => {
    expect(slotDateTime('2026-12-05', '14:30')).toBe('2026-12-05T14:30:00')
  })
})

describe('canDropAt', () => {
  it('내일 이후 칸은 놓을 수 있다', () => {
    expect(canDropAt(item, '2026-12-05', '08:00', now)).toBe(true)
    expect(canDropAt(item, '2026-12-04', '19:30', now)).toBe(true)
  })

  it('어제 이전 날짜는 놓을 수 없다', () => {
    expect(canDropAt(item, '2026-12-02', '15:00', now)).toBe(false)
  })

  it('오늘은 지금보다 늦게 시작하는 칸만 (10:10이면 10:00 불가, 10:30 가능)', () => {
    expect(canDropAt(item, '2026-12-03', '10:00', now)).toBe(false)
    expect(canDropAt(item, '2026-12-03', '09:30', now)).toBe(false)
    expect(canDropAt(item, '2026-12-03', '10:30', now)).toBe(true)
  })

  it('지금이 정확히 칸 시작이면 그 칸은 지난 칸', () => {
    expect(canDropAt(item, '2026-12-03', '10:30', '2026-12-03T10:30:00')).toBe(false)
  })

  it('원래 자리와 같은 칸은 놓지 않는다(바뀌는 것 없음, 08 19 R14)', () => {
    expect(canDropAt(item, '2026-12-04', '10:00', now)).toBe(false)
  })
})
