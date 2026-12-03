// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import HomePage from './HomePage.jsx'

// P2-B2a (chagok-frontend#197): S-02 예약 상세 패널의 「최근 12개월 노쇼 n회」 (08 17 customer.noShowCount).
// 1회 이상일 때만 사실만 보이고, 0이거나 필드가 없으면(이전 서버) 그 줄이 없다.

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

const ITEM = {
  reservationId: 4, reservedAt: '2026-11-23T15:00:00', status: 'RESERVED', needsAction: false, version: 0,
  vehicleId: 10, plateNumber: '55차0010', customerId: 10, customerName: '오세훈', phone: '010-0000-0010', purposeSummary: '배터리',
}
const panelWith = (customerExtra) => ({
  reservation: { reservationId: 4, reservedAt: '2026-11-23T15:00:00', status: 'RESERVED', needsAction: false, version: 0, purpose: { items: [], other: false, memo: null } },
  customer: { customerId: 10, name: '오세훈', phone: '010-0000-0010', consent: true, ...customerExtra },
  vehicle: { vehicleId: 10, plateNumber: '55차0010', model: '쏘나타', modelYear: 2018, latestMileage: 97000 },
  recentVisits: [],
  totalVisitCount: 0,
  itemStatuses: [],
})

let panel

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn((url) => {
    if (url === '/api/me') return Promise.resolve(ok({ staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터' }))
    if (url === '/api/home') return Promise.resolve(ok({ date: '2026-11-23', todayReservationCount: 1, todayContactCount: 0, todayReservations: [ITEM] }))
    if (url.startsWith('/api/reservations?')) return Promise.resolve(ok({ from: 'x', to: 'x', items: [ITEM] }))
    if (url.startsWith('/api/reservations/summary?')) return Promise.resolve(ok({ from: 'x', to: 'x', items: [] }))
    if (url === '/api/reservations/4/panel') return Promise.resolve(ok(panel))
    return Promise.resolve(fail(404, 'NOT_FOUND', '찾을 수 없습니다.'))
  }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openPanel() {
  render(
    <MemoryRouter initialEntries={['/?reservation=4']}>
      <Routes>
        <Route path="/" element={<HomePage />} />
      </Routes>
    </MemoryRouter>,
  )
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
  return document.querySelector('.rsv-panel')
}

describe('S-02 패널 노쇼 횟수 (P2-B2a)', () => {
  it('1회 이상이면 「최근 12개월 노쇼 n회」를 사실만 적어 보인다', async () => {
    panel = panelWith({ noShowCount: 2 })
    const el = await openPanel()
    expect(el.textContent).toContain('최근 12개월 노쇼 2회')
  })

  it('0이면 그 줄을 그리지 않는다', async () => {
    panel = panelWith({ noShowCount: 0 })
    const el = await openPanel()
    expect(el.textContent).not.toContain('노쇼')
  })

  it('필드가 없는 응답(이전 서버)은 0으로 보고 숨긴다', async () => {
    panel = panelWith({})
    const el = await openPanel()
    expect(el).not.toBeNull()
    expect(el.textContent).not.toContain('노쇼')
  })
})
