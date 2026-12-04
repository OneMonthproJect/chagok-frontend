// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import CustomerDetailPage from './CustomerDetailPage.jsx'

// S-06 비활성화·활성화·삭제 (P1 #134, F-CUS-10, 09 S-06, 08 8.5 43~45, 06 2장):
// 사장만 버튼, 상태별 버튼 종류, 확인 대화상자를 거쳐 요청 한 번, 성공·409 뒤 07 다시 불러오기, 삭제 성공 → S-05, 비활성 고객은 차량 추가 막음

let fetchMock
let location
/** "METHOD 경로" → 응답 함수 (부를 때마다 새 Response) */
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

/** 08 07 JSON 예시 (P1 모양) */
const OH = {
  customerId: 10,
  name: '오세훈',
  phone: '010-0000-0010',
  consent: true,
  version: 0,
  status: 'ACTIVE',
  lastVisitDate: '2026-03-02',
  visitCount: 3,
  hasUpcomingCheck: true,
  vehicles: [
    { vehicleId: 10, plateNumber: '55차0010', model: '쏘나타', modelYear: 2018, latestMileage: 97000, active: true, dueCount: 0, soonCount: 1 },
    { vehicleId: 11, plateNumber: '66카0011', model: 'K3', modelYear: null, latestMileage: null, active: true, dueCount: 0, soonCount: 0 },
  ],
}

