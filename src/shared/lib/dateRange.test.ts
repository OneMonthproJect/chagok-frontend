import { describe, expect, it } from 'vitest'
import { RANGE_TEXT, validateRange } from './dateRange'

// 기간 팝업 기본 검사 (P2-E6 #225). 08 0.1 범위·순서는 서버 QueryDateRange·ReservationService.validatePeriod와 같다
describe('validateRange', () => {
  it('정상 기간은 오류 없음, 같은 날도 허용', () => {
    expect(validateRange('2030-03-01', '2030-03-31')).toEqual({})
    expect(validateRange('2030-03-13', '2030-03-13')).toEqual({})
  })

  it('빈 칸·없는 날짜는 그 칸에 필수 문구', () => {
    expect(validateRange('', '2030-03-31')).toEqual({ from: RANGE_TEXT.REQUIRED })
    expect(validateRange('2030-02-30', '')).toEqual({ from: RANGE_TEXT.REQUIRED, to: RANGE_TEXT.REQUIRED })
  })

  it('08 0.1 범위 1000-01-01 ~ 9999-12-30: 경계는 통과, 밖이면 그 칸에 「날짜를 확인해 주세요.」', () => {
    expect(validateRange('1000-01-01', '9999-12-30')).toEqual({})
    expect(validateRange('0999-12-31', '2030-03-31')).toEqual({ from: RANGE_TEXT.OUT_OF_RANGE })
    expect(validateRange('2030-03-01', '9999-12-31')).toEqual({ to: RANGE_TEXT.OUT_OF_RANGE })
    expect(RANGE_TEXT.OUT_OF_RANGE).toBe('날짜를 확인해 주세요.')
  })

  it('범위 검사가 먼저, 그다음 시작일 > 종료일이면 시작일 칸(서버와 같은 순서)', () => {
    expect(validateRange('2030-03-31', '2030-03-01')).toEqual({ from: RANGE_TEXT.START_AFTER_END })
    expect(validateRange('9999-12-31', '2030-03-01')).toEqual({ from: RANGE_TEXT.OUT_OF_RANGE })
  })
})
