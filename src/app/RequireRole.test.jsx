// @vitest-environment jsdom
import { act } from 'react'
import { Outlet, RouterProvider, createMemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import RequireRole from '@/app/RequireRole.jsx'
import { PATHS } from '@/app/paths'
import MeProvider from '@/features/auth/MeProvider.jsx'
import { clearToken, setToken } from '@/shared/lib/tokenStore'

// chagok-frontend#134: 사장 전용 화면(S-09)을 정비사가 주소로 열면 S-02로 (06 「메뉴·라우팅으로도 막지만 막는 것은 서버다」).
// App.jsx toRoute가 roles 있는 라우트를 RequireRole로 감싸는 모양을 메모리 라우터로 그린다. 03은 가짜 fetch.

let meHandler

beforeEach(() => {
  setToken('test-token')
  meHandler = () => Promise.resolve(new Response(JSON.stringify({ success: true, data: ME('OWNER'), error: null }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', vi.fn((path) => (String(path).startsWith('/api/me') ? meHandler() : Promise.reject(new Error(`unexpected ${path}`)))))
})

afterEach(() => {
  cleanup()
  clearToken()
  vi.unstubAllGlobals()
})

const ME = (role) => ({
  staffId: role === 'OWNER' ? 1 : 2, name: role === 'OWNER' ? '박사장' : '김정비', role, shopId: 1, shopName: '차곡카센터',
  passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null,
})

function Probe({ label }) {
  const location = useLocation()
  return <p data-testid="page">{`${label} ${location.pathname}`}</p>
}

// withProvider: 실제 앱처럼 AppLayout의 MeProvider(#133 R8) 안에서 그린다 — 가드는 공유 03 값을 읽는다
function renderAt(path, { withProvider = false } = {}) {
  const router = createMemoryRouter(
    [
      {
        element: withProvider ? <MeProvider><Outlet /></MeProvider> : <Outlet />,
        children: [
          { path: PATHS.HOME, element: <Probe label="S-02" /> },
          { path: PATHS.SETTINGS, element: <RequireRole roles={['OWNER']}><Probe label="S-09" /></RequireRole> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const page = () => document.querySelector('[data-testid="page"]')?.textContent ?? null

describe('RequireRole (S-09 사장 전용)', () => {
  it('사장이면 그대로 그린다', async () => {
    renderAt(PATHS.SETTINGS)
    await settle()
    expect(page()).toBe('S-09 /settings')
  })

  it('정비사가 주소로 열면 S-02로 바꿔 보낸다(뒤로 가기로 다시 오지 않게 replace)', async () => {
    meHandler = () => Promise.resolve(new Response(JSON.stringify({ success: true, data: ME('MECHANIC'), error: null }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    const router = renderAt(PATHS.SETTINGS)
    await settle()
    expect(page()).toBe('S-02 /')
    expect(router.state.historyAction).toBe('REPLACE')
  })

  it('03 응답 전에는 아무것도 그리지 않는다 — 사장 전용 탭이 잠깐 보이지 않게', async () => {
    meHandler = () => new Promise(() => {})
    renderAt(PATHS.SETTINGS)
    await settle()
    expect(page()).toBeNull()
  })

  it('03이 실패하면 화면을 그린다 — 막는 것은 서버(403), 오류로 잠기지 않는다', async () => {
    meHandler = () => Promise.reject(new TypeError('Failed to fetch'))
    renderAt(PATHS.SETTINGS)
    await settle()
    expect(page()).toBe('S-09 /settings')
  })
})

describe('RequireRole — MeProvider 안(실제 앱 조합, #133 R8 공유 03)', () => {
  const meCalls = () => fetch.mock.calls.filter(([path]) => String(path).startsWith('/api/me')).length

  it('정비사면 공유 03 값으로 S-02로 바꿔 보내고, 가드가 03을 따로 부르지 않는다', async () => {
    meHandler = () => Promise.resolve(new Response(JSON.stringify({ success: true, data: ME('MECHANIC'), error: null }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    const router = renderAt(PATHS.SETTINGS, { withProvider: true })
    await settle()
    expect(page()).toBe('S-02 /')
    expect(router.state.historyAction).toBe('REPLACE')
    expect(meCalls()).toBe(1)
  })

  it('사장이면 그대로 그린다', async () => {
    renderAt(PATHS.SETTINGS, { withProvider: true })
    await settle()
    expect(page()).toBe('S-09 /settings')
    expect(meCalls()).toBe(1)
  })

  it('공유 03 응답 전에는 아무것도 그리지 않는다', async () => {
    meHandler = () => new Promise(() => {})
    renderAt(PATHS.SETTINGS, { withProvider: true })
    await settle()
    expect(page()).toBeNull()
  })
})
