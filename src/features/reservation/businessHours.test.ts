import { describe, expect, it } from 'vitest'
import { dayOff, offHint, offMessage, reservationOff, slotOff, type BusinessHoursView } from './businessHours'

// P2-E1 예약 화면의 운영시간 표시·사전 확인 — 서버 16·19(400 OUTSIDE_BUSINESS_HOURS)와 같은 기준. 2026-12-07 = 월요일.

const day = (weekday: string, closed = false) => ({ weekday, closed, openTime: closed ? null : '09:00', closeTime: closed ? null : '18:00',
  breakStart: closed ? null : '12:00', breakEnd: closed ? null : '13:00' })
const HOURS: BusinessHoursView = {
  configured: true,
  weekdays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'].map((w) => day(w)).concat(day('SUNDAY', true)),
  closures: [{ date: '2026-12-08', reason: '내부 공사' }],
}

describe('운영시간 판정', () => {
  it('운영시간이 없으면(미설정·null) 아무 제한도 없다 — 서버도 제한 없음', () => {
    expect(slotOff('2026-12-07', '07:00', null)).toBeNull()
    expect(slotOff('2026-12-07', '07:00', { ...HOURS, configured: false })).toBeNull()
  })

  it('쉬는 날: 임시 휴무 → 정기 휴무 순', () => {
    expect(dayOff('2026-12-08', HOURS)).toBe('CLOSURE')
    expect(dayOff('2026-12-13', HOURS)).toBe('CLOSED_DAY') // 일요일
    expect(dayOff('2026-12-07', HOURS)).toBeNull()
  })

  it('영업시간: 시작 포함·종료 제외, 휴게 시작 포함·종료 제외', () => {
    expect(slotOff('2026-12-07', '08:30', HOURS)).toBe('OUTSIDE_HOURS')
    expect(slotOff('2026-12-07', '09:00', HOURS)).toBeNull()
    expect(slotOff('2026-12-07', '12:00', HOURS)).toBe('BREAK')
    expect(slotOff('2026-12-07', '12:30', HOURS)).toBe('BREAK')
    expect(slotOff('2026-12-07', '13:00', HOURS)).toBeNull()
    expect(slotOff('2026-12-07', '17:30', HOURS)).toBeNull()
    expect(slotOff('2026-12-07', '18:00', HOURS)).toBe('OUTSIDE_HOURS')
  })

  it('예약 일시(초 포함 가능)와 안내 문구', () => {
    expect(reservationOff('2026-12-07T12:00:00', HOURS)).toBe('BREAK')
    expect(reservationOff('2026-12-07', HOURS)).toBeNull()
    // 「설정에서 바꿀 수 있다」는 사장에게만(정비사는 S-09에 못 들어감, dyk816 FE#236 리뷰)
    expect(offMessage('BREAK', 'OWNER')).toBe('휴게시간이라 예약할 수 없습니다. 운영시간은 정비소 설정 「사업장정보」에서 바꿀 수 있습니다.')
    expect(offMessage('BREAK', 'MECHANIC')).toBe('휴게시간이라 예약할 수 없습니다.')
    expect(offMessage('BREAK')).toBe('휴게시간이라 예약할 수 없습니다.')
  })

  it('사전 안내(offHint)는 화면의 69 값이라 단정하지 않는다 — 확정 문구(offMessage)는 서버 400 때만 (#275)', () => {
    expect(offHint('OUTSIDE_HOURS', 'MECHANIC')).toBe('영업시간 밖입니다. 예약할 때 운영시간을 다시 확인합니다.')
    expect(offHint('CLOSURE')).toBe('임시 휴무입니다. 예약할 때 운영시간을 다시 확인합니다.')
    expect(offHint('BREAK', 'OWNER')).toBe('휴게시간입니다. 예약할 때 운영시간을 다시 확인합니다. 운영시간은 정비소 설정 「사업장정보」에서 바꿀 수 있습니다.')
    for (const reason of ['CLOSURE', 'CLOSED_DAY', 'OUTSIDE_HOURS', 'BREAK'] as const) {
      expect(offHint(reason, 'OWNER')).not.toContain('예약할 수 없습니다')
    }
  })
})
