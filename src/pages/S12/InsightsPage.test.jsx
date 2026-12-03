// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import { todaySeoul } from '@/shared/lib/date'
import InsightsPage from './InsightsPage.jsx'

// 「운영 분석」 (P1-보완 04, API 58, 사장 전용): 서버 값 그대로 표시 — 비율 null은 「—」(0%와 구분), 표본 부족 안내, 기간 버튼 → from·to로 다시 조회,
// 제안 이동, 취소 후 미재예약 → S-07, 실패 → 다시 불러오기.

let fetchMock
let respond

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

const REPORT = (over = {}) => ({
  period: { from: '2026-11-04', to: '2026-12-03', days: 30 },
  previousPeriod: { from: '2026-10-05', to: '2026-11-03', days: 30 },
  sampleSufficient: true,
  reservations: { total: 24, byStatus: { RESERVED: 4, IN_PROGRESS: 1, COMPLETED: 15, CANCELED: 3, NO_SHOW: 1 }, cancelRate: 0.125, noShowRate: null, previousTotal: 20, previousCanceled: 2 },
  byWeekday: [
    { weekday: 'MONDAY', count: 6, days: 4, average: 1.5 },
    { weekday: 'SUNDAY', count: 0, days: 0, average: null },
  ],
  byHour: [{ hour: 10, count: 6 }],
  visits: { visits: 16, visitedVehicles: 12, visitedCustomers: 10, returningCustomers: 4, returningRate: 0.4 },
  contacts: { total: 0, byResult: { RESERVED: 0, ABSENT: 0, ALREADY_DONE: 0, CONTACTED: 0, WRONG_NUMBER: 0, REFUSED: 0 }, contactedCustomers: 0, convertedCustomers: 0, conversionRate: null },
  canceledNotRebooked: { count: 1, items: [{ vehicleId: 3, plateNumber: '56다0003', customerId: 3, customerName: '박지성', canceledReservationDate: '2026-11-27' }] },
  byAssignee: [{ staffId: 2, name: '김정비', reservations: 15, completed: 10 }],
  byItem: [{ itemId: 1, name: '엔진오일', total: 9, byType: { REPLACE: 7, INSPECT: 0, EXTERNAL: 1, DECLINE: 1 } }],
  suggestions: [{ id: 'R2', message: '취소 뒤 예약·방문이 확인되지 않은 차량 1대가 있습니다.', evidence: { vehicles: 1 }, link: 'CANCELED_LIST' }],
  ...over,
})

beforeEach(() => {
  respond = () => ok(REPORT())
  fetchMock = vi.fn(() => Promise.resolve(respond()))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function renderPage() {
  render(
    <MemoryRouter initialEntries={['/insights']}>
      <Routes>
        <Route path="/insights" element={<InsightsPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const metric = (label) => Array.from(document.querySelectorAll('.report-metric')).find((m) => m.querySelector('dt').textContent === label)
const urls = () => fetchMock.mock.calls.map(([url]) => url)

describe('운영 분석 (P1-보완 04)', () => {
  it('기본 30일은 쿼리 없이 부르고, 서버 숫자 그대로 — 비율 null은 「—」, 0이 아닌 비율은 %', async () => {
    await renderPage()
    expect(urls()).toEqual(['/api/insights/report'])
    expect(document.querySelector('h1').textContent).toBe('운영 분석')
    expect(metric('예약').textContent).toContain('24건')
    expect(metric('예약').textContent).toContain('+4')
    expect(metric('취소율').querySelector('strong').textContent).toBe('12.5%')
    expect(metric('노쇼율').querySelector('strong').textContent).toBe('—')
    expect(metric('연락 후 예약').querySelector('strong').textContent).toBe('—')
    expect(metric('재방문 고객').querySelector('strong').textContent).toBe('40%')
    const sunday = Array.from(document.querySelectorAll('#report-weekday ~ table tr, .report-section tr')).find((tr) => tr.querySelector('th')?.textContent === '일')
    expect(sunday.textContent).toContain('—')
  })

  it('기간 버튼 7일 → 오늘까지 from·to로 다시 조회, 고른 버튼 aria-pressed', async () => {
    await renderPage()
    const seven = Array.from(document.querySelectorAll('.report-period__presets button')).find((b) => b.textContent === '최근 7일')
    click(seven)
    await settle()
    const today = todaySeoul()
    expect(urls()[1]).toMatch(new RegExp(`^/api/insights/report\\?from=\\d{4}-\\d{2}-\\d{2}&to=${today}$`))
    expect(seven.getAttribute('aria-pressed')).toBe('true')
  })

  it('표본 부족이면 경향을 보이지 않는다는 안내, 제안 없으면 「제안이 없습니다」', async () => {
    respond = () => ok(REPORT({ sampleSufficient: false, suggestions: [] }))
    await renderPage()
    expect(document.body.textContent).toContain('10건 미만이라 요일·담당 경향은 보여 주지 않습니다')
    expect(document.body.textContent).toContain('지금 조건에 맞는 제안이 없습니다.')
  })

  it('제안 R2 → 이 화면 취소 목록, 취소 후 미재예약 차량 → S-07, 담당은 평가가 아니라는 안내', async () => {
    await renderPage()
    expect(document.querySelector('.report-suggestions a').getAttribute('href')).toBe('/insights#report-canceled')
    expect(document.querySelector('.report-list a').getAttribute('href')).toBe('/vehicles/3')
    expect(document.body.textContent).toContain('업무 평가에 쓰지 않습니다')
  })

  it('실패 → 안내 + 다시 불러오기(자동 재요청 없음)', async () => {
    respond = () => fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    await renderPage()
    expect(document.body.textContent).toContain('운영 분석을 불러오지 못했습니다.')
    expect(urls()).toHaveLength(1)
    respond = () => ok(REPORT())
    click(Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('다시 불러오기')))
    await settle()
    expect(metric('예약')).toBeDefined()
  })
})
