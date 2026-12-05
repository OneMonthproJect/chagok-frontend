import { describe, expect, it } from 'vitest'
import type { ItemCode, ItemStatus, ItemStatusItem } from './types'
import { GENERIC_TOP, diagramCallouts, percentOf } from './vehicleDiagramFlow'

// S-07 약식 도면 (04 F-CUS-08, D-33, chagok-frontend#113): 항목 code ↔ 그림 위치, 08 10 응답 → 표시 줄.

const CODES: ItemCode[] = ['ENGINE_OIL', 'AIR_CLEANER', 'AC_FILTER', 'BRAKE_PAD', 'TIRE', 'BATTERY']

const item = (itemId: number, code: ItemCode, name: string, status: ItemStatus): ItemStatusItem => ({
  itemId, code, name, status, dueReason: null, baseRecord: null, nextDueDate: null, nextDueMileage: null, lastDecline: null, lastCaution: null,
})

const SIX: ItemStatusItem[] = [
  item(1, 'ENGINE_OIL', '엔진오일', 'DUE'),
  item(2, 'AIR_CLEANER', '에어클리너', 'SOON'),
  item(3, 'AC_FILTER', '에어컨필터', 'AHEAD'),
  item(4, 'BRAKE_PAD', '브레이크패드', 'UNKNOWN'),
  item(5, 'TIRE', '타이어 상태 점검', 'AHEAD'),
  item(6, 'BATTERY', '배터리', 'UNKNOWN'),
]

describe('GENERIC_TOP 위치표', () => {
  it('08 0.4의 6개 항목 code에 위치가 하나씩 있고, 모두 그림 안이다', () => {
    expect(Object.keys(GENERIC_TOP.spots).sort()).toEqual([...CODES].sort())
    const { width, height } = GENERIC_TOP.viewBox
    for (const spot of Object.values(GENERIC_TOP.spots)) {
      expect(spot.anchor.x).toBeGreaterThan(0)
      expect(spot.anchor.x).toBeLessThan(width)
      expect(spot.anchor.y).toBeGreaterThan(0)
      expect(spot.anchor.y).toBeLessThan(height)
      expect(spot.slotX).toBeGreaterThan(0)
      expect(spot.slotX).toBeLessThan(width)
    }
  })

  it('위·아래 줄에 3개씩, 같은 줄의 설명은 그림 폭의 1/4 이상 떨어진다(글자 겹침 방지)', () => {
    for (const row of ['top', 'bottom'] as const) {
      const xs = Object.values(GENERIC_TOP.spots)
        .filter((s) => s.row === row)
        .map((s) => s.slotX)
        .sort((a, b) => a - b)
      expect(xs).toHaveLength(3)
      for (let i = 1; i < xs.length; i += 1) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(GENERIC_TOP.viewBox.width / 4)
    }
  })

  it('위치는 서로 겹치지 않는다(표시 점 사이 40 이상)', () => {
    const anchors = Object.values(GENERIC_TOP.spots).map((s) => s.anchor)
    for (let i = 0; i < anchors.length; i += 1) {
      for (let j = i + 1; j < anchors.length; j += 1) {
        expect(Math.hypot(anchors[i].x - anchors[j].x, anchors[i].y - anchors[j].y)).toBeGreaterThanOrEqual(40)
      }
    }
  })
})

describe('diagramCallouts', () => {
  it('받은 순서(sortOrder) 그대로 1부터 번호, 이름·상태는 서버 값 그대로', () => {
    const callouts = diagramCallouts(SIX)
    expect(callouts.map((c) => [c.number, c.code, c.name, c.status])).toEqual([
      [1, 'ENGINE_OIL', '엔진오일', 'DUE'],
      [2, 'AIR_CLEANER', '에어클리너', 'SOON'],
      [3, 'AC_FILTER', '에어컨필터', 'AHEAD'],
      [4, 'BRAKE_PAD', '브레이크패드', 'UNKNOWN'],
      [5, 'TIRE', '타이어 상태 점검', 'AHEAD'],
      [6, 'BATTERY', '배터리', 'UNKNOWN'],
    ])
    expect(callouts[0].spot).toBe(GENERIC_TOP.spots.ENGINE_OIL)
  })

  it('10에 없는 항목(꺼진 항목)은 만들지 않고, 번호는 남은 항목끼리 이어진다', () => {
    const callouts = diagramCallouts(SIX.filter((i) => i.code !== 'AIR_CLEANER' && i.code !== 'TIRE'))
    expect(callouts.map((c) => [c.number, c.code])).toEqual([
      [1, 'ENGINE_OIL'],
      [2, 'AC_FILTER'],
      [3, 'BRAKE_PAD'],
      [4, 'BATTERY'],
    ])
  })

  it('전부 미확인이면 전부 미확인 — 상태를 바꾸거나 지어내지 않는다', () => {
    const allUnknown = SIX.map((i) => ({ ...i, status: 'UNKNOWN' as const }))
    expect(diagramCallouts(allUnknown).map((c) => c.status)).toEqual(Array(6).fill('UNKNOWN'))
  })

  it('08 0.4 밖 code는 그리지 않는다(지어낸 위치 없음)', () => {
    const odd = { ...SIX[0], code: 'WIPER' as unknown as ItemCode }
    expect(diagramCallouts([odd, SIX[5]]).map((c) => [c.number, c.code])).toEqual([[1, 'BATTERY']])
  })

  it('정비소가 추가한 CUSTOM_n 항목은 도면에 그리지 않고 번호는 기본 항목끼리 이어진다 (56, chagok-docs#316 ⑥)', () => {
    const custom = { ...SIX[0], itemId: 7, code: 'CUSTOM_1' as const, name: '냉각수' }
    expect(diagramCallouts([SIX[0], custom, SIX[5]]).map((c) => [c.number, c.code])).toEqual([[1, 'ENGINE_OIL'], [2, 'BATTERY']])
  })

  it('빈 응답이면 빈 목록', () => {
    expect(diagramCallouts([])).toEqual([])
  })
})

describe('percentOf', () => {
  it('그림 좌표를 백분율로(소수 둘째 자리)', () => {
    expect(percentOf(166, 1000)).toBe('16.6%')
    expect(percentOf(125, 480)).toBe('26.04%')
    expect(percentOf(0, 480)).toBe('0%')
  })
})
