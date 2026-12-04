import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseResponse } from '@/shared/api/client'
import { getCustomerStats, getHome } from './api'
import { mockGetCustomerStats, mockGetHome, mockGetNoCustomerStats } from './mocks'
import { monthRange, presetRange } from './statsPeriod'
import type { CustomerStats, HomeSummary } from './types'

describe('getCustomerStats (08 30)', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('GET /api/stats/customers?from=&to=, 응답 숫자 그대로', async () => {
    const data = { newCustomers: 3, returningCustomers: 5 }
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, data, error: null }), { status: 200 }))
    await expect(getCustomerStats({ from: '2026-11-01', to: '2026-11-30' })).resolves.toEqual(data)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/stats/customers?from=2026-11-01&to=2026-11-30')
  })
})

describe('mockGetCustomerStats (08 30 JSON 예시)', () => {
  it('0건 사례는 0·0', () => {
    const res = mockGetNoCustomerStats()
    expect(parseResponse<CustomerStats>(res.status, res.body)).toEqual({ newCustomers: 0, returningCustomers: 0 })
  })
  it('정상은 08 예시 그대로 (3·5)', () => {
    const res = mockGetCustomerStats({ from: '2026-11-01', to: '2026-11-30' })
    expect(parseResponse<CustomerStats>(res.status, res.body)).toEqual({ newCustomers: 3, returningCustomers: 5 })
  })
  it('from > to → 400 INVALID_INPUT(from), 형식 오류 → 그 필드', () => {
    const reversed = mockGetCustomerStats({ from: '2026-12-01', to: '2026-11-30' })
    expect(reversed.status).toBe(400)
    expect(JSON.stringify(reversed.body)).toContain('"field":"from"')
    const bad = mockGetCustomerStats({ from: '2026-11-01', to: '11/30' })
    expect(bad.status).toBe(400)
    expect(JSON.stringify(bad.body)).toContain('"field":"to"')
  })
  it('DB 날짜 범위 밖(1000-01-01 ~ 9999-12-30)은 그 필드 「날짜를 확인해 주세요.」 — from > to보다 먼저(서버 순서)', () => {
    const fieldOf = (r: { body: unknown }) => (r.body as { error: { fieldErrors: { field: string; reason: string }[] } }).error.fieldErrors
    expect(fieldOf(mockGetCustomerStats({ from: '9999-12-01', to: '9999-12-31' }))).toEqual([{ field: 'to', reason: '날짜를 확인해 주세요.' }])
    expect(fieldOf(mockGetCustomerStats({ from: '9999-12-31', to: '2026-11-30' }))).toEqual([{ field: 'from', reason: '날짜를 확인해 주세요.' }])
    expect(mockGetCustomerStats({ from: '9999-12-01', to: '9999-12-30' }).status).toBe(200)
  })
})

describe('statsPeriod', () => {
  it('이번 달·지난달은 1일~말일 (윤년 2월·해 넘김)', () => {
    expect(presetRange('thisMonth', '2026-11-30')).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(presetRange('lastMonth', '2026-11-30')).toEqual({ from: '2026-10-01', to: '2026-10-31' })
    expect(monthRange('2028-03-31', -1)).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(monthRange('2027-01-01', -1)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })
})

// 홈 요약 (08 04, 07 7.5, chagok-frontend#28): API 호출·Mock (화면 없이)

describe('getHome (08 04)', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('GET /api/home, 숫자는 응답 그대로(목록으로 다시 세지 않음)', async () => {
    // 취소 1건이 목록에 있어도 todayReservationCount는 서버 값(취소 제외) 그대로
    const data = {
      date: '2026-11-24', todayReservationCount: 2, todayContactCount: 5,
      todayReservations: [
        { reservationId: 1, reservedAt: '2026-11-24T10:00:00', status: 'RESERVED', needsAction: false, version: 0, vehicleId: 4, plateNumber: '78라0004', customerId: 4, customerName: '최지은', phone: '010-0000-0004', purposeSummary: '엔진오일' },
        { reservationId: 2, reservedAt: '2026-11-24T14:30:00', status: 'RESERVED', needsAction: false, version: 0, vehicleId: 7, plateNumber: '22사0007', customerId: 7, customerName: '서민준', phone: '010-0000-0007', purposeSummary: '기타' },
        { reservationId: 9, reservedAt: '2026-11-24T16:00:00', status: 'CANCELED', needsAction: false, version: 1, vehicleId: 1, plateNumber: '12가0001', customerId: 1, customerName: '김민수', phone: '010-0000-0001', purposeSummary: null },
      ],
    }
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, data, error: null }), { status: 200 }))
    const res = await getHome()
    expect(res).toEqual(data)
    expect(res.todayReservationCount).toBe(2)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/home')
  })
})

describe('mock (07 7.5)', () => {
  it('오늘 예약 3건(진행중 1건 포함)·오늘 연락할 고객 5명, 날짜는 오늘, 목록은 마스킹·담당 포함 (07 7.5, 08 04 P0-나머지)', () => {
    const res = mockGetHome()
    const data = parseResponse<HomeSummary>(res.status, res.body)
    expect(data.todayReservationCount).toBe(3)
    expect(data.todayContactCount).toBe(5)
    expect(data.todayReservations.map((r) => [r.reservedAt.slice(11, 16), r.status, r.phone, r.assignee?.name])).toEqual([
      ['09:00', 'IN_PROGRESS', '010-****-0005', '김정비'],
      ['10:00', 'RESERVED', '010-****-0004', '김정비'],
      ['14:30', 'RESERVED', '010-****-0007', '박사장'],
    ])
    expect(data.todayReservations.every((r) => r.reservedAt.startsWith(data.date))).toBe(true)
  })
})
