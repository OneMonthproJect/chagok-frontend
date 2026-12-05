import { afterEach, describe, expect, it } from 'vitest'
import { setMockBusinessHours } from '@/shared/lib/mockBusinessHours'
import { addDays, todaySeoul } from '../dates'
import { mockCreateReservation } from './index'

// P2-E1(chagok-backend#252): 운영시간이 설정된 정비소면 16이 400 OUTSIDE_BUSINESS_HOURS + details.reason(서버 문구 그대로), 미설정이면 제한 없음
afterEach(() => setMockBusinessHours(null))

const week = (closed: boolean) => ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
  .map((weekday) => ({ weekday, closed, openTime: closed ? null : '09:00', closeTime: closed ? null : '18:00', breakStart: null, breakEnd: null }))

describe('Mock 16 운영시간 밖', () => {
  it('모든 요일 휴무면 400 OUTSIDE_BUSINESS_HOURS(details.reason CLOSED_DAY)', () => {
    setMockBusinessHours({ configured: true, weekdays: week(true), closures: [] })
    const res = mockCreateReservation({ vehicleId: 1, reservedAt: `${addDays(todaySeoul(), 3)}T10:00:00`, assigneeId: 1 })
    const body = res.body as { error: { code: string; message: string; details: { reason: string } } }
    expect(res.status).toBe(400)
    expect(body.error.code).toBe('OUTSIDE_BUSINESS_HOURS')
    expect(body.error.message).toBe('운영시간이 아닌 일시입니다. 영업시간·휴무일을 확인해 주세요.')
    expect(body.error.details.reason).toBe('CLOSED_DAY')
  })

  it('영업시간 밖 시각은 OUTSIDE_HOURS, 미설정이면 막지 않는다', () => {
    setMockBusinessHours({ configured: true, weekdays: week(false), closures: [] })
    const early = mockCreateReservation({ vehicleId: 1, reservedAt: `${addDays(todaySeoul(), 3)}T07:00:00`, assigneeId: 1 })
    expect((early.body as { error: { details: { reason: string } } }).error.details.reason).toBe('OUTSIDE_HOURS')
    setMockBusinessHours(null)
    const free = mockCreateReservation({ vehicleId: 1, reservedAt: `${addDays(todaySeoul(), 3)}T07:00:00`, assigneeId: 1 })
    expect((free.body as { error?: { code: string } | null }).error?.code).not.toBe('OUTSIDE_BUSINESS_HOURS')
  })
})
