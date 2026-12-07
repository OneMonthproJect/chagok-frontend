import { beforeEach, describe, expect, it } from 'vitest'
import { mockGetHome } from '@/features/home/mocks'
import { mockGetPanel, mockGetReservations, resetReservationMocks } from '@/features/reservation/mocks'
import { addDays, todaySeoul } from '@/features/reservation/dates'
import { diffShape, uniqueDiffs, type ShapeDiff } from './shape'
import home08 from './fixtures/08-04-home.json'
import reservations08 from './fixtures/08-15-reservations.json'
import panel08 from './fixtures/08-17-panel.json'

// 얇은 계약 시험 (chagok-frontend#290). Mock이 Mock 자신만 검증하던 것을 08 JSON 예시와 대조한다.
// fixtures/는 08 예시를 그대로 복사한 것이다(_comment에 08 절). 값이 아니라 필드 이름·타입(키 집합, 재귀)만 본다 — shape.ts.
// 차이는 아래 ALLOWED에 이유와 함께 적힌 것만 허용한다. 목록에 없는 차이가 생기거나, 목록의 차이가 없어져도 실패한다
// (Mock이나 08이 고쳐졌으면 목록에서 지운다). 08이 기준이므로 Mock을 08에 맞추는 방향으로 줄여 간다.
//
// 허용 사유
// - documented: 08 본문(표·문장)에는 있지만 JSON 예시에만 빠진 P0-나머지 필드. 예시를 갱신하면 지운다.
// - knownDiff: 08에 아직 없는 필드(Mock·BE가 앞섬). 08 반영은 chagok-docs#371에서 한다.
type Allowed = ShapeDiff & { reason: 'documented' | 'knownDiff'; note: string }

const ALLOWED: Record<'04' | '15' | '17', Allowed[]> = {
  // 04 예시는 P0-나머지 모양(assignee 포함).
  '04': [
    {
      path: 'data.todayReservations[].slotCount', kind: 'extra', reason: 'documented',
      note: '08 04 표: todayReservations는 15의 항목과 같은 모양(15에 slotCount). JSON 예시 반영은 chagok-docs#370 — 머지되면 fixture를 다시 복사하고 이 줄을 지운다',
    },
  ],
  '15': [
    { path: 'data.items[].assignee', kind: 'extra', reason: 'documented', note: '08 15: P0-나머지부터 items[]에 assignee가 더해진다(예시는 P0-핵심 모양)' },
  ],
  '17': [
    { path: 'data.customer.noShowCount', kind: 'extra', reason: 'knownDiff', note: '노쇼 횟수(P2-B2a). 08에 없음 — chagok-docs#371' },
    { path: 'data.itemStatuses[].lastCaution', kind: 'extra', reason: 'documented', note: '08 17: itemStatuses = 10 items 모양, 08 10: P0-나머지부터 lastDecline·lastCaution' },
    { path: 'data.itemStatuses[].lastDecline', kind: 'extra', reason: 'documented', note: '위와 같음' },
    { path: 'data.recentVisits[].records[].edited', kind: 'extra', reason: 'documented', note: '08 11: P0-나머지부터 records[]에 붙고 17 recentVisits[].records[]도 같은 모양' },
    { path: 'data.recentVisits[].records[].inspectResult', kind: 'extra', reason: 'documented', note: '위와 같음' },
    { path: 'data.recentVisits[].records[].mileage', kind: 'extra', reason: 'documented', note: '위와 같음' },
    { path: 'data.recentVisits[].records[].source', kind: 'extra', reason: 'documented', note: '위와 같음' },
    { path: 'data.recentVisits[].records[].staff', kind: 'extra', reason: 'documented', note: '위와 같음' },
    { path: 'data.recentVisits[].records[].version', kind: 'extra', reason: 'documented', note: '위와 같음' },
    { path: 'data.reservation.assignee', kind: 'extra', reason: 'documented', note: '08 17: P0-나머지부터 reservation에 assignee가 더해진다' },
  ],
}

const strip = ({ path, kind, detail }: ShapeDiff): ShapeDiff => (detail === undefined ? { path, kind } : { path, kind, detail })
const expectOnlyAllowed = (diffs: ShapeDiff[], allowed: Allowed[]) =>
  expect(uniqueDiffs(diffs).map(strip)).toEqual(uniqueDiffs(allowed.map(strip)))

beforeEach(() => resetReservationMocks())

describe('계약: Mock 응답 모양 = 08 JSON 예시 (#290)', () => {
  it('04 GET /api/home', () => {
    const res = mockGetHome()
    expect(res.status).toBe(200)
    const body = res.body as { data: { todayReservations: unknown[] } }
    expect(body.data.todayReservations.length).toBeGreaterThan(0) // 배열 항목까지 비교되도록
    expectOnlyAllowed(diffShape(home08.response, body), ALLOWED['04'])
  })

  it('15 GET /api/reservations?from=&to=', () => {
    const today = todaySeoul()
    const res = mockGetReservations({ from: addDays(today, -7), to: addDays(today, 7) })
    expect(res.status).toBe(200)
    const body = res.body as { data: { items: unknown[] } }
    expect(body.data.items.length).toBeGreaterThan(0)
    expectOnlyAllowed(diffShape(reservations08.response, body), ALLOWED['15'])
  })

  it('17 GET /api/reservations/{reservationId}/panel', () => {
    const res = mockGetPanel(panel08.response.data.reservation.reservationId) // 08 예시와 같은 예약(4, 55차0010, 07 7.2 기록 있음)
    expect(res.status).toBe(200)
    const body = res.body as { data: { recentVisits: { records: unknown[] }[]; itemStatuses: unknown[] } }
    expect(body.data.recentVisits.length).toBeGreaterThan(0)
    expect(body.data.recentVisits[0].records.length).toBeGreaterThan(0)
    expect(body.data.itemStatuses.length).toBeGreaterThan(0)
    expectOnlyAllowed(diffShape(panel08.response, body), ALLOWED['17'])
  })
})

describe('diffShape (계약 시험 도구)', () => {
  it('빠진 키·더한 키·타입 차이를 경로와 함께 찾는다', () => {
    const diffs = diffShape({ a: 1, b: { c: 'x' }, list: [{ id: 1 }] }, { a: '1', b: {}, list: [{ id: 2, extra: true }], more: 0 })
    expect(uniqueDiffs(diffs)).toEqual([
      { path: 'a', kind: 'type', detail: '08 number / Mock string' },
      { path: 'b.c', kind: 'missing' },
      { path: 'list[].extra', kind: 'extra' },
      { path: 'more', kind: 'extra' },
    ])
  })

  it('null은 어느 쪽이든 타입을 비교하지 않는다', () => {
    expect(diffShape({ a: null, b: { c: 1 } }, { a: { x: 1 }, b: null })).toEqual([])
  })
})
