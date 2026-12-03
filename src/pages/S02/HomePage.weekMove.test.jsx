// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import HomePage from './HomePage.jsx'

// S-02 주 보기 드래그 이동 (P2-B2b, #198) 페이지 연결: 카드를 칸에 놓기 → 확인 → 08 19(version·reservedAt만)
// → 성공이면 주 목록(15)과 열린 상세 패널(17)을 다시 부른다. 409 동시 수정이면 다시 부르기만 하고 대화상자에 안내.

let fetchMock
let patch

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

const LIST_ITEM = {
  reservationId: 4, reservedAt: '2026-12-04T10:00:00', status: 'RESERVED', needsAction: false, version: 2,
  vehicleId: 10, plateNumber: '55차0010', customerId: 10, customerName: '오세훈', phone: '010-0000-0010', purposeSummary: '배터리',
}
const PANEL = {
  reservation: { reservationId: 4, reservedAt: '2026-12-04T10:00:00', status: 'RESERVED', needsAction: false, version: 2, purpose: { items: [], other: false, memo: null } },
  customer: { customerId: 10, name: '오세훈', phone: '010-0000-0010', consent: true },
  vehicle: { vehicleId: 10, plateNumber: '55차0010', model: '쏘나타', modelYear: 2018, latestMileage: 97000 },
  recentVisits: [],
  totalVisitCount: 0,
  itemStatuses: [],
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-03T01:10:00Z')) // 서울 12-03(목) 10:10
  patch = () => ok({ reservationId: 4, status: 'RESERVED', reservedAt: '2026-12-05T14:30:00', vehicleId: 10, version: 3 })
  fetchMock = vi.fn((url, init) => {
    if (url === '/api/me') return Promise.resolve(ok({ staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터' }))
    if (url === '/api/reservations/4' && init?.method === 'PATCH') return Promise.resolve(patch())
    if (url.startsWith('/api/reservations?')) return Promise.resolve(ok({ from: 'x', to: 'x', items: [LIST_ITEM] }))
    if (url === '/api/reservations/4/panel') return Promise.resolve(ok(PANEL))
    if (url.startsWith('/api/stats/customers?')) return Promise.resolve(ok({ newCustomers: 0, returningCustomers: 0 }))
    return Promise.resolve(fail(404, 'NOT_FOUND', '찾을 수 없습니다.'))
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const calls = (match) => fetchMock.mock.calls.filter(([url, init]) => match(url, init))
const listCalls = () => calls((url) => url.startsWith('/api/reservations?'))
const panelCalls = () => calls((url) => url === '/api/reservations/4/panel')
const patchCalls = () => calls((url, init) => url === '/api/reservations/4' && init?.method === 'PATCH')
const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)

function fire(type, element) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', { value: { setData: () => {}, effectAllowed: '', dropEffect: '' } })
  act(() => {
    element.dispatchEvent(event)
  })
}
function cellAt(date, slot) {
  const heads = Array.from(document.querySelectorAll('.wcal thead th'))
  const row = Array.from(document.querySelectorAll('.wcal tbody tr')).find((tr) => tr.querySelector('th').textContent === slot)
  return row.children[heads.findIndex((th) => th.dataset.date === date)]
}

async function dragToSaturday() {
  render(
    <MemoryRouter initialEntries={['/?reservation=4']}>
      <Routes>
        <Route path="/" element={<HomePage />} />
      </Routes>
    </MemoryRouter>,
  )
  await settle()
  await settle()
  fire('dragstart', document.querySelector('.wcal [data-reservation-id="4"]').closest('li'))
  fire('drop', cellAt('2026-12-05', '14:30'))
  await settle()
}

describe('HomePage 주 보기 드래그 이동', () => {
  it('놓으면 확인 대화상자, [옮기기]면 19에 version·reservedAt만 보내고 주 목록·열린 패널을 다시 부른다', async () => {
    await dragToSaturday()
    expect(document.querySelector('.modal').textContent).toContain('12월 5일 (토) 14:30')
    const lists = listCalls().length
    const panels = panelCalls().length
    click(button('옮기기'))
    await settle()
    await settle()
    expect(patchCalls()).toHaveLength(1)
    expect(JSON.parse(patchCalls()[0][1].body)).toEqual({ version: 2, reservedAt: '2026-12-05T14:30:00' })
    expect(listCalls().length).toBeGreaterThan(lists)
    expect(panelCalls().length).toBeGreaterThan(panels)
    expect(document.querySelector('.modal')).toBeNull()
  })

  it('[돌아가기]면 요청하지 않는다', async () => {
    await dragToSaturday()
    click(button('돌아가기'))
    await settle()
    expect(patchCalls()).toHaveLength(0)
    expect(document.querySelector('.modal')).toBeNull()
  })

  it('409 동시 수정이면 주 목록·패널을 다시 부르고 대화상자에 안내를 남긴다(자동 재전송 없음)', async () => {
    patch = () => fail(409, 'CONCURRENT_MODIFICATION', '다른 직원이 먼저 수정했습니다.')
    await dragToSaturday()
    const lists = listCalls().length
    const panels = panelCalls().length
    click(button('옮기기'))
    await settle()
    await settle()
    expect(patchCalls()).toHaveLength(1)
    expect(listCalls().length).toBeGreaterThan(lists)
    expect(panelCalls().length).toBeGreaterThan(panels)
    expect(document.querySelector('.modal').textContent).toContain('다른 직원이 먼저 수정했습니다.')
    expect(button('옮기기')).toBeUndefined()
  })
})
