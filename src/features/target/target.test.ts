import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseResponse } from '@/shared/api/client'
import { getTargets } from './api'
import { mockGetTargets } from './mocks'
import {
  activeReservationText, applyTargetListOptions, contactedText, dueVehicleCount, effectiveItemFilter, hasTargetFilter, itemFilterFromUrl, itemFilterOptions, itemRows, recommendNote, recommendedVehicles,
  reservationQuery, statusCounts, statusFilterFromUrl, vehicleOf,
} from './targetFlow'
import type { Target, TargetListResponse } from './types'

// S-04 재점검 대상 (08 14, 09 S-04, 07 7.5, chagok-frontend#27): 표시 규칙·API 호출·Mock (화면 없이)

const target: Target = {
  customerId: 2, customerName: '이영희', phone: '010-0000-0002', vehicleId: 2, plateNumber: '34나0002',
  targetItems: [
    { itemId: 1, name: '엔진오일', status: 'DUE', nextDueDate: '2026-11-14', baseDate: '2026-05-14', lastDecline: null, lastCaution: null },
    { itemId: 6, name: '배터리', status: 'SOON', nextDueDate: '2026-12-14', baseDate: '2023-12-14', lastDecline: null, lastCaution: null },
    { itemId: 4, name: '브레이크패드', status: 'DUE', nextDueDate: '2026-11-20', baseDate: '2025-11-20', lastDecline: { date: '2026-10-24', memo: null }, lastCaution: null },
  ],
  activeReservation: { reservationId: 3, reservedAt: '2026-11-26T10:00:00' },
  contactedAt: null,
}

describe('targetFlow', () => {
  it('줄 요약: 상태별 개수, 도래 먼저', () => {
    expect(statusCounts(target.targetItems)).toEqual([
      { status: 'DUE', label: '도래 2' },
      { status: 'SOON', label: '임박 1' },
    ])
    expect(statusCounts([])).toEqual([])
  })

  it('펼침: 서버 순서·상태 그대로, 다음 정비일·기준 기록일', () => {
    expect(itemRows(target.targetItems)[0]).toEqual({
      id: 1, name: '엔진오일', status: 'DUE', tag: undefined,
      details: [{ label: '다음 정비일', value: '2026.11.14' }, { label: '기준 기록일', value: '2026.05.14' }],
    })
    expect(itemRows(target.targetItems).map((r) => r.id)).toEqual([1, 6, 4])
  })

  it('꼬리표 (#29, F-CYC-02): 08 14 lastDecline·lastCaution 그대로 tag, 상태는 바꾸지 않는다', () => {
    const rows = itemRows(target.targetItems)
    expect(rows[2]).toMatchObject({ status: 'DUE', tag: '지난 방문 거절(2026.10.24)' })
    expect(itemRows([{ ...target.targetItems[1], lastCaution: { date: '2026-09-24', memo: '앞 타이어 마모' } }])[0]).toMatchObject({
      status: 'SOON',
      tag: '지난 점검 주의(2026.09.24, 앞 타이어 마모)',
    })
  })

  it('「연락함(날짜)」 꼬리표 글자 (04 F-CON-02, 08 14 contactedAt)', () => {
    expect(contactedText('2026-11-21')).toBe('연락함(11/21)')
    expect(contactedText('2026-01-05')).toBe('연락함(1/5)')
  })

  it('"예약 있음 · 11/26 10:00", S-02 패널 쿼리, M-02 차량', () => {
    expect(activeReservationText(target.activeReservation!)).toBe('예약 있음 · 11/26 10:00')
    expect(reservationQuery(target.activeReservation!)).toEqual({ date: '2026-11-26', reservation: '3' })
    expect(vehicleOf(target)).toEqual({ vehicleId: 2, plateNumber: '34나0002', customerName: '이영희' })
  })
})

