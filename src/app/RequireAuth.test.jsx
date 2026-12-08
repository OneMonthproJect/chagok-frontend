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

  // 07-1 B안 (chagok-docs#315 ⑤): 03이 실패하면 보호 화면 대신 오류 + [다시 불러오기] + [로그아웃]. 자동 로그아웃·자동 재호출 없음.
  const internalError = () => Promise.resolve(json(500, { success: false, data: null, error: { code: 'INTERNAL_ERROR', message: '오류', fieldErrors: [], details: null } }))
  const errorHeading = () => document.querySelector('h1')
  const buttonByText = (label) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === label)

  it.each([
    ['500', internalError],
    ['네트워크 실패', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('(07-1 B안) 03이 %s이면 보호 화면 대신 오류 안내 — 토큰은 그대로, 자동으로 다시 부르지 않는다', async (_, fail) => {
    setToken('valid-token')
    fetchMock.mockImplementation(fail)
    const router = renderAt('/customers')
    await settle()
    await settle()
    expect(byTestId('page')).toBeNull()
    expect(errorHeading().textContent).toBe('계정 정보를 불러오지 못했습니다.')
    expect(document.activeElement).toBe(errorHeading()) // 화면이 바뀐 것을 읽도록 제목으로 초점 (RouteErrorPage와 같음)
    expect(document.body.textContent).not.toContain('저장됐는지') // 조회 실패에 저장용 네트워크 문구를 쓰지 않음
    expect(buttonByText('다시 불러오기')).toBeTruthy()
    expect(buttonByText('로그아웃')).toBeTruthy()
    expect(router.state.location.pathname).toBe('/customers') // 자동 로그아웃·이동 없음
    expect(localStorage.getItem('chagok.accessToken')).toBe('valid-token')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('(07-1 B안) [다시 불러오기]는 누를 때만 03을 한 번 더 부르고, 성공하면 원래 화면을 그린다', async () => {
    setToken('valid-token')
    fetchMock.mockImplementation(internalError)
    renderAt('/customers?q=kim')
    await settle()
    fetchMock.mockImplementation(() => Promise.resolve(meResponse()))

    await act(async () => buttonByText('다시 불러오기').click())
    await settle()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(byTestId('page').textContent).toBe('/customers?q=kim')
    expect(errorHeading()).toBeNull()
  })

  it('(07-1 B안) [다시 불러오기] 응답을 기다리는 동안 빈 화면이 아니라 안내를 두고 버튼만 막는다, 또 실패하면 버튼이 돌아오고 제목으로 초점', async () => {
    setToken('valid-token')
    fetchMock.mockImplementation(internalError)
    renderAt('/customers')
    await settle()

    let answer
    fetchMock.mockImplementation(() => new Promise((resolve) => { answer = resolve }))
    await act(async () => buttonByText('다시 불러오기').click())

    expect(errorHeading().textContent).toBe('계정 정보를 불러오지 못했습니다.')
    expect(buttonByText('불러오는 중…').disabled).toBe(true)
    expect(buttonByText('로그아웃').disabled).toBe(false)

    await act(async () => answer(await internalError()))
    await settle()
    expect(buttonByText('다시 불러오기').disabled).toBe(false)
    expect(document.activeElement).toBe(errorHeading())
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('(07-1 B안) [로그아웃]은 머리의 로그아웃과 같다 — 토큰을 지우고 S-01로(replace, reason logout)', async () => {
    setToken('valid-token')
    fetchMock.mockImplementation(internalError)
    const router = renderAt('/customers')
    await settle()

    await act(async () => buttonByText('로그아웃').click())

    expect(localStorage.getItem('chagok.accessToken')).toBeNull()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(router.state.historyAction).toBe('REPLACE')
    expect(JSON.parse(byTestId('login').textContent)).toEqual({ reason: 'logout' })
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
