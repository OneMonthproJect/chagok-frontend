import { describe, expect, it } from 'vitest'
import { dateDotText, todaySeoul } from './date'

// #133 R14: 세 feature(maintenance dateText·reservation visitDateText·customer visitDateText)가 쓰는 한 함수.
describe('dateDotText', () => {
  it('08 date는 글자만 바꾼다', () => {
    expect(dateDotText('2026-05-20')).toBe('2026.05.20')
    expect(dateDotText('2027-01-01')).toBe('2027.01.01')
  })

  it('null이면 null (방문 없음 등, 화면이 「—」를 정한다)', () => {
    expect(dateDotText(null)).toBeNull()
  })

  it('YYYY-MM-DD 모양이 아니면 받은 그대로 — 계산·추측하지 않는다', () => {
    expect(dateDotText('20260520')).toBe('20260520')
    expect(dateDotText('2026-5-20')).toBe('2026-5-20')
    expect(dateDotText('2026-05-20T10:00:00')).toBe('2026-05-20T10:00:00')
    expect(dateDotText('')).toBe('')
  })
})

// 08 0.1 날짜는 Asia/Seoul. 브라우저 시간대가 달라도 같은 날짜여야 한다(#23 시간대 확인).
describe('todaySeoul', () => {
  it('UTC 15:00 이후는 서울에서 다음 날', () => {
    expect(todaySeoul(new Date('2026-11-23T14:59:59Z'))).toBe('2026-11-23')
    expect(todaySeoul(new Date('2026-11-23T15:00:00Z'))).toBe('2026-11-24')
  })

  it('해 넘김도 서울 기준', () => {
    expect(todaySeoul(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01')
  })

  it('YYYY-MM-DD 형식(한 자리 월·일도 0을 채움)', () => {
    expect(todaySeoul(new Date('2026-03-04T00:00:00Z'))).toBe('2026-03-04')
  })
})
