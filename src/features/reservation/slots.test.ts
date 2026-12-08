import { describe, expect, it } from 'vitest'
import { reservationOff } from './businessHours'
import { createRequest, emptyForm, fieldOf, formFromReservation, updateRequest, validateForm } from './reservationForm'
import type { EditTarget } from './reservationForm'
import {
  SLOT_COUNT_MAX, SLOT_COUNTS, crossesMidnight, durationLabel, endTimeOf, isValidSlotCount, overlaps, slotCountOf, slotStarts, timeRangeText,
} from './slots'
import type { ReservationListItem } from './types'
import { placeWeek } from './weekCalendar'

// 예약 소요 칸 (D-21 개정 — chagok-docs#315 issuecomment-7467969729, 08 chagok-docs#359): 칸 계산·폼·주 배치·운영시간

describe('slots — 칸 계산', () => {
  it('상한은 4칸이고 선택지는 1~4', () => {
    expect(SLOT_COUNT_MAX).toBe(4)
    expect(SLOT_COUNTS).toEqual([1, 2, 3, 4])
  })

  it.each([[1, '30분'], [2, '1시간'], [3, '1시간 30분'], [4, '2시간']])('%i칸 → %s', (n, label) => {
    expect(durationLabel(n)).toBe(label)
  })

  it('끝 시각·범위 표시 — 1칸은 시작 시각만', () => {
    expect(endTimeOf('10:00', 3)).toBe('11:30')
    expect(endTimeOf('23:00', 2)).toBe('24:00')
    expect(timeRangeText('2030-03-14T10:00:00', 1)).toBe('10:00')
    expect(timeRangeText('2030-03-14T10:00:00', 3)).toBe('10:00~11:30')
  })

  it('24:00까지는 되고 넘으면 안 된다', () => {
    expect(crossesMidnight('23:00', 2)).toBe(false)
    expect(crossesMidnight('23:30', 2)).toBe(true)
    expect(slotStarts('23:00', 4)).toEqual(['23:00', '23:30'])
  })

  it('받은 값이 없거나 이상하면 1칸, 허용 범위는 정수 1~4', () => {
    expect(slotCountOf({})).toBe(1)
    expect(slotCountOf(null)).toBe(1)
    expect(slotCountOf({ slotCount: 0 })).toBe(1)
    expect(slotCountOf({ slotCount: 3 })).toBe(3)
    expect([0, 1, 4, 5, 1.5, '2'].map(isValidSlotCount)).toEqual([false, true, true, false, false, false])
  })

  it('겹침 — 끝과 시작이 맞닿으면 겹치지 않고, 날짜가 다르면 겹치지 않는다', () => {
    expect(overlaps('2030-03-14T10:00:00', 3, '2030-03-14T11:00:00', 1)).toBe(true)
    expect(overlaps('2030-03-14T10:00:00', 3, '2030-03-14T11:30:00', 1)).toBe(false)
    expect(overlaps('2030-03-14T11:00:00', 1, '2030-03-14T10:00:00', 3)).toBe(true)
    expect(overlaps('2030-03-14T10:00:00', 1, '2030-03-14T10:00:00', 1)).toBe(true) // 1칸끼리는 지금 규칙(같은 시작 시각)과 같다
    expect(overlaps('2030-03-14T10:00:00', 1, '2030-03-14T10:30:00', 1)).toBe(false)
    expect(overlaps('2030-03-14T23:00:00', 2, '2030-03-15T00:00:00', 1)).toBe(false)
  })
})

