import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseResponse } from '@/shared/api/client'
import { customerSearchQuery, getRetentionDue } from './api'
import { mockSearchCustomers } from './mocks'
import { mockRetentionDue, resetRetentionMocks } from './mocks/retention'
import {
  RETENTION_SORT_OPTIONS,
  retentionCountText,
  retentionCriteriaLines,
} from './retentionFlow'
import { CUSTOMER_SORT_OPTIONS, countText } from './searchFlow'
import type { CustomerSearchResponse, RetentionDuePage } from './types'

// P2-E5 공통 목록 규약 (chagok-docs#335 · chagok-frontend#224): 05·48 요청의 sort·q, Mock의 정렬·마지막 쪽·totalAll·criteria, 화면 문구

const data = <T>(response: { status: number; body: unknown }): T => parseResponse<T>(response.status, response.body)

describe('05 요청 sort (P2-E5)', () => {
  it('sort는 줄 때만 붙인다 — 없으면 서버 기본(최근 등록순)', () => {
    expect(customerSearchQuery({ sort: 'lastVisitDate,desc' })).toBe('?sort=lastVisitDate%2Cdesc')
    expect(customerSearchQuery({ q: '김', page: 1, size: 20, sort: 'name,asc' }))
      .toBe(`?q=${encodeURIComponent('김')}&page=1&size=20&sort=name%2Casc`)
    expect(customerSearchQuery({})).toBe('')
  })

  it('정렬 선택지는 규약 3장의 05 필드만, 첫 값이 서버 기본', () => {
    expect(CUSTOMER_SORT_OPTIONS[0].value).toBe('createdAt,desc')
    const fields = new Set(CUSTOMER_SORT_OPTIONS.map((o) => o.value.split(',')[0]))
    expect([...fields].sort()).toEqual(['createdAt', 'lastVisitDate', 'name', 'nextDueDate', 'vehicleCount', 'visitCount'])
  })
})

describe('48 요청 q·sort (P2-E5)', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => {
    fetchMock = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ success: true, data: { items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }, error: null }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      })))
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('q(앞뒤 공백 제거)·sort는 있을 때만 붙인다', async () => {
    await getRetentionDue(0, 10)
    await getRetentionDue(1, 10, { q: ' 김 ', sort: 'name,asc' })
    await getRetentionDue(0, 10, { q: '  ' })
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/customers/retention-due?page=0&size=10',
      `/api/customers/retention-due?page=1&size=10&q=${encodeURIComponent('김')}&sort=name%2Casc`,
      '/api/customers/retention-due?page=0&size=10',
    ])
  })
})

describe('05 Mock 정렬·마지막 쪽·totalAll (서버와 같은 규칙)', () => {
  it('이름순은 전체를 정렬한 뒤 쪽을 자른다, totalAll은 검색 없는 수', () => {
    const all = data<CustomerSearchResponse>(mockSearchCustomers({ sort: 'name,asc', size: 50 }))
    const names = all.items.map((c) => c.name)
    expect(names).toEqual([...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))
    const second = data<CustomerSearchResponse>(mockSearchCustomers({ sort: 'name,asc', size: 3, page: 1 }))
    expect(second.items.map((c) => c.name)).toEqual(names.slice(3, 6))
    expect(second.totalAll).toBe(all.totalElements)
  })

  it('최근 방문순은 방문 없음이 맨 뒤(오름차순이어도)', () => {
    for (const sort of ['lastVisitDate,desc', 'lastVisitDate,asc']) {
      const dates = data<CustomerSearchResponse>(mockSearchCustomers({ sort, size: 50 })).items.map((c) => c.lastVisitDate)
      const firstNull = dates.indexOf(null)
      if (firstNull >= 0) expect(dates.slice(firstNull).every((d) => d === null)).toBe(true)
    }
  })

  it('범위 밖 쪽은 마지막 쪽(응답 page가 실제 쪽), 허용 밖 sort는 400 field sort', () => {
    const r = data<CustomerSearchResponse>(mockSearchCustomers({ size: 3, page: 99 }))
    expect(r.page).toBe(r.totalPages - 1)
    expect(r.items.length).toBeGreaterThan(0)
    expect(() => data(mockSearchCustomers({ sort: 'phone' }))).toThrow()
    const bad = mockSearchCustomers({ sort: 'name,up' }) as { status: number; body: { error: { fieldErrors: { field: string }[] } } }
    expect(bad.status).toBe(400)
    expect(bad.body.error.fieldErrors[0].field).toBe('sort')
  })
})

describe('48 Mock q·sort·criteria', () => {
  beforeEach(() => resetRetentionMocks())

  it('기본 기준일 오름차순, 이름순, 이름·연락처 검색, totalAll·criteria', () => {
    const base = data<RetentionDuePage>(mockRetentionDue(0, 10))
    expect(base.items.map((c) => c.customerId)).toEqual([22, 21])
    expect(base.criteria).toEqual({ retentionYears: 5, basis: 'LAST_VISIT_OR_REGISTERED' })
    expect(data<RetentionDuePage>(mockRetentionDue(0, 10, { sort: 'lastVisitDate,desc' })).items.map((c) => c.customerId)).toEqual([21, 22])
    const byPhone = data<RetentionDuePage>(mockRetentionDue(0, 10, { q: '2200-00' }))
    expect(byPhone.items.map((c) => c.customerId)).toEqual([22])
    expect(byPhone.totalAll).toBe(2)
    expect(JSON.stringify(byPhone)).not.toContain('010-')
    expect(mockRetentionDue(0, 10, { sort: 'visitCount' }).status).toBe(400)
  })
})

describe('화면 문구 (P2-E5)', () => {
  it('S-05 건수: 검색 중 totalAll이 있으면 전체와 검색 결과를 함께', () => {
    expect(countText('김', 2, 30)).toBe('전체 30명 중 ‘김’ 검색 결과 2명')
    expect(countText('김', 2)).toBe('‘김’ 검색 결과 고객 2명')
    expect(countText('', 30, 30)).toBe('등록 고객 30명')
  })

  it('48 선정 기준: 서버 값 그대로 문장으로, 모르는 basis·없음이면 null', () => {
    expect(retentionCriteriaLines({ retentionYears: 5, basis: 'LAST_VISIT_OR_REGISTERED' })).toEqual([
      '기준일 = 마지막 방문일(방문이 없으면 등록일). 기준일부터 5년이 지난 고객이 여기에 보입니다.',
      '유효한 예약이 남아 있으면 익명화할 수 없습니다. 익명화는 되돌릴 수 없습니다.',
    ])
    expect(retentionCriteriaLines({ retentionYears: 5, basis: 'OTHER' })).toBeNull()
    expect(retentionCriteriaLines(undefined)).toBeNull()
  })

  it('48 건수·정렬 선택지', () => {
    expect(retentionCountText('김', 1, 2)).toBe('전체 2명 중 검색 결과 1명')
    expect(retentionCountText('', 2, 2)).toBe('보관 기간이 지난 고객 2명')
    expect(RETENTION_SORT_OPTIONS[0].value).toBe('baseDate,asc')
  })
})
