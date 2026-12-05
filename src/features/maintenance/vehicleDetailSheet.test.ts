import { describe, expect, it } from 'vitest'
import type { ItemCode } from './types'
import { DETAIL_NOTE, DETAIL_PANELS } from './vehicleDetailSheet'

// S-07 상세도면(차량 구조 참고도, chagok-docs#306): 패널·부위 이름·위치 상수.

const CODES: ItemCode[] = ['ENGINE_OIL', 'AIR_CLEANER', 'AC_FILTER', 'BRAKE_PAD', 'TIRE', 'BATTERY']
const parts = DETAIL_PANELS.flatMap((p) => p.parts)

describe('DETAIL_PANELS', () => {
  it('패널 5개: 외관 4면도 · 엔진룸 · 브레이크 · 타이어 · 차량 하부', () => {
    expect(DETAIL_PANELS.map((p) => p.title)).toEqual(['외관 4면도', '엔진룸', '브레이크', '타이어', '차량 하부'])
    expect(DETAIL_PANELS.find((p) => p.id === 'exterior')?.captions.map((c) => c.text)).toEqual(['정면도', '측면도', '후면도', '상부도'])
  })

  it('부위 이름 확정본(#306 답변 3번)과 같다', () => {
    expect(parts.map((p) => p.label)).toEqual([
      '등화장치', '에어컨필터', '실내',
      '브레이크액', '엔진오일', '배터리', '에어클리너', '냉각계통', '워셔액',
      '브레이크 캘리퍼', '브레이크패드', '브레이크 디스크',
      '사이드월', '타이어(트레드)', '휠',
      '차체 프레임', '서스펜션', '구동축', '배기계통',
    ])
  })

  it('정기 관리 6개 항목은 정확히 한 번씩, 나머지는 일반 구조 참고 부위(itemCode 없음)', () => {
    const managed = parts.filter((p) => p.itemCode != null).map((p) => p.itemCode)
    expect([...managed].sort()).toEqual([...CODES].sort())
    expect(parts.filter((p) => p.itemCode == null)).toHaveLength(parts.length - 6)
  })

  it('부위 이름·안내에 상태·판정으로 읽힐 낱말이 없다', () => {
    const text = [...parts.map((p) => p.label), DETAIL_NOTE].join(' ')
    expect(text).not.toMatch(/점검 안 함|미점검|고장|정상|불량|양호|주의|도래|임박|여유|미확인|교체 필요/)
  })

  it('위치는 그림 안, 같은 줄 설명은 그림 폭의 1/4 이상 떨어진다(겹침 방지)', () => {
    for (const panel of DETAIL_PANELS) {
      const { width, height } = panel.viewBox
      for (const p of panel.parts) {
        expect(p.anchor.x).toBeGreaterThan(0)
        expect(p.anchor.x).toBeLessThan(width)
        expect(p.anchor.y).toBeGreaterThan(0)
        expect(p.anchor.y).toBeLessThan(height)
      }
      for (const row of ['top', 'bottom'] as const) {
        const xs = panel.parts.filter((p) => p.row === row).map((p) => p.slotX).sort((a, b) => a - b)
        for (let i = 1; i < xs.length; i += 1) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(width / 4)
      }
    }
  })

  it('부위 key는 패널 안에서 겹치지 않는다', () => {
    for (const panel of DETAIL_PANELS) {
      const keys = panel.parts.map((p) => p.key)
      expect(new Set(keys).size).toBe(keys.length)
    }
  })
})
