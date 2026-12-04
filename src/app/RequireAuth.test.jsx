// @vitest-environment jsdom
import { act } from 'react'
import { Outlet, RouterProvider, createMemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import RequireAuth from '@/app/RequireAuth.jsx'
import { PATHS } from '@/app/paths'
import { clearToken, setToken } from '@/shared/lib/tokenStore'

// chagok-frontend#132: 로그인 가드 배선 (F-AUTH-01, D-68). App.jsx와 같은 모양(공개 라우트 + RequireAuth 자식)을 메모리 라우터로 그린다.
// chagok-frontend#128 (P1): 단계 가드 — 토큰이 있으면 03을 불러 남은 단계가 있으면 S-01로 (09 S-01, 08 0.6). 03은 가짜 fetch로 준다.
// 순수 함수 쪽은 unauthorizedState.test.ts·features/auth 테스트가 본다.
// LIMIT: 라우트 트리는 App.jsx의 사본(c1dbc0d 기준, Root·AppLayout·NotFound 층은 뺌). App.jsx 배선이 바뀌면 함께 고친다.

function LoginProbe() {
  const location = useLocation()
  return <pre data-testid="login">{JSON.stringify(location.state ?? null)}</pre>
}

function PageProbe() {
  const location = useLocation()
  return <p data-testid="page">{location.pathname + location.search}</p>
}

function renderAt(path) {
  const router = createMemoryRouter(
    [
      {
        element: <Outlet />,
        children: [
          { path: PATHS.LOGIN, element: <LoginProbe /> },
          {
            element: <RequireAuth />,
            children: [
              { path: PATHS.HOME, element: <PageProbe /> },
              { path: PATHS.CUSTOMERS, element: <PageProbe /> },
              { path: PATHS.VEHICLE_DETAIL, element: <PageProbe /> },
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

const byTestId = (id) => document.querySelector(`[data-testid="${id}"]`)
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
// 08 03 예시 모양 (시험용 가상 값)
const me = (p1) => ({
  staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터',
  passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null, ...p1,
})
const meResponse = (p1) => json(200, { success: true, data: me(p1), error: null })
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))

let fetchMock

beforeEach(() => {
  clearToken()
  fetchMock = vi.fn(() => Promise.resolve(meResponse()))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  clearToken()
  vi.unstubAllGlobals()
})

describe('RequireAuth', () => {
  it('토큰이 없으면 로그인 화면으로 바꿔 보내고(replace), from = 원래 경로 + 쿼리. 03은 부르지 않는다', () => {
    const router = renderAt('/vehicles/3?tab=history')
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(router.state.historyAction).toBe('REPLACE')
    expect(JSON.parse(byTestId('login').textContent)).toEqual({ from: '/vehicles/3?tab=history' })
    expect(byTestId('page')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('토큰이 있고 03에 남은 단계가 없으면 그 화면을 그린다 (03 응답 전에는 그리지 않음)', async () => {
    setToken('valid-token')
    const router = renderAt('/vehicles/3')
    expect(byTestId('page')).toBeNull() // 03 기다리는 중
    await settle()
    expect(router.state.location.pathname).toBe('/vehicles/3')
    expect(byTestId('page').textContent).toBe('/vehicles/3')
    expect(byTestId('login')).toBeNull()
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/me'])
  })

  it.each([
    ['비밀번호 변경', { passwordChangeRequired: true, termsAgreementRequired: true, termsVersion: '2026-11-23' }],
    ['약관 동의', { termsAgreementRequired: true, termsVersion: '2026-11-23' }],
    ['(P2-E1) 사업장정보 확인', { shopProfileRequired: true }],
  ])('(P1) 03에 %s 단계가 남았으면 주소를 직접 열어도 S-01로(replace, from 없음) — 업무 화면은 잠깐도 그리지 않는다', async (_, p1) => {
    setToken('step-token')
    fetchMock.mockImplementation(() => Promise.resolve(meResponse(p1)))
    const router = renderAt('/customers?q=kim')
    expect(byTestId('page')).toBeNull()
    await settle()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(router.state.historyAction).toBe('REPLACE')
    expect(JSON.parse(byTestId('login').textContent)).toBeNull()
    expect(byTestId('page')).toBeNull()
  })

  it('(P1) P1 필드가 없는 03(서버 #151 전)은 단계 없음 — P0 동작 그대로', async () => {
    setToken('valid-token')
    fetchMock.mockImplementation(() => Promise.resolve(json(200, {
      success: true, data: { staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터' }, error: null,
    })))
    renderAt(PATHS.HOME)
    await settle()
    expect(byTestId('page').textContent).toBe('/')
  })

  it('(P1) 03이 500이면 화면을 그대로 그린다 — 막는 것은 서버(08 0.6), 자동 재시도 없음', async () => {
    setToken('valid-token')
    fetchMock.mockImplementation(() => Promise.resolve(json(500, { success: false, data: null, error: { code: 'INTERNAL_ERROR', message: '오류', fieldErrors: [], details: null } })))
    renderAt('/customers')
    await settle()
    expect(byTestId('page').textContent).toBe('/customers')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('(P1) 앱 안에서 화면을 옮길 때는 03을 다시 부르지 않는다 (가드는 화면 묶음 밖에서 한 번)', async () => {
    setToken('valid-token')
    const router = renderAt(PATHS.HOME)
    await settle()
    await act(() => router.navigate('/customers'))
    await act(() => router.navigate('/vehicles/3'))
    await settle()
    expect(byTestId('page').textContent).toBe('/vehicles/3')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('다른 탭에서 토큰이 지워진 뒤 화면을 옮기면 보호 화면을 그리지 않고 S-01로 (D-90, 가드가 저장소를 다시 읽음)', async () => {
    setToken('token-a')
    const router = renderAt(PATHS.HOME)
    await settle()
    localStorage.removeItem('chagok.accessToken') // 다른 탭의 로그아웃. 이 탭의 storage 이벤트 처리는 UnauthorizedRedirect.test.jsx

    await act(() => router.navigate('/customers'))

    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(byTestId('page')).toBeNull()
  })
})
