// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import HomePage from './HomePage.jsx'

// chagok-frontend#144: S-02 기본은 패널 닫힘(캘린더 전체 너비), [오늘 예약] 목록과 예약 상세가 같은 패널 칸을 쓴다.
// 목록 → 상세로 바꿔도 칸(DOM)이 그대로이고, 닫으면 칸이 사라져 캘린더가 전체 너비로 돌아간다. URL 쿼리(list·reservation)는 그대로.
// 크기·위치(그리드·sticky)는 jsdom이 계산하지 않으므로 브라우저 검증(PR 본문)으로 본다.

let fetchMock
let location

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

const ITEM = {
  reservationId: 4, reservedAt: '2026-11-23T15:00:00', status: 'RESERVED', needsAction: false, version: 0,
  vehicleId: 10, plateNumber: '55차0010', customerId: 10, customerName: '오세훈', phone: '010-0000-0010', purposeSummary: '배터리',
}
const PANEL = {
  reservation: { reservationId: 4, reservedAt: '2026-11-23T15:00:00', status: 'RESERVED', needsAction: false, version: 0, purpose: { items: [], other: false, memo: null } },
  customer: { customerId: 10, name: '오세훈', phone: '010-0000-0010', consent: true },
  vehicle: { vehicleId: 10, plateNumber: '55차0010', model: '쏘나타', modelYear: 2018, latestMileage: 97000 },
  recentVisits: [],
  totalVisitCount: 0,
  itemStatuses: [],
}

beforeEach(() => {
  fetchMock = vi.fn((url) => {
    if (url === '/api/me') return Promise.resolve(ok({ staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터' }))
    if (url === '/api/home') return Promise.resolve(ok({ date: '2026-11-23', todayReservationCount: 1, todayContactCount: 0, todayReservations: [ITEM] }))
    if (url.startsWith('/api/reservations?')) return Promise.resolve(ok({ from: 'x', to: 'x', items: [ITEM] }))
    if (url.startsWith('/api/reservations/summary?')) return Promise.resolve(ok({ from: 'x', to: 'x', items: [] }))
    if (url === '/api/reservations/4/panel') return Promise.resolve(ok(PANEL))
    return Promise.resolve(fail(404, 'NOT_FOUND', '찾을 수 없습니다.'))
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function LocationProbe() {
  location = useLocation()
  return null
}

async function renderAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<HomePage />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}

const slot = () => document.querySelector('.home-layout > .home-panel-slot')
const homePage = () => document.querySelector('.home-page')

describe('S-02 공통 패널 칸 (#144)', () => {
  it('처음 들어오면 패널이 닫혀 있고 패널 칸이 없다(캘린더 전체 너비)', async () => {
    await renderAt('/')
    expect(slot()).toBeNull()
    expect(document.querySelector('.rsv-panel')).toBeNull()
    expect(homePage().classList.contains('has-panel')).toBe(false)
    // 요약 줄(요약 카드 + 고객 집계)은 패널과 같은 그리드에 있다(요약 높이를 가정하지 않는 sticky 정렬, #144 후속)
    expect(document.querySelector('.home-layout > .home-summary-row > .summary-cards')).not.toBeNull()
    expect(document.querySelector('.home-layout > .home-summary-row > .stats-card--compact')).not.toBeNull()
  })

  it('오늘 예약 목록 → 예약 상세: 같은 칸(DOM)에서 바뀌고, URL은 list가 빠지고 reservation이 들어간다', async () => {
    await renderAt('/?list=today')
    const listSlot = slot()
    expect(listSlot).not.toBeNull()
    expect(listSlot.querySelector('.rsv-panel--list')).not.toBeNull()
    expect(homePage().classList.contains('has-panel')).toBe(true)

    const row = [...listSlot.querySelectorAll('button')].find((b) => b.textContent.includes('55차0010'))
    expect(row).toBeTruthy()
    click(row)
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    expect(slot()).toBe(listSlot) // 칸은 그대로, 내용만 바뀐다
    expect(listSlot.querySelector('.rsv-panel--list')).toBeNull()
    expect(listSlot.querySelectorAll('.rsv-panel')).toHaveLength(1)
    expect(new URLSearchParams(location.search).get('reservation')).toBe('4')
    expect(new URLSearchParams(location.search).get('list')).toBeNull()
  })

  it('닫으면 칸이 사라지고 캘린더가 전체 너비로 돌아간다', async () => {
    await renderAt('/?reservation=4')
    expect(slot().querySelectorAll('.rsv-panel')).toHaveLength(1)
    click(document.querySelector('button[aria-label="예약 상세 닫기"]'))
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(slot()).toBeNull()
    expect(homePage().classList.contains('has-panel')).toBe(false)
    expect(new URLSearchParams(location.search).get('reservation')).toBeNull()
  })
})
