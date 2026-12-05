import { describe, expect, it } from 'vitest'
import { countByDate } from './monthCount'

// 월 「내 담당」(P2-E6 #225): 15 목록을 08 42와 같은 모양으로 센다 — total은 취소만 제외, 상태별 건수, 없는 날은 넣지 않음
describe('countByDate', () => {
  it('날짜별·상태별로 세고 total은 취소만 뺀다(진행중·노쇼 포함)', () => {
    const byDate = countByDate([
      { reservedAt: '2030-03-14T09:00:00', status: 'RESERVED' },
      { reservedAt: '2030-03-14T10:00:00', status: 'IN_PROGRESS' },
      { reservedAt: '2030-03-14T11:00:00', status: 'NO_SHOW' },
      { reservedAt: '2030-03-14T12:00:00', status: 'CANCELED' },
      { reservedAt: '2030-03-14T13:00:00', status: 'COMPLETED' },
      { reservedAt: '2030-03-15T23:30:00', status: 'CANCELED' },
    ])
    expect(byDate['2030-03-14']).toEqual({ date: '2030-03-14', total: 4, reserved: 1, inProgress: 1, completed: 1, canceled: 1, noShow: 1 })
    // 취소만 있는 날도 들어가고 total 0 (42와 같음)
    expect(byDate['2030-03-15']).toEqual({ date: '2030-03-15', total: 0, reserved: 0, inProgress: 0, completed: 0, canceled: 1, noShow: 0 })
    expect(Object.keys(byDate)).toEqual(['2030-03-14', '2030-03-15'])
  })

  it('날짜는 reservedAt 앞 10자 그대로(자정 경계, 시간대 변환 없음)', () => {
    const byDate = countByDate([{ reservedAt: '2030-03-31T23:59:00', status: 'RESERVED' }, { reservedAt: '2030-04-01T00:00:00', status: 'RESERVED' }])
    expect(byDate['2030-03-31'].total).toBe(1)
    expect(byDate['2030-04-01'].total).toBe(1)
  })

  it('08 0.4 밖의 상태 값은 total에도 상태별에도 세지 않는다 (#228 리뷰)', () => {
    const byDate = countByDate([
      { reservedAt: '2030-03-14T10:00:00', status: 'RESERVED' },
      { reservedAt: '2030-03-14T11:00:00', status: 'UNKNOWN' as never },
      { reservedAt: '2030-03-15T11:00:00', status: 'UNKNOWN' as never },
    ])
    expect(byDate['2030-03-14']).toEqual({ date: '2030-03-14', total: 1, reserved: 1, inProgress: 0, completed: 0, canceled: 0, noShow: 0 })
    expect(byDate['2030-03-15']).toBeUndefined()
  })

  it('빈 목록이면 빈 객체', () => {
    expect(countByDate([])).toEqual({})
  })
})
