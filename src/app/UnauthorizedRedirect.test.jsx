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
import { restartAppAt } from '@/app/restartApp'

// D-90: 페이지 새로 불러오기는 jsdom에서 바꿀 수 없어 모듈을 대신 바꾼다
vi.mock('@/app/restartApp', () => ({ restartAppAt: vi.fn() }))

// chagok-frontend#132: 401 → 로그인 이동 배선 (05 POL-126, D-68). App.jsx와 같은 모양
// (Root = UnauthorizedRedirect + Outlet, 공개 라우트, RequireAuth 자식)을 메모리 라우터로 그리고,
// 401은 가짜 fetch로 shared/api/client의 request를 실제로 불러 일으킨다.
// chagok-frontend#128 (P1): 계정 상태 403 세 가지(08 0.2 표). RequireAuth가 부르는 03은 「남은 단계 없음」으로 준다.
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
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
// (P1) RequireAuth가 부르는 03 — 남은 단계 없음 (08 03 예시 모양, 시험용 가상 값)
const ME_DONE = {
  success: true,
  data: { staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터', passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null },
  error: null,
}
let queued = [] // 03 밖의 요청이 받을 응답 (callWith가 넣는다)

/** 서버가 이 응답을 주는 요청 하나를 client로 보내고, client가 던진 오류를 돌려준다(가짜 응답이 실제로 처리됐는지 확인용) */
async function callWith(status, body, method = 'GET', path = '/api/home') {
  queued.push(jsonResponse(status, body))
  let error = null
  await act(async () => {
    await request(method, path, method === 'POST' ? { body: {} } : {}).catch((e) => {
      error = e
    })
  })
  return error
}

/** 다른 탭이 토큰을 바꾼 것처럼: 저장소 값을 바꾸고 이 탭에 storage 이벤트를 보낸다 (D-90) */
function otherTabSets(newValue) {
  const oldValue = getToken()
  if (newValue === null) localStorage.removeItem('chagok.accessToken')
  else localStorage.setItem('chagok.accessToken', newValue)
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'chagok.accessToken', oldValue, newValue, storageArea: localStorage }))
  })
}

let fetchMock

