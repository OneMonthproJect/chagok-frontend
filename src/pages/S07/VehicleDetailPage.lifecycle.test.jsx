// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import VehicleDetailPage from './VehicleDetailPage.jsx'

// S-07 차량 비활성화·활성화 (P1 #134, F-CUS-10, 09 S-07, 08 8.5 46·47, 06 2장):
// 사장만 버튼, 활성 차량 [비활성화]·비활성 차량 [활성화], 비활성 차량은 [예약]·[방문 기록] 막음,
// 고객이 비활성이라 409 INVALID_STATUS_TRANSITION이면 「고객을 먼저 활성화해 주세요」 + 09 다시 불러오기(09 응답에 고객 상태가 없음, #134 ❓)

let fetchMock
let routes
let me

beforeEach(() => {
  me = { staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터' }
  routes = {}
  fetchMock = vi.fn((path, init) => {
    if (path === '/api/me') return jsonResponse(200, { success: true, data: me, error: null })
    const handler = routes[`${init?.method ?? 'GET'} ${path}`]
    if (!handler) return Promise.reject(new Error(`unexpected ${init?.method} ${path}`))
    return handler()
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const jsonResponse = (status, body) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
const ok = (data) => () => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) => () =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

/** 08 09 JSON 예시 (P1 모양) */
const VEHICLE = {
  vehicleId: 4,
  plateNumber: '78라0004',
  model: 'K5',
  modelYear: 2020,
  latestMileage: 45000,
  active: true,
  version: 0,
  customer: { customerId: 4, name: '최지은', phone: '010-0000-0004', consent: true },
}

function setRoutes(vehicle) {
  routes['GET /api/vehicles/4'] = typeof vehicle === 'function' ? vehicle : ok(vehicle)
  routes['GET /api/vehicles/4/item-status'] = ok({ vehicleId: 4, asOf: '2026-11-24', inputMileage: null, items: [] })
  routes['GET /api/vehicles/4/visits?page=0&size=10'] = ok({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, visitCount: 0 })
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/vehicles/4']}>
      <Routes>
        <Route path="/vehicles/:vehicleId" element={<VehicleDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const headerButton = (text) => Array.from(document.querySelectorAll('.s07__actions button')).find((b) => b.textContent.trim() === text)
const allButtons = (text) => Array.from(document.querySelectorAll('button')).filter((b) => b.textContent.trim() === text)
const dialog = () => document.querySelector('[role="dialog"]')
const dialogButton = (text) => Array.from(dialog().querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const calls = (method, path) => fetchMock.mock.calls.filter(([p, init]) => p === path && (init?.method ?? 'GET') === method)

describe('S-07 차량 비활성화 (P1 #134)', () => {
  it('사장 + 활성 차량: [비활성화], [예약]·[방문 기록]은 그대로 / 정비사에게는 버튼이 없다', async () => {
    setRoutes(VEHICLE)
    renderPage()
    await settle()
    expect(headerButton('비활성화')).toBeDefined()
    expect(headerButton('예약').disabled).toBe(false)
    expect(headerButton('방문 기록').disabled).toBe(false)
    cleanup()

    me = { ...me, role: 'MECHANIC' }
    renderPage()
    await settle()
    expect(headerButton('비활성화')).toBeUndefined()
    expect(headerButton('활성화')).toBeUndefined()
  })

  it('09에 active가 없으면(43~47 이전 서버) 사장에게도 버튼이 없고 [예약]·[방문 기록]은 그대로 — 연결 안 된 버튼 금지', async () => {
    const withoutActive = { ...VEHICLE }
    delete withoutActive.active
    setRoutes(withoutActive)
    renderPage()
    await settle()
    expect(headerButton('비활성화')).toBeUndefined()
    expect(headerButton('활성화')).toBeUndefined()
    expect(headerButton('예약').disabled).toBe(false)
    expect(document.querySelector('.vehicle-header .customer-inactive')).toBeNull()
  })

  it('비활성 차량: [활성화], 「비활성」 꼬리표, [예약]·[방문 기록]·이력 없음의 [방문 기록]을 막고 안내 (09 S-07)', async () => {
    setRoutes({ ...VEHICLE, active: false })
    renderPage()
    await settle()
    expect(headerButton('활성화')).toBeDefined()
    expect(headerButton('비활성화')).toBeUndefined()
    expect(document.querySelector('.vehicle-header .customer-inactive').textContent).toBe('비활성')
    expect(headerButton('예약').disabled).toBe(true)
    expect(headerButton('방문 기록').disabled).toBe(true)
    expect(allButtons('방문 기록')).toHaveLength(1) // 이력 없음 영역의 [방문 기록]은 그리지 않는다
    expect(document.body.textContent).toContain('비활성 차량은 예약·방문 기록을 할 수 없습니다.')
  })

  it('[비활성화] → 확인 → 46 한 번 → 09 다시 불러와 [활성화]·완료 안내', async () => {
    let active = true
    setRoutes(() => ok({ ...VEHICLE, active })())
    routes['POST /api/vehicles/4/deactivate'] = () => {
      active = false
      return ok({ vehicleId: 4, active: false })()
    }
    renderPage()
    await settle()
    click(headerButton('비활성화'))
    await settle()
    expect(dialog().textContent).toContain('이 차량을 비활성화할까요?')
    expect(dialog().textContent).toContain('78라0004 차량')
    click(dialogButton('비활성화'))
    await settle()
    await settle()
    expect(calls('POST', '/api/vehicles/4/deactivate')).toHaveLength(1)
    expect(calls('GET', '/api/vehicles/4')).toHaveLength(2)
    expect(document.body.textContent).toContain('차량을 비활성화했습니다.')
    expect(headerButton('활성화')).toBeDefined()
  })

  it('[활성화] 409 INVALID_STATUS_TRANSITION(고객이 비활성): 「고객을 먼저 활성화해 주세요」 + 09 다시 불러오기, 다시 보내지 않음', async () => {
    setRoutes({ ...VEHICLE, active: false })
    routes['POST /api/vehicles/4/activate'] = fail(409, 'INVALID_STATUS_TRANSITION', '지금 상태에서는 할 수 없는 변경입니다.')
    renderPage()
    await settle()
    click(headerButton('활성화'))
    await settle()
    click(dialogButton('활성화'))
    await settle()
    await settle()
    const alert = document.querySelector('.error-notice--warn')
    expect(alert.textContent).toContain('고객을 먼저 활성화해 주세요.')
    expect(calls('POST', '/api/vehicles/4/activate')).toHaveLength(1)
    expect(calls('GET', '/api/vehicles/4')).toHaveLength(2)
  })
})