describe('M-02 재점검 추천 차량 (chagok-frontend#252)', () => {
  const t = (vehicleId: number, customerId: number, extra: Partial<Target> = {}): Target => ({
    ...target, vehicleId, customerId, plateNumber: `00가${vehicleId}`, customerName: `고객${customerId}`, phone: '010-****-0002',
    activeReservation: null, ...extra,
  })

  it('14 서버 순서 그대로 앞 2대, 유효 예약 있는 차량은 뺀다', () => {
    const list = [t(1, 1, { activeReservation: { reservationId: 9, reservedAt: '2026-12-10T10:00:00' } }), t(2, 2), t(3, 3), t(4, 4)]
    expect(recommendedVehicles(list).map((v) => v.vehicleId)).toEqual([2, 3])
  })

  it('대상 0·1대면 그만큼만, 다 예약이면 빈 배열', () => {
    expect(recommendedVehicles([])).toEqual([])
    expect(recommendedVehicles([t(1, 1)]).map((v) => v.vehicleId)).toEqual([1])
    const reserved = { activeReservation: { reservationId: 1, reservedAt: '2026-12-10T10:00:00' } }
    expect(recommendedVehicles([t(1, 1, reserved), t(2, 2, reserved)])).toEqual([])
  })

  it('같은 고객의 차량 두 대는 차량마다 따로 나온다(차량 단위), 선택지 칸 + note', () => {
    expect(recommendedVehicles([t(1, 5), t(2, 5)])).toEqual([
      { vehicleId: 1, plateNumber: '00가1', customerId: 5, customerName: '고객5', phone: '010-****-0002', note: '엔진오일 외 2 · 도래 · 다음 정비일 2026.11.14' },
      { vehicleId: 2, plateNumber: '00가2', customerId: 5, customerName: '고객5', phone: '010-****-0002', note: '엔진오일 외 2 · 도래 · 다음 정비일 2026.11.14' },
    ])
  })

  it('대표 항목 = 다음 정비일이 가장 이른 것(같으면 서버 순서), 하나면 「외」 없음', () => {
    expect(recommendNote([target.targetItems[1]])).toBe('배터리 · 임박 · 다음 정비일 2026.12.14')
    expect(recommendNote([target.targetItems[1], target.targetItems[2]])).toBe('브레이크패드 외 1 · 도래 · 다음 정비일 2026.11.20')
    const same = { ...target.targetItems[2], itemId: 7, name: '타이어' }
    expect(recommendNote([target.targetItems[2], same])).toBe('브레이크패드 외 1 · 도래 · 다음 정비일 2026.11.20')
    expect(recommendNote([])).toBeNull()
  })
})

describe('getTargets (08 14)', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('GET /api/targets, 응답 그대로(순서·상태 바꾸지 않음)', async () => {
    const data = { asOf: '2026-11-24', items: [target] }
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, data, error: null }), { status: 200 }))
    expect(await getTargets()).toEqual(data)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/targets')
  })
})

