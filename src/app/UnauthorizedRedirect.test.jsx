// @vitest-environment jsdom
import { act } from 'react'
import { Outlet, RouterProvider, createMemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import RequireAuth from '@/app/RequireAuth.jsx'
import UnauthorizedRedirect from '@/app/UnauthorizedRedirect.jsx'
import { PATHS } from '@/app/paths'
import { request } from '@/shared/api/client'
import { clearToken, getToken, setToken } from '@/shared/lib/tokenStore'

// chagok-frontend#132: 401 → 로그인 이동 배선 (05 POL-126, D-68). App.jsx와 같은 모양
// (Root = UnauthorizedRedirect + Outlet, 공개 라우트, RequireAuth 자식)을 메모리 라우터로 그리고,
// 401은 가짜 fetch로 shared/api/client의 request를 실제로 불러 일으킨다. 가드·client 코드는 바꾸지 않는다.
// LIMIT: 라우트 트리는 App.jsx의 사본(c1dbc0d 기준, AppLayout·NotFound 층은 뺌). App.jsx 배선이 바뀌면 함께 고친다.
//        ⑥의 이동 집계(router.subscribe + location.key)는 react-router를 올릴 때 다시 확인한다.

function Root() {
  return (
    <>
      <UnauthorizedRedirect />
      <Outlet />
    </>
  )
}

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
        element: <Root />,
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

const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const errorBody = (code, message) => ({ success: false, data: null, error: { code, message, fieldErrors: [], details: null } })
const loginState = () => JSON.parse(document.querySelector('[data-testid="login"]').textContent)

/** 서버가 이 응답을 주는 요청 하나를 client로 보내고, client가 던진 오류를 돌려준다(가짜 응답이 실제로 처리됐는지 확인용) */
async function callWith(status, body, method = 'GET', path = '/api/home') {
  fetchMock.mockResolvedValueOnce(jsonResponse(status, body))
  let error = null
  await act(async () => {
    await request(method, path, method === 'POST' ? { body: {} } : {}).catch((e) => {
      error = e
    })
  })
  return error
}

let fetchMock

beforeEach(() => {
  clearToken()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  clearToken()
  vi.unstubAllGlobals()
})

describe('UnauthorizedRedirect', () => {
  it('401 AUTH_REQUIRED: 토큰을 지우고 로그인 화면으로 바꿔 보내며 reason expired·from = 그 화면(쿼리 포함)', async () => {
    setToken('expired-token')
    const router = renderAt('/customers?q=kim')
    expect(router.state.location.pathname).toBe(PATHS.CUSTOMERS)

    const error = await callWith(401, errorBody('AUTH_REQUIRED', '로그인이 필요합니다.'))

    expect(error?.code).toBe('AUTH_REQUIRED')
    expect(getToken()).toBeNull()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(router.state.historyAction).toBe('REPLACE')
    expect(loginState()).toEqual({ reason: 'expired', from: '/customers?q=kim' })
  })

  it('로그인 화면에서 난 401 AUTH_REQUIRED는 from 없이 reason만', async () => {
    const router = renderAt(PATHS.LOGIN)

    await callWith(401, errorBody('AUTH_REQUIRED', '로그인이 필요합니다.'))

    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(loginState()).toEqual({ reason: 'expired' })
  })

  it('401 LOGIN_FAILED는 이동하지 않고 토큰도 그대로 (08 0.3, 로그인 화면이 직접 보여 줌)', async () => {
    setToken('keep')
    const router = renderAt('/customers')

    const error = await callWith(401, errorBody('LOGIN_FAILED', '아이디 또는 비밀번호를 확인해 주세요.'), 'POST', '/api/auth/login')

    // 가짜 응답이 네트워크 오류가 아니라 401 LOGIN_FAILED로 처리됐을 때만 아래 「이동 없음」이 의미가 있다
    expect(error?.code).toBe('LOGIN_FAILED')
    expect(error?.status).toBe(401)
    expect(getToken()).toBe('keep')
    expect(router.state.location.pathname).toBe(PATHS.CUSTOMERS)
    expect(document.querySelector('[data-testid="page"]').textContent).toBe('/customers')
  })

  it('화면을 여러 번 옮겨도 401 한 번에 이동은 한 번이고, from은 마지막 화면 (구독 하나, 위치는 ref)', async () => {
    setToken('valid-token')
    const router = renderAt(PATHS.HOME)
    await act(() => router.navigate('/customers?q=lee'))
    await act(() => router.navigate('/vehicles/3'))
    await act(() => router.navigate(PATHS.HOME))
    await act(() => router.navigate('/vehicles/7?tab=history'))

    // 이동 한 번 = 새 location.key 하나. 같은 이동의 상태 갱신이 여러 번 와도 한 번으로 센다
    const toLogin = []
    let lastKey = router.state.location.key
    const unsubscribe = router.subscribe((state) => {
      if (state.location.key === lastKey) return
      lastKey = state.location.key
      if (state.location.pathname === PATHS.LOGIN) toLogin.push(state.location.state)
    })
    await callWith(401, errorBody('AUTH_REQUIRED', '로그인이 필요합니다.'))
    unsubscribe()

    expect(toLogin).toEqual([{ reason: 'expired', from: '/vehicles/7?tab=history' }])
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
  })
})
