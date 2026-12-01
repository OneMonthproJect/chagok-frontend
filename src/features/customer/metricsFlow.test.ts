import { describe, expect, it } from 'vitest'
import { NO_VISIT_SR_TEXT, NO_VISIT_TEXT, UPCOMING_CHECK_LABEL, visitCountText, visitDateText } from './metricsFlow'

// F-CUS-09 지표 문구 (#119): 서버 값을 글자만 바꿔 보인다(날짜 계산·재판정 없음)
describe('metricsFlow', () => {
  it('방문일은 글자만 바꾼다, null은 null(화면이 「—」·「방문 기록 없음」)', () => {
    expect(visitDateText('2026-05-20')).toBe('2026.05.20')
    expect(visitDateText(null)).toBeNull()
    expect(visitDateText('20260520')).toBe('20260520') // 모양이 다르면 그대로(계산하지 않음)
  })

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
