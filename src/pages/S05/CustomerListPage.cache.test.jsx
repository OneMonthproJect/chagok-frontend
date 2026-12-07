// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import { updateCustomer } from '@/features/customer/api'
import CustomerListPage from './CustomerListPage.jsx'

// 개선가이드 프론트_2 06 아키텍처·협업: 고객 목록(서버 상태)을 TanStack Query 캐시에 둔다.
// 목록 → 고객 상세 → 뒤로 오면 같은 조건이므로 서버에 다시 묻지 않고 목록을 바로 보인다. 쓰기(수정)가 성공한 뒤에는 다시 받는다.

let fetchMock
let navigate
const SLOW_MS = 300 // 서버 응답에 걸리는 시간(가정)

const jsonResponse = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
const KIM = { customerId: 1, name: '김민수', phone: '010-****-0001', consent: true, vehicles: [], lastVisitDate: null, visitCount: 0, hasUpcomingCheck: false }
const list = { success: true, data: { items: [KIM], page: 0, size: 10, totalElements: 1, totalPages: 1, totalAll: 1 }, error: null }

beforeEach(() => {
  fetchMock = vi.fn((url, init) =>
    new Promise((resolve) => setTimeout(() => resolve(jsonResponse(init?.method === 'PATCH' ? { success: true, data: { customerId: 1 }, error: null } : list)), SLOW_MS)),
  )
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function Nav() {
  navigate = useNavigate()
  return null
}

function renderApp() {
  render(
    <MemoryRouter initialEntries={['/customers']}>
      <Routes>
        <Route path="/customers" element={<CustomerListPage />} />
        <Route path="/customers/:id" element={<p data-testid="detail">고객 상세</p>} />
      </Routes>
      <Nav />
    </MemoryRouter>,
  )
}

const wait = (ms) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))
const listCalls = () => fetchMock.mock.calls.filter(([url]) => url.startsWith('/api/customers?')).length
const rowsShown = () => document.querySelectorAll('tbody tr').length

describe('S-05 고객 목록 서버 상태 캐시', () => {
  it('목록 → 상세 → 뒤로: 다시 부르지 않고 목록이 바로 보인다(자리 표시 없음)', async () => {
    renderApp()
    await wait(SLOW_MS + 50)
    expect(listCalls()).toBe(1)
    expect(rowsShown()).toBe(1)

    act(() => navigate('/customers/1'))
    expect(document.querySelector('[data-testid="detail"]')).not.toBeNull()
    act(() => navigate(-1))
    // 뒤로 온 바로 그 순간(응답을 기다리지 않음)에 이미 목록이 있다
    expect(rowsShown()).toBe(1)
    await wait(SLOW_MS + 50)
    expect(listCalls()).toBe(1)
  })

  it('쓰기(고객 수정)가 성공하면 캐시가 오래됨으로 바뀌어, 다음에 목록을 열 때 다시 받는다', async () => {
    renderApp()
    await wait(SLOW_MS + 50)
    act(() => navigate('/customers/1'))
    await act(() => updateCustomer(1, { name: '김민수', phone: '010-0000-0001', consent: true }))
    act(() => navigate(-1))
    expect(rowsShown()).toBe(1) // 이전 목록을 보이면서
    await wait(SLOW_MS + 50)
    expect(listCalls()).toBe(2) // 새로 받는다
  })
})
