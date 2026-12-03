import { describe, expect, it } from 'vitest'
import type { ServiceItem, Visit, VisitRecord } from './types'
import {
  PREVIOUS_LIMIT, diagramTypeText, isOutsideRecent, parseVisitKey, previousRecords, visitDiagramCallouts, visitLinkLabel, visitSummary,
} from './visitDetailFlow'

// S-11 방문 상세 (P1-보완 03-3, chagok-docs#314): 주소 형식, 링크 접근 이름, 요약, 항목별 지난 기록(11 첫 쪽 안에서), 도면 재활용 표시 줄.

const rec = (recordId: number, itemId: number, over: Partial<VisitRecord> = {}): VisitRecord => ({
  recordId,
  itemId,
  itemName: `항목${itemId}`,
  type: 'REPLACE',
  date: '2026-10-24',
  memo: null,
  source: 'SHOP',
  inspectResult: null,
  version: 0,
  edited: false,
  staff: { staffId: 2, name: '김정비' },
  mileage: null,
  ...over,
})
const visit = (visitKey: string, visitDate: string, records: VisitRecord[]): Visit => ({
  visitKey, visitDate, mileage: null, staffName: '김정비', records,
})
const item = (itemId: number, code: ServiceItem['code'], sortOrder: number, active = true): ServiceItem => ({
  itemId, code, name: `항목${itemId}`, cycleMonths: 6, cycleKm: 10000, active, sortOrder,
})

describe('주소·링크', () => {
  it('visitKey는 UUID 36자만 받는다(08 55 형식, 아니면 부르지 않음)', () => {
    expect(parseVisitKey('5eed0000-0000-4000-8000-000000000015')).toBe('5eed0000-0000-4000-8000-000000000015')
    for (const bad of [undefined, '', 'abc', '5eed0000-0000-4000-8000-0000000000150', '5eed0000_0000-4000-8000-000000000015']) {
      expect(parseVisitKey(bad)).toBeNull()
    }
  })

  it('「상세보기 →」 접근 이름은 「YYYY.MM.DD 방문 상세보기」 (#314 ① 접근성)', () => {
    expect(visitLinkLabel('2026-10-27')).toBe('2026.10.27 방문 상세보기')
  })
})

describe('방문 요약', () => {
  it('기록 건수와 고객 진술 포함 여부', () => {
    expect(visitSummary(visit('a', '2026-10-24', [rec(1, 1), rec(2, 2)]))).toEqual({ recordCount: 2, hasCustomerStatement: false })
    expect(visitSummary(visit('a', '2026-10-24', [rec(1, 1, { type: 'EXTERNAL', source: 'CUSTOMER_STATEMENT' })])).hasCustomerStatement).toBe(true)
  })
})

describe('항목별 지난 기록 (#314 ③, 11 첫 쪽 안에서)', () => {
  const v4 = visit('k4', '2026-10-24', [rec(40, 1), rec(41, 2)])
  const v3 = visit('k3', '2026-08-01', [rec(30, 1, { type: 'INSPECT', inspectResult: 'CAUTION' })])
  const v2 = visit('k2', '2026-05-01', [rec(20, 1), rec(21, 2)])
  const v1 = visit('k1', '2026-02-01', [rec(10, 1, { type: 'DECLINE' })])
  const v0 = visit('k0', '2025-11-01', [rec(5, 1)])
  const history = [v4, v3, v2, v1, v0]

  it('이 방문보다 뒤(오래된) 방문의 같은 항목만, 최신순 최대 3건 — 날짜·구분·결과', () => {
    expect(previousRecords(history, v4, 1)).toEqual([
      { recordId: 30, date: '2026-10-24', type: 'INSPECT', inspectResult: 'CAUTION' },
      { recordId: 20, date: '2026-10-24', type: 'REPLACE', inspectResult: null },
      { recordId: 10, date: '2026-10-24', type: 'DECLINE', inspectResult: null },
    ])
    expect(PREVIOUS_LIMIT).toBe(3)
    expect(previousRecords(history, v4, 2).map((r) => r.recordId)).toEqual([21])
    // 더 최신 방문(v4)의 기록은 넣지 않는다
    expect(previousRecords(history, v3, 1).map((r) => r.recordId)).toEqual([20, 10, 5])
    expect(previousRecords(history, v0, 1)).toEqual([])
  })

  it('이 방문이 받은 첫 쪽 밖이면 방문일이 더 이른 방문만 본다', () => {
    const outside = visit('kx', '2026-06-01', [rec(99, 1)])
    expect(previousRecords(history, outside, 1).map((r) => r.recordId)).toEqual([20, 10, 5])
  })

  it('첫 쪽 밖 판정: 쪽이 더 있는데 첫 쪽에 이 방문이 없을 때만(그때는 지난 기록을 알 수 없다, #192 PM 사후 리뷰)', () => {
    const older = visit('k-old', '2024-01-01', [rec(1, 1)])
    expect(isOutsideRecent(history, older, 2)).toBe(true)
    // 첫 쪽에 있으면 쪽이 더 있어도 밖이 아니다
    expect(isOutsideRecent(history, v0, 2)).toBe(false)
    // 쪽이 하나뿐이면 다 받았으므로 밖이 아니다(없으면 방문일 비교로 처리)
    expect(isOutsideRecent(history, older, 1)).toBe(false)
    expect(isOutsideRecent([], older, 0)).toBe(false)
  })
})

describe('도면 재활용 (#314 ②ⓒ)', () => {
  const items = [
    item(2, 'AIR_CLEANER', 2),
    item(1, 'ENGINE_OIL', 1),
    item(6, 'BATTERY', 6, false), // 쓰지 않는 항목
    item(3, 'AC_FILTER', 3),
  ]

  it('13 sortOrder 순으로 번호, 이 방문의 기록이면 그 구분, 아니면 null(기록 없음)', () => {
    const callouts = visitDiagramCallouts(items, visit('k', '2026-10-24', [rec(1, 2, { type: 'INSPECT' })]))
    expect(callouts.map((c) => [c.code, c.number, c.type])).toEqual([
      ['ENGINE_OIL', 1, null],
      ['AIR_CLEANER', 2, 'INSPECT'],
      ['AC_FILTER', 3, null],
    ])
    expect(callouts[0].spot.anchor).toEqual({ x: 196, y: 186 })
  })

  it('쓰지 않는 항목은 이 방문에 기록이 있을 때만 그린다', () => {
    const callouts = visitDiagramCallouts(items, visit('k', '2026-10-24', [rec(1, 6, { type: 'EXTERNAL', source: 'CUSTOMER_STATEMENT' })]))
    expect(callouts.map((c) => [c.code, c.type])).toContainEqual(['BATTERY', 'EXTERNAL'])
  })

  it('정비소가 추가한 CUSTOM_n 항목은 기록이 있어도 도면에 그리지 않는다 (56, #316 ⑥)', () => {
    const withCustom = [...items, { ...item(7, 'ENGINE_OIL', 7), code: 'CUSTOM_1' as const }]
    const callouts = visitDiagramCallouts(withCustom, visit('k', '2026-10-24', [rec(1, 7)]))
    expect(callouts.map((c) => c.code)).not.toContain('CUSTOM_1')
  })

  it('구분은 글자로: 교체·점검·외부·거절, 없으면 「기록 없음」', () => {
    expect(['REPLACE', 'INSPECT', 'EXTERNAL', 'DECLINE', null].map((t) => diagramTypeText(t as never))).toEqual([
      '교체', '점검', '외부', '거절', '기록 없음',
    ])
  })
})
