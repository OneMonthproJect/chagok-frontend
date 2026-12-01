import { describe, expect, it } from 'vitest'
import { NO_VISIT_SR_TEXT, NO_VISIT_TEXT, UPCOMING_CHECK_LABEL, visitCountText } from './metricsFlow'

// F-CUS-09 지표 문구 (#119): 서버 값을 글자만 바꿔 보인다(날짜 계산·재판정 없음). 방문일 날짜 표시는 shared/lib/date.test.ts
describe('metricsFlow', () => {
  it('방문 횟수는 0도 그대로 「0회」', () => {
    expect(visitCountText(0)).toBe('0회')
    expect(visitCountText(12)).toBe('12회')
  })

  it('꼬리표 「점검 예정」(09 S-05·S-06), 방문 없음은 「—」 + 읽기용 「방문 기록 없음」(PM 확정, #147 리뷰)', () => {
    expect(UPCOMING_CHECK_LABEL).toBe('점검 예정')
    expect(NO_VISIT_TEXT).toBe('—')
    expect(NO_VISIT_SR_TEXT).toBe('방문 기록 없음')
  })
})
