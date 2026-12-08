// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import { todaySeoul } from '@/shared/lib/date'
import AppLayout from '@/app/AppLayout.jsx'

// 앱 틀의 공유 홈 요약(08 04)·메뉴 건수·[+ 예약 등록] (#144 후속).
// 화면(pages)은 빈 자리로 바꿔 04 호출 수만 본다 — S-02가 공유 요약을 쓰는지는 HomePage.test가 본다.

let location
let homeResponse
let fetchMock

const ok = (data) => new Response(JSON.stringify({ success: true, data, error: null }), { status: 200, headers: { 'Content-Type': 'application/json' } })
const fail = (status) =>
  new Response(JSON.stringify({ success: false, data: null, error: { code: 'INTERNAL_ERROR', message: '일시적인 오류가 발생했습니다.', fieldErrors: [], details: null } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const home = (overrides = {}) => ({ date: todaySeoul(), todayReservationCount: 3, todayContactCount: 5, todayReservations: [], ...overrides })

beforeEach(() => {
  homeResponse = () => ok(home())
  fetchMock = vi.fn((url) => {
    if (url === '/api/me') return Promise.resolve(ok({ staffId: 2, name: '김정비', role: 'MECHANIC', shopId: 1, shopName: '차곡카센터' }))
    if (url === '/api/home') return Promise.resolve(homeResponse())
    return Promise.resolve(fail(404))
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

function renderApp(entry = '/') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<p>S-02</p>} />
          <Route path="/targets" element={<p>S-04</p>} />
          <Route path="/customers" element={<p>S-05</p>} />
        </Route>
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const homeCalls = () => fetchMock.mock.calls.filter(([url]) => url === '/api/home').length
const go = async (path) => {
  click(document.querySelector(`nav[aria-label="주 메뉴"] a[href="${path}"]`))
  await settle()
}
const countOf = (path) => document.querySelector(`nav[aria-label="주 메뉴"] a[href="${path}"] .menu-count`)?.textContent ?? null

describe('AppLayout 공유 홈 요약·메뉴 건수 (#144 후속)', () => {
  it('처음 한 번 부르고 건수를 보인다. 홈·재점검 대상에 들어올 때만 다시 부른다', async () => {
    renderApp('/')
    await settle()
    expect(homeCalls()).toBe(1)
    expect(countOf('/')).toBe('3')
    expect(countOf('/targets')).toBe('5')

    await go('/customers')
    expect(homeCalls()).toBe(1) // 같은 숫자를 보이지 않는 화면은 부르지 않는다
    await go('/targets')
    expect(homeCalls()).toBe(2)
    await go('/')
    expect(homeCalls()).toBe(3)
  })

  it('날짜가 바뀐 응답이면 다른 화면으로 옮길 때도 다시 부른다', async () => {
    homeResponse = () => ok(home({ date: '2000-01-01' }))
    renderApp('/')
    await settle()
    await go('/customers')
    expect(homeCalls()).toBe(2)
  })

  it('0건·실패면 숫자를 두지 않고, 실패를 자동으로 다시 부르지 않는다 (POL-125)', async () => {
    homeResponse = () => ok(home({ todayReservationCount: 0, todayContactCount: 0 }))
    renderApp('/')
    await settle()
    expect(countOf('/')).toBeNull()
    expect(countOf('/targets')).toBeNull()

    cleanup()
    fetchMock.mockClear()
    homeResponse = () => fail(500)
    renderApp('/customers')
    await settle()
    await settle()
    expect(countOf('/')).toBeNull()
    expect(homeCalls()).toBe(1)
  })
})

describe('AppLayout [+ 예약 등록] (#144 후속)', () => {
  it('다른 화면에서 누르면 홈으로 옮기며 M-02 요청(location.state)을 넘긴다', async () => {
    renderApp('/customers')
    await settle()
    click(document.querySelector('.sidebar-cta, .top-bar__cta'))
    await settle()
    expect(location.pathname).toBe('/')
    expect(location.state).toEqual({ openCreate: true })
  })

  it('홈에서 누르면 보던 쿼리를 그대로 두고 같은 자리에서 요청한다', async () => {
    renderApp('/?view=month&date=2030-03-10')
    await settle()
    click(document.querySelector('.sidebar-cta, .top-bar__cta'))
    await settle()
    expect(location.pathname).toBe('/')
    expect(location.search).toBe('?view=month&date=2030-03-10')
    expect(location.state).toEqual({ openCreate: true })
  })
})

describe('AppLayout 본문 바로가기 (개선가이드 프론트_2 05 접근성)', () => {
  it('첫 초점 요소는 「본문 바로가기」이고 본문(main#main-content)을 가리킨다. 본문은 Tab 순서에 들어가지 않는다', async () => {
    renderApp('/')
    await settle()
    const focusables = document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')
    const first = focusables[0]
    expect(first.textContent).toBe('본문 바로가기')
    expect(first.getAttribute('href')).toBe('#main-content')
    const main = document.getElementById('main-content')
    expect(main.tagName).toBe('MAIN')
    expect(main.getAttribute('tabindex')).toBe('-1')
  })
})