describe('mock (07 7.5 재점검 대상 6대)', () => {
  it('6대, 도래 3대 먼저, 34나0002만 예약 있음, 미동의 장미래 없음', () => {
    const res = mockGetTargets()
    const data = parseResponse<TargetListResponse>(res.status, res.body)
    expect(data.items.map((t) => t.plateNumber)).toEqual(['11바0006', '34나0002', '12가0001', '33아0008', '56다0003', '55차0010'])
    expect(data.items.slice(0, 3).every((t) => t.targetItems[0].status === 'DUE')).toBe(true)
    expect(data.items.filter((t) => t.activeReservation).map((t) => t.plateNumber)).toEqual(['34나0002'])
    expect(data.items.some((t) => t.customerName === '장미래')).toBe(false)
    const due = data.items.slice(0, 3).map((t) => t.targetItems[0].nextDueDate)
    expect([...due].sort()).toEqual(due) // 도래 안에서 다음 정비일 이른 순
    expect(due.every((d) => d <= data.asOf)).toBe(true)
  })

  it('꼬리표 (07 7.2 시드): 11바0006 엔진오일 지난 방문 거절, 33아0008 타이어 지난 점검 주의, 나머지는 null', () => {
    const data = parseResponse<TargetListResponse>(mockGetTargets().status, mockGetTargets().body)
    const byPlate = Object.fromEntries(data.items.map((t) => [t.plateNumber, t.targetItems[0]]))
    expect(byPlate['11바0006'].lastDecline).toEqual({ date: expect.any(String), memo: null })
    expect(byPlate['11바0006'].lastCaution).toBeNull()
    expect(byPlate['33아0008'].lastCaution?.memo).toBe('타이어 트레드 마모 진행, 다음 방문 때 교체 권장')
    expect(byPlate['33아0008'].lastDecline).toBeNull()
    expect(byPlate['34나0002']).toMatchObject({ lastDecline: null, lastCaution: null })
  })

  it('P1 contactedAt (08 14, chagok-docs#263): 11바0006은 3일 전·56다0003은 29일 전 날짜, 나머지는 null — 모든 줄에 필드가 있다', () => {
    const data = parseResponse<TargetListResponse>(mockGetTargets().status, mockGetTargets().body)
    expect(data.items.every((t) => 'contactedAt' in t)).toBe(true)
    const byPlate = Object.fromEntries(data.items.map((t) => [t.plateNumber, t.contactedAt]))
    const daysBefore = (n: number) => new Date(Date.parse(`${data.asOf}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
    expect(byPlate['11바0006']).toBe(daysBefore(3))
    expect(byPlate['56다0003']).toBe(daysBefore(29))
    expect(Object.values(byPlate).filter((v) => v === null)).toHaveLength(4)
  })
})

// chagok-frontend#257: S-04 검색·필터 2개·정렬 — 14 값 그대로 비교·정렬만
describe('S-04 목록 도구 (#257)', () => {
  const item = (itemId: number, name: string, status: 'DUE' | 'SOON', nextDueDate: string) =>
    ({ itemId, name, status, nextDueDate, baseDate: '2025-01-01', lastDecline: null, lastCaution: null })
  const row = (vehicleId: number, customerName: string, phone: string, plateNumber: string, items: Target['targetItems']): Target =>
    ({ customerId: vehicleId, customerName, phone, vehicleId, plateNumber, targetItems: items, activeReservation: null, contactedAt: null })
  // 서버 순서: 도래 먼저 → 다음 정비일 이른 순
  // 정렬마다 결과가 다르게: 서버 [1,2,3] · 다음 정비일 [1,3,2] · 고객 이름 [2,3,1] · 차량번호 [3,1,2]
  // (2번의 도래 항목은 주행거리로 도래해 날짜가 늦다 — 서버는 도래를 먼저 둔다)
  const list = [
    row(1, '최지은', '010-****-0001', '34라 0004', [item(1, '엔진오일', 'DUE', '2026-11-25')]),
    row(2, '김민수', '010-****-0002', '56다0001', [item(4, '브레이크패드', 'DUE', '2026-12-20'), item(1, '엔진오일', 'SOON', '2026-12-10')]),
    row(3, '박하늘', '010-****-0003', '12나0002', [item(6, '배터리', 'SOON', '2026-11-30')]),
  ]
  const opts = (over = {}) => ({ q: '', status: '' as const, itemId: null, sort: 'server', ...over })
  const ids = (ts: Target[]) => ts.map((t) => t.vehicleId)

  it('기본: 서버 순서 그대로, 원본은 바꾸지 않는다', () => {
    expect(ids(applyTargetListOptions(list, opts()))).toEqual([1, 2, 3])
    applyTargetListOptions(list, opts({ sort: 'customer' }))
    expect(ids(list)).toEqual([1, 2, 3])
  })

  it('검색: 고객 이름·연락처·차량번호, 띄어쓰기·하이픈 무시, 일부만', () => {
    expect(ids(applyTargetListOptions(list, opts({ q: '김민' })))).toEqual([2])
    expect(ids(applyTargetListOptions(list, opts({ q: '34라0004' })))).toEqual([1])
    expect(ids(applyTargetListOptions(list, opts({ q: ' 0003 ' })))).toEqual([3])
    expect(ids(applyTargetListOptions(list, opts({ q: '없는사람' })))).toEqual([])
  })

  it('상태 필터: 그 상태 항목이 하나라도 / 항목 필터: 그 항목이 대상에 / 함께 걸면 둘 다', () => {
    expect(ids(applyTargetListOptions(list, opts({ status: 'DUE' })))).toEqual([1, 2])
    expect(ids(applyTargetListOptions(list, opts({ status: 'SOON' })))).toEqual([2, 3])
    expect(ids(applyTargetListOptions(list, opts({ itemId: 1 })))).toEqual([1, 2])
    expect(ids(applyTargetListOptions(list, opts({ itemId: 1, status: 'SOON' })))).toEqual([2])
  })

  it('정렬: 다음 정비일(차량의 가장 이른 날)·고객 이름·차량번호, 모르는 값이면 서버 순서', () => {
    expect(ids(applyTargetListOptions(list, opts({ sort: 'nextDue' })))).toEqual([1, 3, 2])
    expect(ids(applyTargetListOptions(list, opts({ sort: 'customer' })))).toEqual([2, 3, 1])
    expect(ids(applyTargetListOptions(list, opts({ sort: 'plate' })))).toEqual([3, 1, 2])
    expect(ids(applyTargetListOptions(list, opts({ sort: 'x' })))).toEqual([1, 2, 3])
  })

  it('항목 선택지는 목록에 나온 항목(중복 없이 이름순), 주소 값 해석, 필터 걸림 여부', () => {
    expect(itemFilterOptions(list)).toEqual([
      { itemId: 6, name: '배터리' }, { itemId: 4, name: '브레이크패드' }, { itemId: 1, name: '엔진오일' },
    ])
    expect(statusFilterFromUrl('DUE')).toBe('DUE')
    expect(statusFilterFromUrl('UNKNOWN')).toBe('')
    expect(itemFilterFromUrl('4')).toBe(4)
    expect(itemFilterFromUrl('abc')).toBeNull()
    expect(itemFilterFromUrl(null)).toBeNull()
    expect(hasTargetFilter(opts())).toBe(false)
    expect(hasTargetFilter(opts({ q: '  ' }))).toBe(false)
    expect(hasTargetFilter(opts({ q: ' - ' }))).toBe(false) // 비교 규칙과 같게(띄어쓰기·하이픈 무시)
    expect(effectiveItemFilter(4, itemFilterOptions(list))).toBe(4)
    expect(effectiveItemFilter(99, itemFilterOptions(list))).toBeNull()
    expect(dueVehicleCount(list)).toBe(2)
    expect(hasTargetFilter(opts({ itemId: 1 }))).toBe(true)
  })
})
