// @vitest-environment jsdom
import { act } from 'react'
import { Outlet, RouterProvider, createMemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import AppLayout from '@/app/AppLayout.jsx'
import UnauthorizedRedirect from '@/app/UnauthorizedRedirect.jsx'
import { clearToken, getToken, setToken } from '@/shared/lib/tokenStore'
import { useMe } from '@/features/auth/useMe'

// #133 R8: 03(GET /api/me)은 앱 틀(AppLayout)의 MeProvider가 한 번 불러 머리·메뉴·화면이 나눠 쓴다(STARTER 07 2장).
// 예전: 첫 진입 때 틀 1 + 머리 1 + 화면 1, 화면을 옮길 때마다 화면이 1번 더. 지금: 첫 진입 1번, 화면 이동 0번.
// 로그아웃(앱 틀을 벗어남) → 다른 계정 로그인이면 새로 불러 이전 사용자 값이 남지 않는다.

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ME = (name, role) => ({ staffId: 1, name, role, shopId: 1, shopName: '차곡카센터', passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null })
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))

function Page({ id }) {
  const { me } = useMe()
  return <p data-testid={id}>{me ? `${me.name}·${me.role}` : '-'}</p>
}

let fetchMock
let meBody
let meStatus
beforeEach(() => {
  meBody = ME('박사장', 'OWNER')
  meStatus = 200
  setToken('token-a')
  fetchMock = vi.fn((url) => {
    if (url === '/api/me') {
      if (meStatus === 200) return Promise.resolve(json(200, { success: true, data: meBody, error: null }))
      const code = meStatus === 401 ? 'AUTH_REQUIRED' : 'INTERNAL_ERROR'
      return Promise.resolve(json(meStatus, { success: false, data: null, error: { code, message: '오류', fieldErrors: [], details: null } }))
    }
    if (url === '/api/home') return Promise.resolve(json(200, { success: true, data: { date: '2026-12-02', todayReservationCount: 0, todayContactCount: 0, todayReservations: [] }, error: null }))
    return Promise.resolve(json(404, { success: false, data: null, error: { code: 'NOT_FOUND', message: '없음', fieldErrors: [], details: null } }))
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  clearToken()
  vi.unstubAllGlobals()
})

const meCalls = () => fetchMock.mock.calls.filter(([url]) => url === '/api/me').length
const text = (id) => document.querySelector(`[data-testid="${id}"]`)?.textContent

function renderApp(path = '/') {
  // App.jsx와 같은 모양: Root(UnauthorizedRedirect + Outlet) 아래 공개 S-01과 앱 틀
  const router = createMemoryRouter(
    [
      {
        element: (
          <>
            <UnauthorizedRedirect />
            <Outlet />
          </>
        ),
        children: [
          { path: '/login', element: <p data-testid="login">login</p> },
          {
            element: <AppLayout />,
            children: [
              { path: '/', element: <Page id="home" /> },
              { path: '/customers', element: <Page id="customers" /> },
              { path: '/targets', element: <Page id="targets" /> },
            ],
          },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('AppLayout 03 공유 (#133 R8)', () => {
  it('첫 진입은 1번, 화면을 옮겨도 다시 부르지 않고 같은 값을 쓴다 (머리·메뉴·화면)', async () => {
    const router = renderApp('/')
    await settle()
    expect(meCalls()).toBe(1)
    expect(text('home')).toBe('박사장·OWNER')
    expect(document.body.textContent).toContain('박사장') // 머리(AppHeader)
    expect(document.querySelector('a[href="/settings"]')).not.toBeNull() // 역할별 메뉴(사장만 S-09)도 같은 값으로 판단

    await act(() => router.navigate('/customers'))
    await act(() => router.navigate('/targets'))
    await settle()
    expect(text('targets')).toBe('박사장·OWNER')
    expect(meCalls()).toBe(1)
  })

  it('로그아웃(앱 틀을 벗어남) → 다른 계정 로그인이면 새로 불러 이전 사용자 값이 남지 않는다', async () => {
    const router = renderApp('/')
    await settle()
    expect(text('home')).toBe('박사장·OWNER')

    // 로그아웃은 머리(AppHeader)의 [로그아웃] 버튼으로 — 토큰을 지우고 S-01로
    click(Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('로그아웃')))
    await settle()
    expect(text('login')).toBe('login')
    expect(getToken()).toBeNull()
    setToken('token-b')
    meBody = ME('김정비', 'MECHANIC')
    await act(() => router.navigate('/'))
    await settle()
    expect(text('home')).toBe('김정비·MECHANIC')
    expect(document.querySelector('a[href="/settings"]')).toBeNull() // 정비사 — 앞 계정(사장)의 메뉴가 남지 않음
    expect(meCalls()).toBe(2)
  })

  it('03 실패(500): 머리·화면은 값 없이 계속 쓸 수 있고, 화면을 옮겨도 다시 부르지 않는다(POL-125 — 앱 틀이 다시 그려질 때 새로 부름)', async () => {
    meStatus = 500
    const router = renderApp('/')
    await settle()
    expect(text('home')).toBe('-')
    expect(meCalls()).toBe(1)
    meStatus = 200
    await act(() => router.navigate('/customers'))
    await settle()
    expect(text('customers')).toBe('-') // 예전에는 화면마다 다시 불러 복구됐다 — PR 「단순화 기록」
    expect(meCalls()).toBe(1)
  })

  it('03이 401이면 client가 토큰을 지우고 S-01로 보낸다(만료) — 공유 값은 앱 틀과 함께 버려진다', async () => {
    meStatus = 401
    renderApp('/customers')
    await settle()
    await settle()
    expect(text('login')).toBe('login')
    expect(getToken()).toBeNull()
  })
})