function LocationProbe() {
  location = useLocation()
  return null
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/customers/10', state: { listSearch: '?q=%EC%98%A4' } }]}>
      <Routes>
        <Route path="/customers/:customerId" element={<CustomerDetailPage />} />
        <Route path="/customers" element={<p>S-05</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const dialog = () => document.querySelector('[role="dialog"]')
const dialogButton = (text) => Array.from(dialog().querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const calls = (method, path) => fetchMock.mock.calls.filter(([p, init]) => p === path && (init?.method ?? 'GET') === method)

describe('S-06 비활성화·삭제 (P1 #134)', () => {
  it('사장 + 활성 고객: [비활성화]·[삭제], 정비사에게는 버튼이 없다 (06 2장)', async () => {
    routes['GET /api/customers/10'] = ok(OH)
    renderPage()
    await settle()
    expect(button('비활성화')).toBeDefined()
    expect(button('삭제')).toBeDefined()
    expect(button('활성화')).toBeUndefined()
    cleanup()

    me = { ...me, role: 'MECHANIC' }
    renderPage()
    await settle()
    expect(button('비활성화')).toBeUndefined()
    expect(button('삭제')).toBeUndefined()
  })

  it('비활성 고객: [활성화]만, 이름 옆·차량 카드에 「비활성」, [차량 추가] 없음([수정]은 있음) / 익명화 고객: 버튼 없음 — [수정]·[차량 추가]도 없음(09 S-06 💡, chagok-docs#310)', async () => {
    routes['GET /api/customers/10'] = ok({ ...OH, status: 'INACTIVE' })
    renderPage()
    await settle()
    expect(button('활성화')).toBeDefined()
    expect(button('비활성화')).toBeUndefined()
    expect(button('삭제')).toBeUndefined()
    expect(button('차량 추가')).toBeUndefined()
    expect(button('수정')).toBeDefined() // 비활성 고객은 수정할 수 있다(04 K21)
    expect(document.querySelector('.customer-info .customer-inactive').textContent).toBe('비활성')
    expect(document.querySelectorAll('.vehicle-card .customer-inactive')).toHaveLength(2)
    cleanup()

    routes['GET /api/customers/10'] = ok({ ...OH, name: '(삭제된 고객)', phone: '', status: 'ANONYMIZED' })
    renderPage()
    await settle()
    expect(['비활성화', '활성화', '삭제'].map(button)).toEqual([undefined, undefined, undefined])
    // 서버가 22·08을 409로 막으므로 누르면 늘 실패하는 버튼을 두지 않는다(04 F-CUS-10·K21)
    expect(['수정', '차량 추가'].map(button)).toEqual([undefined, undefined])
    expect(document.querySelector('form[aria-label="차량 추가"]')).toBeNull()
  })

  it('[비활성화] → 확인 대화상자([돌아가기]에 초점) → 43 한 번 → 07 다시 불러와 「비활성」, 완료 안내', async () => {
    let status = 'ACTIVE'
    routes['GET /api/customers/10'] = () => ok({ ...OH, status })()
    routes['POST /api/customers/10/deactivate'] = () => {
      status = 'INACTIVE'
      return ok({ customerId: 10, status: 'INACTIVE' })()
    }
    renderPage()
    await settle()
    click(button('비활성화'))
    await settle()
    expect(dialog().textContent).toContain('이 고객을 비활성화할까요?')
    expect(dialog().textContent).toContain('오세훈 고객')
    expect(document.activeElement.textContent.trim()).toBe('돌아가기') // 실수로 Enter를 눌러도 실행되지 않게
    expect(calls('POST', '/api/customers/10/deactivate')).toHaveLength(0) // 확인 전에는 보내지 않는다
    click(dialogButton('돌아가기'))
    await settle()
    expect(dialog()).toBeNull()

    click(button('비활성화'))

    await settle()
    click(dialogButton('비활성화'))
    await settle()
    await settle()
    expect(calls('POST', '/api/customers/10/deactivate')).toHaveLength(1)
    expect(calls('GET', '/api/customers/10')).toHaveLength(2)
    expect(dialog()).toBeNull()
    expect(document.body.textContent).toContain('고객을 비활성화했습니다.')
    expect(button('활성화')).toBeDefined()
  })

  it('[삭제] 409 HAS_HISTORY: 서버 문구(「비활성화를 사용해 주세요」)를 보이고 07을 다시 부른다, 다시 보내지 않는다', async () => {
    routes['GET /api/customers/10'] = ok(OH)
    routes['DELETE /api/customers/10'] = fail(409, 'HAS_HISTORY', '정비 기록·예약·연락 기록이 있어 삭제할 수 없습니다. 비활성화를 사용해 주세요.')
    renderPage()
    await settle()
    click(button('삭제'))
    await settle()
    expect(dialog().textContent).toContain('되돌릴 수 없습니다')
    click(dialogButton('삭제'))
    await settle()
    await settle()
    const alert = document.querySelector('.error-notice--warn')
    expect(alert.textContent).toContain('이력이 있어 삭제할 수 없습니다.')
    expect(alert.textContent).toContain('비활성화를 사용해 주세요.')
    expect(calls('DELETE', '/api/customers/10')).toHaveLength(1)
    expect(calls('GET', '/api/customers/10')).toHaveLength(2)
    expect(location.pathname).toBe('/customers/10')
  })

  it('[삭제] 성공 → 돌아갈 S-05 목록(검색 유지)으로, 완료 안내를 넘긴다', async () => {
    routes['GET /api/customers/10'] = ok({ ...OH, visitCount: 0, vehicles: [] })
    routes['DELETE /api/customers/10'] = ok(null)
    renderPage()
    await settle()
    click(button('삭제'))
    await settle()
    click(dialogButton('삭제'))
    await settle()
    await settle()
    expect(location.pathname).toBe('/customers')
    expect(location.search).toBe('?q=%EC%98%A4')
    expect(location.state).toEqual({ lifecycleNotice: '고객을 삭제했습니다.' })
  })

  it('03이 실패하거나 07에 status가 없으면(43~47 이전 서버) 버튼을 두지 않는다 — 정비사에게 보이면 안 되고, 연결 안 된 버튼 금지', async () => {
    routes['GET /api/customers/10'] = ok(OH)
    fetchMock.mockImplementation((path, init) => {
      if (path === '/api/me') return fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')()
      return routes[`${init?.method ?? 'GET'} ${path}`]()
    })
    renderPage()
    await settle()
    expect(['비활성화', '삭제'].map(button)).toEqual([undefined, undefined])
    cleanup()

    fetchMock.mockImplementation((path, init) =>
      path === '/api/me' ? jsonResponse(200, { success: true, data: me, error: null }) : routes[`${init?.method ?? 'GET'} ${path}`](),
    )
    const withoutStatus = { ...OH }
    delete withoutStatus.status
    routes['GET /api/customers/10'] = ok(withoutStatus)
    renderPage()
    await settle()
    expect(['비활성화', '활성화', '삭제'].map(button)).toEqual([undefined, undefined, undefined])
  })

  it('[확인]을 두 번 눌러도 요청은 한 번 (POL-120)', async () => {
    routes['GET /api/customers/10'] = ok(OH)
    let resolve
    routes['POST /api/customers/10/deactivate'] = () => new Promise((r) => (resolve = r))
    renderPage()
    await settle()
    click(button('비활성화'))
    await settle()
    click(dialogButton('비활성화'))
    click(dialogButton('처리 중…') ?? dialogButton('비활성화'))
    await settle()
    expect(calls('POST', '/api/customers/10/deactivate')).toHaveLength(1)
    resolve(new Response(JSON.stringify({ success: true, data: { customerId: 10, status: 'INACTIVE' }, error: null }), { status: 200 }))
    await settle()
  })

  it('[활성화] 성공 → 07 다시 불러오기 / 고객 409 INVALID_STATUS_TRANSITION은 서버 문구 그대로 / 404는 찾을 수 없음 화면', async () => {
    routes['GET /api/customers/10'] = ok({ ...OH, status: 'INACTIVE' })
    routes['POST /api/customers/10/activate'] = ok({ customerId: 10, status: 'ACTIVE' })
    renderPage()
    await settle()
    click(button('활성화'))
    await settle()
    click(dialogButton('활성화'))
    await settle()
    await settle()
    expect(document.body.textContent).toContain('고객을 활성화했습니다.')
    expect(calls('GET', '/api/customers/10')).toHaveLength(2)

    routes['POST /api/customers/10/activate'] = fail(409, 'INVALID_STATUS_TRANSITION', '지금 상태에서는 할 수 없는 변경입니다.')
    click(button('활성화'))
    await settle()
    click(dialogButton('활성화'))
    await settle()
    await settle()
    const alert = document.querySelector('.error-notice--warn')
    expect(alert.textContent).toContain('고객 상태를 바꿀 수 없습니다.')
    expect(alert.textContent).toContain('지금 상태에서는 할 수 없는 변경입니다.')
    expect(calls('GET', '/api/customers/10')).toHaveLength(3)

    routes['POST /api/customers/10/activate'] = fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
    routes['GET /api/customers/10'] = fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
    click(button('활성화'))
    await settle()
    click(dialogButton('활성화'))
    await settle()
    await settle()
    expect(calls('GET', '/api/customers/10')).toHaveLength(4)
    expect(document.body.textContent).toContain('찾을 수 없습니다')
    expect(button('활성화')).toBeUndefined()
  })

  it('43 409 HAS_ACTIVE_RESERVATION: 안내 + 07 다시 불러오기, 응답 없음은 다시 부르지 않는다 (POL-125)', async () => {
    routes['GET /api/customers/10'] = ok(OH)
    routes['POST /api/customers/10/deactivate'] = fail(409, 'HAS_ACTIVE_RESERVATION', '유효한 예약이 있어 처리할 수 없습니다. 예약을 먼저 정리해 주세요.')
    renderPage()
    await settle()
    click(button('비활성화'))
    await settle()
    click(dialogButton('비활성화'))
    await settle()
    await settle()
    expect(document.body.textContent).toContain('유효한 예약이 있어 비활성화할 수 없습니다.')
    expect(calls('GET', '/api/customers/10')).toHaveLength(2)

    routes['POST /api/customers/10/deactivate'] = () => Promise.reject(new TypeError('Failed to fetch'))
    click(button('비활성화'))
    await settle()
    click(dialogButton('비활성화'))
    await settle()
    await settle()
    expect(document.body.textContent).toContain('처리됐는지 확인하지 못했습니다.')
    expect(calls('GET', '/api/customers/10')).toHaveLength(2)
    expect(calls('POST', '/api/customers/10/deactivate')).toHaveLength(2)
  })
})