beforeEach(() => {
  clearToken()
  vi.mocked(restartAppAt).mockClear()
  queued = []
  fetchMock = vi.fn((url) => Promise.resolve(url === '/api/me' ? jsonResponse(200, ME_DONE) : queued.shift()))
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
    await settle()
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
    await settle()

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
    await settle()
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

  it('동시에 보낸 요청이 모두 401이면: 같은 틱에 와도, 로그인 화면으로 옮긴 뒤 늦게 와도 from은 처음 화면이 남는다', async () => {
    setToken('expired-token')
    const router = renderAt('/customers?q=kim')
    await settle()

    // 같은 틱: 두 응답을 한꺼번에 처리
    queued.push(jsonResponse(401, errorBody('AUTH_REQUIRED', '로그인이 필요합니다.')))
    queued.push(jsonResponse(401, errorBody('AUTH_REQUIRED', '로그인이 필요합니다.')))
    await act(async () => {
      await Promise.all([request('GET', '/api/home').catch(() => {}), request('GET', '/api/targets').catch(() => {})])
    })
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(loginState()).toEqual({ reason: 'expired', from: '/customers?q=kim' })

    // 늦게 온 401: 이미 로그인 화면이 그려진 뒤
    await settle()
    const late = await callWith(401, errorBody('AUTH_REQUIRED', '로그인이 필요합니다.'), 'GET', '/api/reservations')

    expect(late?.code).toBe('AUTH_REQUIRED')
    expect(getToken()).toBeNull()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(loginState()).toEqual({ reason: 'expired', from: '/customers?q=kim' })
  })

  it('(#285) 응답을 기다리는 사이 다른 계정으로 로그인했으면 늦게 온 401은 새 토큰을 지우지 않고 이동하지도 않는다', async () => {
    setToken('token-old')
    const router = renderAt('/customers?q=kim')
    await settle()

    let respond = () => {}
    queued.push(new Promise((resolve) => { respond = resolve }))
    let error = null
    const pending = request('GET', '/api/home').catch((e) => { error = e })
    setToken('token-new') // 로그아웃 뒤 다른 계정으로 로그인
    await act(async () => {
      respond(jsonResponse(401, errorBody('AUTH_REQUIRED', '로그인이 필요합니다.')))
      await pending
    })

    expect(error?.code).toBe('AUTH_REQUIRED')
    expect(getToken()).toBe('token-new')
    expect(router.state.location.pathname).toBe(PATHS.CUSTOMERS)
  })

  it('(#285) 이미 S-01에 있을 때 늦게 온 단계 403은 다시 이동하지 않는다(location.key 그대로, 토큰 유지)', async () => {
    setToken('step-token')
    const router = renderAt('/customers')
    await settle()
    await callWith(403, errorBody('PASSWORD_CHANGE_REQUIRED', '비밀번호를 먼저 변경해 주세요.'))
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    const before = router.state.location.key

    const late = await callWith(403, errorBody('PASSWORD_CHANGE_REQUIRED', '비밀번호를 먼저 변경해 주세요.'), 'GET', '/api/reservations')

    expect(late?.code).toBe('PASSWORD_CHANGE_REQUIRED')
    expect(router.state.location.key).toBe(before)
    expect(loginState()).toEqual({ reason: 'onboarding' })
    expect(getToken()).toBe('step-token')
  })

  it('(P1) 403 ACCOUNT_INACTIVE: 토큰을 지우고 로그인 화면으로, reason inactive (from 없음, 08 0.2 표)', async () => {
    setToken('inactive-token')
    const router = renderAt('/customers?q=kim')
    await settle()

    const error = await callWith(403, errorBody('ACCOUNT_INACTIVE', '사용할 수 없는 계정입니다.'))

    expect(error?.code).toBe('ACCOUNT_INACTIVE')
    expect(getToken()).toBeNull()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(router.state.historyAction).toBe('REPLACE')
    expect(loginState()).toEqual({ reason: 'inactive' })
  })

  it('(P2 S6) 403 SHOP_SUSPENDED: 토큰을 지우고 로그인 화면으로, reason suspended (from 없음)', async () => {
    setToken('suspended-token')
    const router = renderAt('/customers?q=kim')
    await settle()

    const error = await callWith(403, errorBody('SHOP_SUSPENDED', '정지된 정비소입니다. 서비스 관리자에게 문의해 주세요.'))

    expect(error?.code).toBe('SHOP_SUSPENDED')
    expect(getToken()).toBeNull()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(router.state.historyAction).toBe('REPLACE')
    expect(loginState()).toEqual({ reason: 'suspended' })
  })

  it.each(['PASSWORD_CHANGE_REQUIRED', 'TERMS_AGREEMENT_REQUIRED', 'SHOP_PROFILE_REQUIRED'])(
    '(P1) 403 %s: 공통 403 안내가 아니라 S-01로(reason onboarding), 토큰은 그대로 (09 S-01 「단계 가드」)',
    async (code) => {
      setToken('step-token')
      const router = renderAt('/customers')
      await settle()

      const error = await callWith(403, errorBody(code, '먼저 마칠 단계가 있습니다.'), 'POST', '/api/customers')

      expect(error?.code).toBe(code)
      expect(getToken()).toBe('step-token')
      expect(router.state.location.pathname).toBe(PATHS.LOGIN)
      expect(router.state.historyAction).toBe('REPLACE')
      expect(loginState()).toEqual({ reason: 'onboarding' })
    },
  )

  it('(P1) 가드 자신의 03이 401 AUTH_REQUIRED면 reason expired·from이 남는다 (가드의 두 번째 이동이 덮어쓰지 않음)', async () => {
    setToken('forged-token')
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(401, errorBody('AUTH_REQUIRED', '로그인이 필요합니다.'))))
    const router = renderAt('/customers?q=kim')
    await settle()
    await settle()

    expect(getToken()).toBeNull()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(loginState()).toEqual({ reason: 'expired', from: '/customers?q=kim' })
    // 07-1 B안: 401은 03 실패 오류 화면(RequireAuth의 MeLoadError)이 아니라 S-01 — 이 트리는 Root(UnauthorizedRedirect) + RequireAuth라 가드 경로를 탄다
    expect(document.body.textContent).not.toContain('계정 정보를 불러오지 못했습니다.')
  })

  it('(P1) 가드 자신의 03이 403 ACCOUNT_INACTIVE면(08 X19 「03 포함」) reason inactive가 남는다', async () => {
    setToken('inactive-token')
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(403, errorBody('ACCOUNT_INACTIVE', '사용할 수 없는 계정입니다.'))))
    const router = renderAt('/customers')
    await settle()
    await settle()

    expect(getToken()).toBeNull()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(loginState()).toEqual({ reason: 'inactive' })
    expect(document.body.textContent).not.toContain('계정 정보를 불러오지 못했습니다.')
  })

  it('(P2 S6) 가드 자신의 03이 403 SHOP_SUSPENDED여도 reason suspended가 남고 반복 이동하지 않는다', async () => {
    setToken('suspended-token')
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(403, errorBody('SHOP_SUSPENDED', '정지된 정비소입니다.'))))
    const router = renderAt('/customers')
    await settle()
    await settle()

    expect(getToken()).toBeNull()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(loginState()).toEqual({ reason: 'suspended' })
    expect(document.body.textContent).not.toContain('계정 정보를 불러오지 못했습니다.')
  })

  it('403 FORBIDDEN은 이동하지 않는다 (화면이 권한 안내, POL-127)', async () => {
    setToken('keep')
    const router = renderAt('/customers')
    await settle()

    const error = await callWith(403, errorBody('FORBIDDEN', '권한이 없습니다.'))

    expect(error?.code).toBe('FORBIDDEN')
    expect(getToken()).toBe('keep')
    expect(router.state.location.pathname).toBe(PATHS.CUSTOMERS)
  })

  describe('다른 탭 동기화 (D-90, chagok-frontend#136)', () => {
    it('다른 탭에서 토큰을 지우면 401과 같은 방식으로 S-01(replace), reason other-tab-logout·from = 그 화면', async () => {
      setToken('token-a')
      const router = renderAt('/customers?q=kim')
      await settle()
      expect(router.state.location.pathname).toBe(PATHS.CUSTOMERS)

      otherTabSets(null)

      expect(router.state.location.pathname).toBe(PATHS.LOGIN)
      expect(router.state.historyAction).toBe('REPLACE')
      expect(loginState()).toEqual({ reason: 'other-tab-logout', from: '/customers?q=kim' })
      expect(restartAppAt).not.toHaveBeenCalled()
    })

    it('다른 탭에서 다른 토큰으로 바뀌면 페이지를 새로 불러 S-02부터 다시 시작한다(S-01을 거치지 않음)', async () => {
      setToken('token-a')
      const router = renderAt('/vehicles/3')
      await settle()

      otherTabSets('token-b')

      expect(restartAppAt).toHaveBeenCalledTimes(1)
      expect(restartAppAt).toHaveBeenCalledWith(PATHS.HOME)
      expect(router.state.location.pathname).not.toBe(PATHS.LOGIN)
    })

    it('같은 토큰 이벤트는 아무것도 하지 않는다', async () => {
      setToken('token-a')
      const router = renderAt('/customers')
      await settle()

      otherTabSets('token-a')

      expect(router.state.location.pathname).toBe(PATHS.CUSTOMERS)
      expect(restartAppAt).not.toHaveBeenCalled()
    })

    it('S-01 단계 화면(토큰 있음)에 있어도 같은 경로로 다시 보내 안내를 보인다 (from 없음, 단계 화면이 토큰 없이 남지 않게)', () => {
      setToken('step-token')
      const router = renderAt(PATHS.LOGIN)
      const before = router.state.location.key

      otherTabSets(null)

      expect(router.state.location.pathname).toBe(PATHS.LOGIN)
      expect(router.state.location.key).not.toBe(before)
      expect(router.state.historyAction).toBe('REPLACE')
      expect(loginState()).toEqual({ reason: 'other-tab-logout' })
    })

    it('로그인하지 않은 탭은 다른 탭의 로그인에 반응하지 않는다 (#136 범위 밖)', () => {
      const router = renderAt(PATHS.LOGIN)
      const before = router.state.location.key

      otherTabSets('token-new')

      expect(router.state.location.key).toBe(before)
      expect(loginState()).toBeNull()
      expect(restartAppAt).not.toHaveBeenCalled()
    })
  })
})
