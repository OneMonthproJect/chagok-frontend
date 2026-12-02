import { describe, expect, it } from 'vitest'
import { PAGE_SIZE, pageRangeText, pageWindow, slicePage } from './paging'

// 목록 쪽 나누기 계산 (P1-보완 chagok-docs#317). 화면에서 나누는 목록(25 직원·31 정비소)은 slicePage.

describe('slicePage', () => {
  const all = Array.from({ length: 23 }, (_, i) => i + 1)

  it('한 쪽 10개(PAGE_SIZE)로 나눈다', () => {
    expect(PAGE_SIZE).toBe(10)
    expect(slicePage(all, 0)).toEqual({ items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], page: 0, totalPages: 3, total: 23 })
    expect(slicePage(all, 2).items).toEqual([21, 22, 23])
  })

  it('쪽이 범위를 벗어나면(마지막 쪽의 마지막 줄이 사라짐) 마지막 쪽으로', () => {
    const shrunk = all.slice(0, 20)
    expect(slicePage(shrunk, 2)).toMatchObject({ page: 1, totalPages: 2, items: shrunk.slice(10) })
  })

  it('비었으면 0쪽·0쪽 수, 음수·정수가 아닌 쪽은 0쪽', () => {
    expect(slicePage([], 3)).toEqual({ items: [], page: 0, totalPages: 0, total: 0 })
    expect(slicePage(all, -1).page).toBe(0)
    expect(slicePage(all, 1.5).page).toBe(0)
  })
})

describe('pageRangeText', () => {
  it('「n건 중 a–b」, 단위·앞말을 바꿀 수 있다', () => {
    expect(pageRangeText({ page: 0, size: 10, total: 47, count: 10 })).toBe('47건 중 1–10')
    expect(pageRangeText({ page: 4, size: 10, total: 47, count: 7 })).toBe('47건 중 41–47')
    expect(pageRangeText({ page: 2, size: 20, total: 48, count: 8 }, '명')).toBe('48명 중 41–48')
    expect(pageRangeText({ page: 0, size: 10, total: 12, count: 10 }, '건', '이력')).toBe('이력 12건 중 1–10')
  })

  it('결과가 없거나 이 쪽이 비었으면 null', () => {
    expect(pageRangeText({ page: 0, size: 10, total: 0, count: 0 })).toBeNull()
    expect(pageRangeText({ page: 3, size: 10, total: 25, count: 0 })).toBeNull()
  })
})

describe('pageWindow', () => {
  it('7쪽 이하면 전부', () => {
    expect(pageWindow(0, 1)).toEqual([0])
    expect(pageWindow(3, 7)).toEqual([0, 1, 2, 3, 4, 5, 6])
  })

  it('넘으면 처음·끝·지금 앞뒤, 처음·끝 근처는 한쪽으로 몰아 보인다', () => {
    expect(pageWindow(5, 12)).toEqual([0, 'gap', 4, 5, 6, 'gap', 11])
    expect(pageWindow(0, 12)).toEqual([0, 1, 2, 3, 'gap', 11])
    expect(pageWindow(11, 12)).toEqual([0, 'gap', 8, 9, 10, 11])
  })
})
