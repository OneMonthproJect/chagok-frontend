import { describe, expect, it } from 'vitest'
import { noShowText } from './noShow'

describe('noShowText (P2-B2a)', () => {
  it('1회 이상이면 사실만 적은 문구', () => {
    expect(noShowText(1)).toBe('최근 12개월 노쇼 1회')
    expect(noShowText(3)).toBe('최근 12개월 노쇼 3회')
  })

  it('0이면 숨긴다(null)', () => {
    expect(noShowText(0)).toBeNull()
  })

  it('필드가 없는 이전 서버 응답(undefined·null)은 0으로 보고 숨긴다', () => {
    expect(noShowText(undefined)).toBeNull()
    expect(noShowText(null)).toBeNull()
  })
})
