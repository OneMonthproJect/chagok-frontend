import { describe, expect, it } from 'vitest'
import { PAGE_SIZE_OPTIONS, sizeFromUrl, sortFromUrl } from './listQuery'

// P2-E5 목록 정렬·표시 개수 (chagok-docs#335, chagok-frontend#224)
const OPTIONS = [
  { value: 'createdAt,desc', label: '최근 등록순' },
  { value: 'name,asc', label: '이름순' },
]

describe('listQuery', () => {
  it('정렬: 선택지에 있는 값만, 없거나 모르는 값이면 첫 선택지(기본)', () => {
    expect(sortFromUrl('name,asc', OPTIONS)).toBe('name,asc')
    expect(sortFromUrl(null, OPTIONS)).toBe('createdAt,desc')
    expect(sortFromUrl('phone,asc', OPTIONS)).toBe('createdAt,desc')
  })

  it('표시 개수: 10·20·50만, 그 밖은 기본 10', () => {
    expect(PAGE_SIZE_OPTIONS).toEqual([10, 20, 50])
    expect(sizeFromUrl('20')).toBe(20)
    expect(sizeFromUrl('50')).toBe(50)
    for (const bad of [null, '', '0', '30', '999', 'abc']) expect(sizeFromUrl(bad)).toBe(10)
  })
})
