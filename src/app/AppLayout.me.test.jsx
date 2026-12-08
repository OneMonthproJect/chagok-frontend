// @vitest-environment jsdom
import { act } from 'react'
import { Outlet, RouterProvider, createMemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import AppLayout from '@/app/AppLayout.jsx'
import { PREFETCH_DELAY_MS } from '@/app/usePrefetchHeavyScreens'
import RequireAuth from '@/app/RequireAuth.jsx'
import UnauthorizedRedirect from '@/app/UnauthorizedRedirect.jsx'
import { clearToken, getToken, setToken } from '@/shared/lib/tokenStore'
import { useMe } from '@/features/auth/useMe'

// #133 R8: 03(GET /api/me)은 한 번 불러 MeProvider로 머리·메뉴·화면이 나눠 쓴다(STARTER 07 2장). 앱에서는 로그인 가드가 부른 값(07-1 B안).
// 예전: 첫 진입 때 틀 1 + 머리 1 + 화면 1, 화면을 옮길 때마다 화면이 1번 더. 지금: 첫 진입 1번, 화면 이동 0번.
// 로그아웃(앱 틀을 벗어남) → 다른 계정 로그인이면 새로 불러 이전 사용자 값이 남지 않는다.
// 07-1 B안(chagok-docs#315 ⑤): 로그인 가드(RequireAuth)가 단계 확인에 받은 03 값을 넘겨 새로 고침당 03은 1번(예전 가드 1 + 틀 1 = 2번).
//   03이 실패하면 가드가 보호 화면 대신 오류 + [다시 불러오기]를 그린다(RequireAuth.test.jsx).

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
  // App.jsx와 같은 모양: Root(UnauthorizedRedirect + Outlet) 아래 공개 S-01과 로그인 가드 → 앱 틀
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
            element: <RequireAuth />,
            children: [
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
      },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('AppLayout 03 공유 (#133 R8)', () => {
  it('첫 진입(새로 고침)은 가드·머리·메뉴·화면 합쳐 1번, 화면을 옮겨도 다시 부르지 않고 같은 값을 쓴다 (07-1 B안)', async () => {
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

  it('틀이 뜬 뒤 무거운 화면을 미리 부른다: 사장은 14·57·58, 정비사는 14만 (usePrefetchHeavyScreens가 me.role을 받는다)', async () => {
    const heavy = () => fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith('/api/targets') || url.startsWith('/api/insights')).sort()
    renderApp('/')
    await settle()
    expect(heavy()).toEqual([])
    await act(() => new Promise((resolve) => setTimeout(resolve, PREFETCH_DELAY_MS + 100)))
    expect(heavy()).toEqual(['/api/insights/briefing', '/api/insights/report', '/api/targets'])

    cleanup()
    fetchMock.mockClear()
    meBody = ME('김정비', 'MECHANIC')
    renderApp('/')
    await settle()
    await act(() => new Promise((resolve) => setTimeout(resolve, PREFETCH_DELAY_MS + 100)))
    expect(heavy()).toEqual(['/api/targets'])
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

  it('(07-1 B안) 03 실패(500): 앱 틀·화면 대신 가드의 오류 안내, 자동으로 다시 부르지 않고 [다시 불러오기]로 복구한다(POL-125)', async () => {
    meStatus = 500
    renderApp('/customers')
    await settle()
    await settle()
    expect(text('customers')).toBeUndefined()
    expect(document.querySelector('h1')?.textContent).toBe('계정 정보를 불러오지 못했습니다.')
    expect(meCalls()).toBe(1)

    meStatus = 200
    await act(async () => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === '다시 불러오기').click())
    await settle()
    expect(text('customers')).toBe('박사장·OWNER')
    expect(meCalls()).toBe(2) // 다시 불러오기 1번만 — 앱 틀은 가드 값을 써서 더 부르지 않음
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
