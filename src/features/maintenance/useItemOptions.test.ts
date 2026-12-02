import { describe, expect, it } from 'vitest'
import { itemOptions } from './useItemOptions'

// 예약 목적 항목 선택지 (08 13, chagok-frontend#133 R1 — pages/S02/useServiceItems에서 옮김, 동작 그대로)
const ITEMS = [
  { itemId: 2, code: 'AIR_CLEANER' as const, name: '에어클리너', cycleMonths: 12, cycleKm: 15000, active: true, sortOrder: 2 },
  { itemId: 6, code: 'BATTERY' as const, name: '배터리', cycleMonths: 36, cycleKm: 60000, active: false, sortOrder: 6 },
  { itemId: 1, code: 'ENGINE_OIL' as const, name: '엔진오일', cycleMonths: 6, cycleKm: 10000, active: true, sortOrder: 1 },
]

describe('itemOptions', () => {
  it('쓰는 항목만, sortOrder 순, { itemId, name }', () => {
    expect(itemOptions(ITEMS)).toEqual([
      { itemId: 1, name: '엔진오일' },
      { itemId: 2, name: '에어클리너' },
    ])
  })

  it('불러오는 중·실패(null)면 빈 목록', () => {
    expect(itemOptions(null)).toEqual([])
  })
})
