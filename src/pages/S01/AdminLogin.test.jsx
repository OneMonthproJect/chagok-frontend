// @vitest-environment jsdom
import { act } from 'react'
import { Outlet, RouterProvider, createMemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import AdminLayout from '@/app/AdminLayout.jsx'
import RequireAdmin from '@/app/RequireAdmin.jsx'
import RequireAuth from '@/app/RequireAuth.jsx'
import UnauthorizedRedirect from '@/app/UnauthorizedRedirect.jsx'
import { PATHS } from '@/app/paths'
import { request } from '@/shared/api/client'
import { clearToken, getAccountKind, getToken, setToken } from '@/shared/lib/tokenStore'
import LoginPage from './LoginPage.jsx'
import { restartAppAt } from '@/app/restartApp'

vi.mock('@/app/restartApp', () => ({ restartAppAt: vi.fn() }))

// (P1) 서비스 관리자 로그인 전환·관리자 가드 (09 S-01 「"서비스 관리자 로그인" 전환」 💡·S-10, 08 02, chagok-frontend#128 31-b).
// App.jsx와 같은 모양(Root + 공개 S-01 + RequireAdmin/AdminLayout + RequireAuth)을 메모리 라우터로 그리고 서버는 가짜 fetch가 흉내 낸다.
// 결정(#128, 2026-12-01 승인): 계정 종류는 저장소에 따로 저장, S-10 주소 /admin, 관리자 화면 401 → 관리자 로그인 모드, 머리 표시 「서비스 관리자」 고정.
// LIMIT: 라우트 트리는 App.jsx의 사본(AppLayout·NotFound 층은 뺌). App.jsx 배선이 바뀌면 함께 고친다.

function Root() {
  return (
    <>
      <UnauthorizedRedirect />
      <Outlet />
    </>
  )
}

function Probe({ testId }) {
  const location = useLocation()
  return <p data-testid={testId}>{location.pathname + location.search}</p>
}

function renderAt(path, state) {
  const router = createMemoryRouter(
    [
      {
        element: <Root />,
        children: [
          { path: PATHS.LOGIN, element: <LoginPage /> },
          {
            element: <RequireAdmin />,
            children: [{ element: <AdminLayout />, children: [{ path: PATHS.ADMIN, element: <Probe testId="admin" /> }] }],
          },
          {
            element: <RequireAuth />,
            children: [
              { path: PATHS.HOME, element: <Probe testId="page" /> },
              { path: PATHS.CUSTOMERS, element: <Probe testId="page" /> },
            ],
          },
        ],
      },
    ],
    { initialEntries: [state ? { pathname: path, state } : path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

// ── 가짜 서버 (08 01·02·03 예시 모양, 시험용 가상 값) ──
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => json(200, { success: true, data, error: null })
const fail = (status, code, message = '오류 문구') => json(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })
const ME = { staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터', passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null }
const ADMIN_LOGIN = { accessToken: 'admin-token', tokenType: 'Bearer', expiresIn: 43200, admin: { adminId: 1, name: '운영관리자', role: 'ADMIN' } }

let server
let fetchMock

beforeEach(() => {
  clearToken()
  server = {
    '/api/auth/login': () => ok({ accessToken: 'staff-token', tokenType: 'Bearer', expiresIn: 43200, staff: ME }),
    '/api/admin/auth/login': () => ok(ADMIN_LOGIN),
    '/api/me': () => ok(ME),
    '/api/admin/shops': () => ok([]),
  }
  fetchMock = vi.fn((url) => Promise.resolve(server[url] ? server[url]() : fail(404, 'NOT_FOUND')))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  clearToken()
  vi.unstubAllGlobals()
})

const settle = async () => {
  for (let i = 0; i < 6; i += 1) await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}
const $ = (selector) => document.querySelector(selector)
const calls = (url) => fetchMock.mock.calls.filter(([u]) => u === url)
const switchButton = () => $('.login-switch')
function type(el, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function submit(loginId, password = '1234') {
  type($('#login-id'), loginId)
  type($('#login-pw'), password)
  click($('.login-submit'))
  await settle()
}

describe('S-01 서비스 관리자 로그인 (09 S-01 💡, 08 02)', () => {
  // 사장·정비사 카드에는 전환 버튼이 없다. 관리자 로그인은 S-10 주소(/admin)에서 온 경우(from)에만 열린다.
  const openAdminLogin = () => renderAt(PATHS.LOGIN, { from: PATHS.ADMIN })

  it('처음에는 사장·정비사 로그인이고 「서비스 관리자 로그인」 버튼이 없다', () => {
    renderAt(PATHS.LOGIN)
    expect($('.login-card__caption').textContent).not.toContain('서비스 관리자')
    expect(switchButton()).toBeNull()
    expect(document.body.textContent).not.toContain('서비스 관리자 로그인')
  })

  it('from /admin → 관리자 로그인 → 02로 로그인 → S-10(/admin). 01·03은 부르지 않고, 토큰은 관리자 종류로 저장된다', async () => {
    const router = openAdminLogin()
    expect($('.login-card__caption').textContent).toBe('서비스 관리자 로그인')
    expect(switchButton().textContent).toBe('정비소 계정으로 로그인')

    await submit('admin')

    expect(JSON.parse(calls('/api/admin/auth/login')[0][1].body)).toEqual({ loginId: 'admin', password: '1234' })
    expect(calls('/api/auth/login')).toHaveLength(0)
    expect(calls('/api/me')).toHaveLength(0)
    expect(getAccountKind()).toBe('admin')
    expect(router.state.location.pathname).toBe(PATHS.ADMIN)
    expect($('[data-testid="admin"]').textContent).toBe(PATHS.ADMIN)
    expect($('.admin-shell .top-bar__account').textContent).toContain('서비스 관리자')
  })

  it('02 실패는 01과 같은 문구 하나, 토큰 없음. 「정비소 계정으로 로그인」을 누르면 아이디는 남고 비밀번호·실패 문구는 지운다 (POL-122, #164 리뷰)', async () => {
    server['/api/admin/auth/login'] = () => fail(401, 'LOGIN_FAILED', '아이디 또는 비밀번호를 확인해 주세요.')
    openAdminLogin()
    await submit('admin', 'wrong')

    expect($('.login-error').textContent).toBe('아이디 또는 비밀번호를 확인해 주세요.')
    expect(getToken()).toBeNull()

    click(switchButton())
    expect($('.login-error')).toBeNull()
    expect($('#login-id').value).toBe('admin')
    expect($('#login-pw').value).toBe('')
    expect($('.login-card__caption').textContent).not.toContain('서비스 관리자')
    expect(switchButton()).toBeNull()
  })

  it('D-97: 02가 429 LOGIN_TOO_MANY_ATTEMPTS면 서버 문구 그대로, 아이디 유지, 자동으로 다시 보내지 않는다 (09 S-01)', async () => {
    server['/api/admin/auth/login'] = () => fail(429, 'LOGIN_TOO_MANY_ATTEMPTS', '로그인 시도가 너무 많습니다. 잠시 뒤 다시 시도해 주세요.')
    openAdminLogin()
    await submit('admin', 'wrong')
    await settle()

    expect($('.login-error').textContent).toBe('로그인 시도가 너무 많습니다. 잠시 뒤 다시 시도해 주세요.')
    expect(getToken()).toBeNull()
    expect($('#login-id').value).toBe('admin')
    expect(calls('/api/admin/auth/login')).toHaveLength(1)
  })

  it('관리자 로그인에서 「정비소 계정으로 로그인」으로 바꾸면 01로 로그인한다', async () => {
    const router = openAdminLogin()
    click(switchButton())
    await submit('owner_a')

    expect(calls('/api/auth/login')).toHaveLength(1)
    expect(calls('/api/admin/auth/login')).toHaveLength(0)
    expect(getAccountKind()).toBe('staff')
    await settle()
    // from이 /admin이어도 사장·정비사 토큰이라 관리자 가드가 홈(S-02)으로 보낸다
    expect(router.state.location.pathname).toBe(PATHS.HOME)
  })
})

describe('관리자·정비소 화면 가드 (09 S-10 「서비스 관리자 전용」, 06 D-07)', () => {
  it('토큰 없이 /admin → S-01(from /admin)이 관리자 로그인으로 열리고, 로그인하면 /admin', async () => {
    const router = renderAt(PATHS.ADMIN)
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(router.state.location.state).toEqual({ from: PATHS.ADMIN })
    expect($('.login-card__caption').textContent).toBe('서비스 관리자 로그인')

    await submit('admin')
    expect(router.state.location.pathname).toBe(PATHS.ADMIN)
  })

  it('관리자 토큰으로 정비소 화면·S-01 주소를 열면 S-10으로 — 03은 부르지 않는다(관리자에게 403, 08 0.1 공통 오류)', async () => {
    setToken('admin-token', 'admin')
    const router = renderAt('/customers?q=kim')
    await settle()
    expect(router.state.location.pathname).toBe(PATHS.ADMIN)
    expect($('[data-testid="page"]')).toBeNull()

    await act(() => router.navigate(PATHS.LOGIN))
    await settle()
    expect(router.state.location.pathname).toBe(PATHS.ADMIN)
    expect(calls('/api/me')).toHaveLength(0)
  })

  it('사장·정비사 토큰으로 /admin을 열면 홈(S-02) — 관리자 화면은 그리지 않는다(서버도 31~35 403, 08 X18)', async () => {
    setToken('staff-token')
    const router = renderAt(PATHS.ADMIN)
    await settle()
    expect(router.state.location.pathname).toBe(PATHS.HOME)
    expect($('[data-testid="admin"]')).toBeNull()
    expect($('[data-testid="page"]').textContent).toBe('/')
  })

  it('관리자 화면에서 401이면 S-01을 관리자 로그인으로, 「다시 로그인」 안내 (#128 결정 3, D-68)', async () => {
    setToken('admin-token', 'admin')
    server['/api/admin/shops'] = () => fail(401, 'AUTH_REQUIRED', '로그인이 필요합니다.')
    const router = renderAt(PATHS.ADMIN)
    await settle()

    await act(() => request('GET', '/api/admin/shops').catch(() => {}))
    await settle()

    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(router.state.location.state).toEqual({ reason: 'expired', from: PATHS.ADMIN })
    expect(getToken()).toBeNull()
    expect(getAccountKind()).toBeNull()
    expect($('.login-notice').textContent).toContain('다시 로그인')
    expect($('.login-card__caption').textContent).toBe('서비스 관리자 로그인')
  })

  it('관리자 화면 로그아웃: 토큰·종류를 지우고 S-01 관리자 로그인에 「로그아웃했습니다.」', async () => {
    setToken('admin-token', 'admin')
    const router = renderAt(PATHS.ADMIN)
    await settle()

    click($('.admin-shell .app-logout'))
    await settle()

    expect(getToken()).toBeNull()
    expect(localStorage.getItem('chagok.accountKind')).toBeNull()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect($('.login-notice').textContent).toBe('로그아웃했습니다.')
    expect($('.login-card__caption').textContent).toBe('서비스 관리자 로그인')
  })
})

describe('다른 탭과 관리자 계정 (D-90, 09 S-01)', () => {
  const storageEvent = (oldValue, newValue) =>
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'chagok.accessToken', oldValue, newValue, storageArea: localStorage })) })

  it('/admin에서 다른 탭이 로그아웃하면 S-01 관리자 로그인 + 「다른 탭에서 로그아웃했습니다.」', async () => {
    setToken('admin-token', 'admin')
    const router = renderAt(PATHS.ADMIN)
    await settle()
    localStorage.clear() // 다른 탭의 clearToken
    storageEvent('admin-token', null)
    await settle()

    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect($('.login-notice').textContent).toBe('다른 탭에서 로그아웃했습니다.')
    expect($('.login-card__caption').textContent).toBe('서비스 관리자 로그인')
  })

  it('사장 탭에서 다른 탭이 관리자로 로그인하면 새로 불러온다(restartAppAt) — 새로 불린 뒤 가드가 S-10으로 보낸다', async () => {
    setToken('staff-token')
    renderAt(PATHS.HOME)
    await settle()
    setToken('admin-token', 'admin') // 다른 탭의 adminLogin
    storageEvent('staff-token', 'admin-token')

    expect(restartAppAt).toHaveBeenCalledWith(PATHS.HOME)
  })
})