describe('reservationForm — 소요 칸', () => {
  const TODAY = '2030-03-10'
  const vehicle = { vehicleId: 1, plateNumber: '12가0001' }
  const base = { ...emptyForm('2030-03-14', vehicle), time: '10:00', assigneeId: 2 }

  it('기본은 1칸이고 1칸이면 16에 보내지 않는다', () => {
    expect(emptyForm(TODAY).slotCount).toBe(1)
    expect(createRequest(base)).not.toHaveProperty('slotCount')
    expect(createRequest({ ...base, slotCount: 3 }).slotCount).toBe(3)
  })

  it('상한을 넘거나 24:00을 넘기면 slotCount 칸 오류', () => {
    expect(validateForm({ ...base, slotCount: 5 }, TODAY, '09:00', 'create').slotCount).toBe('소요 시간은 30분 단위로 4칸까지 고를 수 있습니다.')
    expect(validateForm({ ...base, time: '23:30', slotCount: 2 }, TODAY, '09:00', 'create').slotCount).toBe('예약은 그날 24:00까지 끝나야 합니다.')
    expect(validateForm({ ...base, time: '23:00', slotCount: 2 }, TODAY, '09:00', 'create')).toEqual({})
  })

  it('변경: 소요 칸만 바꾸면 version + slotCount만, 그대로면 보내지 않는다', () => {
    const target: EditTarget = {
      reservationId: 4, version: 2, reservedAt: '2030-03-14T10:00:00', purpose: { items: [], other: false, memo: null }, vehicle, slotCount: 2,
    }
    const values = formFromReservation(target)
    expect(values.slotCount).toBe(2)
    expect(updateRequest(target, values)).toBeNull()
    expect(updateRequest(target, { ...values, slotCount: 1 })).toEqual({ version: 2, slotCount: 1 })
    expect(formFromReservation({ ...target, slotCount: undefined }).slotCount).toBe(1) // 이전 서버(칸 없음)는 1칸
  })

  it('서버 400 slotCount는 소요 시간 칸에 붙인다', () => {
    expect(fieldOf('slotCount')).toBe('slotCount')
  })
})

describe('placeWeek — 이어지는 칸', () => {
  const days = ['2030-03-11', '2030-03-12', '2030-03-13', '2030-03-14', '2030-03-15', '2030-03-16', '2030-03-17']
  const item = (id: number, reservedAt: string, slotCount?: number): ReservationListItem => ({
    reservationId: id, reservedAt, status: 'RESERVED', needsAction: false, version: 0, vehicleId: id, plateNumber: `12가000${id}`,
    customerId: id, customerName: `고객${id}`, phone: '010-****-0000', purposeSummary: null, slotCount: slotCount ?? 1, assignee: { staffId: 1, name: '박사장', colorIndex: 0 },
  })

  it('카드는 시작 칸에만, 다음 칸들에는 이어짐으로 둔다', () => {
    const p = placeWeek([item(1, '2030-03-14T10:00:00', 3), item(2, '2030-03-14T10:00:00')], days)
    expect(p.slots['10:00']['2030-03-14'].map((r) => r.reservationId)).toEqual([1, 2])
    expect(p.continued['10:30']['2030-03-14'].map((r) => r.reservationId)).toEqual([1])
    expect(p.continued['11:00']['2030-03-14'].map((r) => r.reservationId)).toEqual([1])
    expect(p.continued['11:30']).toBeUndefined()
  })

  it('표 밖(20:00 이후)으로 이어지는 칸은 넣지 않고, 08:00 전 시작이면 08:00부터 이어짐', () => {
    const p = placeWeek([item(1, '2030-03-14T19:00:00', 3), item(2, '2030-03-15T07:30:00', 2)], days)
    expect(Object.keys(p.continued).sort()).toEqual(['08:00', '19:30'])
    expect(p.before['2030-03-15'].map((r) => r.reservationId)).toEqual([2])
  })
})

describe('reservationOff — 소요 칸마다 운영시간을 본다', () => {
  const hours = {
    configured: true,
    closures: [],
    weekdays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'].map((weekday) => ({
      weekday, closed: false, openTime: '09:00', closeTime: '18:00', breakStart: '12:00', breakEnd: '13:00',
    })),
  }

  it('끝 칸이 영업 끝·휴게에 걸리면 그 이유, 맞닿으면 괜찮다', () => {
    expect(reservationOff('2030-03-14T17:00:00', hours, 2)).toBeNull() // 17:00~18:00
    expect(reservationOff('2030-03-14T17:00:00', hours, 3)).toBe('OUTSIDE_HOURS')
    expect(reservationOff('2030-03-14T11:00:00', hours, 2)).toBeNull() // 11:00~12:00
    expect(reservationOff('2030-03-14T11:00:00', hours, 3)).toBe('BREAK')
    expect(reservationOff('2030-03-14T11:00:00', hours)).toBeNull() // 칸 수를 안 주면 1칸(기존 동작)
  })
})
