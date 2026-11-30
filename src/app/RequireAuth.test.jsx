// @vitest-environment jsdom
import { Outlet, RouterProvider, createMemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import RequireAuth from '@/app/RequireAuth.jsx'
import { PATHS } from '@/app/paths'
import { clearToken, setToken } from '@/shared/lib/tokenStore'

// chagok-frontend#132: 로그인 가드 배선 (F-AUTH-01, D-68). App.jsx와 같은 모양(공개 라우트 + RequireAuth 자식)을 메모리 라우터로 그린다.
// 가드 코드는 바꾸지 않는다. 순수 함수 쪽은 unauthorizedState.test.ts·features/auth 테스트가 본다.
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

beforeEach(() => clearToken())
afterEach(() => {
  cleanup()
  clearToken()
})

describe('RequireAuth', () => {
  it('토큰이 없으면 로그인 화면으로 바꿔 보내고(replace), from = 원래 경로 + 쿼리', () => {
    const router = renderAt('/vehicles/3?tab=history')
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(router.state.historyAction).toBe('REPLACE')
    expect(JSON.parse(byTestId('login').textContent)).toEqual({ from: '/vehicles/3?tab=history' })
    expect(byTestId('page')).toBeNull()
  })

  it('토큰이 있으면 그 화면을 그린다', () => {
    setToken('valid-token')
    const router = renderAt('/vehicles/3')
    expect(router.state.location.pathname).toBe('/vehicles/3')
    expect(byTestId('page').textContent).toBe('/vehicles/3')
    expect(byTestId('login')).toBeNull()
  })
})
