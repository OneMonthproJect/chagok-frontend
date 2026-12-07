// @vitest-environment jsdom
import { act } from 'react'
import { Outlet, RouterProvider, createMemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import RequireAuth from '@/app/RequireAuth.jsx'
import UnauthorizedRedirect from '@/app/UnauthorizedRedirect.jsx'
import { PATHS } from '@/app/paths'
import { request } from '@/shared/api/client'
import { clearToken, getToken, setToken } from '@/shared/lib/tokenStore'
import LoginPage from './LoginPage.jsx'

// S-01 P1 단계·단계 가드 (09 S-01, 08 0.6·03·24·52, chagok-frontend#128). App.jsx와 같은 모양(Root + 공개 S-01 + RequireAuth)을
// 메모리 라우터로 그리고, 서버는 가짜 fetch가 흉내 낸다(계정 상태는 24·52 성공 때 바뀜 — 08 0.6 「같은 토큰으로 다음 단계」).
// 비밀번호 값은 시험용 가상 값이다. 이슈 테스트 L7~L12는 #128 「할 일」의 화면 쪽 번호.
// LIMIT: 라우트 트리는 App.jsx의 사본(AppLayout·NotFound 층은 뺌). App.jsx 배선이 바뀌면 함께 고친다.

function Root() {
  return (
    <>
      <UnauthorizedRedirect />
      <Outlet />
    </>
  )
}

function PageProbe() {
  const location = useLocation()
  return <p data-testid="page">{location.pathname + location.search}</p>
}

function renderAt(path, state) {
  const router = createMemoryRouter(
    [
      {
        element: <Root />,
        children: [
          { path: PATHS.LOGIN, element: <LoginPage /> },
          {
            element: <RequireAuth />,
            children: [
              { path: PATHS.HOME, element: <PageProbe /> },
              { path: PATHS.CUSTOMERS, element: <PageProbe /> },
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

// ── 가짜 서버 ──
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => json(200, { success: true, data, error: null })
const fail = (status, code, message = '오류 문구', fieldErrors = []) => json(status, { success: false, data: null, error: { code, message, fieldErrors, details: null } })
const OWNER = { staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터' }
const MECHANIC = { staffId: 2, name: '김정비', role: 'MECHANIC', shopId: 1, shopName: '차곡카센터' }
const VERSION = '2026-11-23'

let account // 서버가 보는 계정 상태 (08 03 data)
let server // 경로별 응답을 바꿀 때 덮어쓴다
let fetchMock

function defaultServer() {
  return {
    login: () => ok({ accessToken: 'step-token', tokenType: 'Bearer', expiresIn: 43200, staff: account }),
    // 02: 이 파일의 계정은 모두 정비소 계정이라 관리자 표에 없다 — 01이 실패하면 S-01이 02를 한 번 더 부르고 이것이 LOGIN_FAILED
    adminLogin: () => fail(401, 'LOGIN_FAILED', '아이디 또는 비밀번호를 확인해 주세요.'),
    me: () => ok(account),
    password: () => {
      account = { ...account, passwordChangeRequired: false }
      return ok(null)
    },
    terms: (body) => {
      if (body.termsVersion !== account.termsVersion) return fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.')
      account = { ...account, termsAgreementRequired: false, termsVersion: null }
      return ok({ shopId: account.shopId, termsVersion: body.termsVersion, acceptedAt: '2026-11-24T09:10:00' })
    },
  }
}

const ROUTES = {
  '/api/auth/login': 'login',
  '/api/admin/auth/login': 'adminLogin',
  '/api/me': 'me',
  '/api/me/password': 'password',
  '/api/me/terms-agreement': 'terms',
  '/api/shop/profile': 'shopProfile',
  '/api/shop/business-hours': 'businessHours',
}

beforeEach(() => {
  clearToken()
  sessionStorage.clear()
  account = { ...OWNER, passwordChangeRequired: true, termsAgreementRequired: true, termsVersion: VERSION }
  server = defaultServer()
  fetchMock = vi.fn((url, init) => {
    const handler = server[ROUTES[url]]
    if (!handler) return Promise.resolve(fail(404, 'NOT_FOUND'))
    return Promise.resolve(handler(init?.body ? JSON.parse(init.body) : undefined))
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  clearToken()
  vi.unstubAllGlobals()
})

// ── 화면 조작 ──
const settle = async () => {
  for (let i = 0; i < 6; i += 1) await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}
const $ = (selector) => document.querySelector(selector)
const byText = (selector, text) => [...document.querySelectorAll(selector)].find((el) => el.textContent.includes(text))
const calls = (url) => fetchMock.mock.calls.filter(([u]) => u === url)
function type(el, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function login(loginId = 'owner_new', password = '1234') {
  type($('#login-id'), loginId)
  type($('#login-pw'), password)
  click($('.login-submit'))
  await settle()
}
async function changePassword() {
  type($('#pw-step-currentPassword'), 'temp!234')
  type($('#pw-step-newPassword'), 'newpass1!')
  type($('#pw-step-confirmPassword'), 'newpass1!')
  click(byText('button[type="submit"]', '비밀번호 변경'))
  await settle()
}
async function agreeTerms() {
  click($('input[type="checkbox"]'))
  click(byText('button[type="submit"]', '동의하고 시작하기'))
  await settle()
}
const passwordStepShown = () => Boolean($('#pw-step-title'))
const termsStepShown = () => Boolean($('#terms-step-title'))

describe('S-01 P1 단계 (09 S-01)', () => {
  it('L7·L8: 로그인 → 03 비밀번호 단계 → 24 성공 → 03 약관 단계(버전 표시) → 52 성공 → S-02', async () => {
    const router = renderAt(PATHS.LOGIN)
    await login()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN) // 새 라우트 없음
    expect(passwordStepShown()).toBe(true)

    await changePassword()
    expect(calls('/api/me/password')).toHaveLength(1)
    expect(termsStepShown()).toBe(true)
    expect($('.onboarding-step__version').textContent).toBe(`버전 ${VERSION}`)
    expect($('.onboarding-step__draft').textContent).toContain('확정되지 않았습니다') // 최종 약관처럼 보이지 않게

    await agreeTerms()
    expect(JSON.parse(calls('/api/me/terms-agreement')[0][1].body)).toEqual({ termsVersion: VERSION })
    expect(router.state.location.pathname).toBe(PATHS.HOME)
    expect($('[data-testid="page"]').textContent).toBe('/')
  })

  it('(P2-E1 0.6 새 5번) 약관까지 끝난 사장이 사업장정보 미완료면 S-01 「사업장정보 확인」 — 서버가 완료라고 하기 전에는 [시작하기]가 잠기고, 완료 뒤 03을 다시 읽어 S-02', async () => {
    account = { ...OWNER, passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null, shopProfileRequired: true }
    let completed = false
    const profile = () => ({ shopId: 1, name: '차곡카센터', phone: '02-555-0101', ownerName: completed ? '박사장' : null, ownerPhone: completed ? '010-1111-2222' : null,
      brn: '1234567890', shopAddress: completed ? '서울특별시 중구 세종대로 110' : '', profileCompleted: completed,
      missingFields: completed ? [] : ['ownerName', 'ownerPhone', 'shopAddress', 'businessHours'], version: 0, today: null })
    server.shopProfile = () => ok(profile())
    server.businessHours = () => ok({ configured: completed, weekdays: [], closures: [], version: 0, effectiveFrom: null })
    const router = renderAt(PATHS.LOGIN)
    await login('owner_a')
    expect(byText('h1', '사업장정보 확인')).toBeTruthy()
    expect(byText('p', '아직 입력하지 않은 필수 정보가 있습니다')).toBeTruthy()
    expect(byText('button', '시작하기').disabled).toBe(true) // 화면 판정으로 건너뛰지 않는다(서버 profileCompleted만)
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)

    // 다른 곳에서 저장이 끝나 서버가 완료라고 함 → 다시 불러오기 → [시작하기] → 03 다시 읽기 → 단계 없음 → S-02
    completed = true
    cleanup()
    const again = renderAt(PATHS.LOGIN) // 같은 토큰으로 다시 열면 03은 아직 단계 있음, 67은 완료
    await settle()
    expect(byText('button', '시작하기').disabled).toBe(false)
    account = { ...account, shopProfileRequired: false } // 서버가 완료 시각을 남김 → 다음 03은 단계 없음
    click(byText('button', '시작하기'))
    await settle()
    expect(again.state.location.pathname).toBe(PATHS.HOME)
  })

  it('(P2-E1 0.6 새 5번) 사업장정보 단계에서 부르는 API는 허용 6개(03·67·68·69·70·73) 안 — 71·72·24·52·업무 API는 부르지 않는다 (dyk816 FE#236 사후 리뷰, #275)', async () => {
    // 서버 허용 목록(BE AccountStatusFilterTest·X23)과 같아야 한다 — 허용 밖 API를 부르면 403 SHOP_PROFILE_REQUIRED로 S-01 재이동이 반복된다
    const ALLOWED = ['GET /api/me', 'GET /api/shop/profile', 'PUT /api/shop/profile', 'GET /api/shop/business-hours', 'PUT /api/shop/business-hours', 'GET /api/shop/address-search']
    account = { ...OWNER, passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null, shopProfileRequired: true }
    server.shopProfile = () => ok({ shopId: 1, name: '차곡카센터', phone: '02-555-0101', ownerName: null, ownerPhone: null, brn: '1234567890', shopAddress: '',
      profileCompleted: false, missingFields: ['ownerName', 'ownerPhone', 'shopAddress', 'businessHours'], version: 0, today: null })
    server.businessHours = () => ok({ configured: false, weekdays: [], closures: [], version: 0, effectiveFrom: null })
    renderAt(PATHS.LOGIN)
    await login('owner_a')
    expect(byText('h1', '사업장정보 확인')).toBeTruthy()

    const afterLogin = fetchMock.mock.calls
      .map(([url, init]) => `${init?.method ?? 'GET'} ${String(url).split('?')[0]}`)
      .filter((call) => call !== 'POST /api/auth/login')
    expect(afterLogin.length).toBeGreaterThan(0)
    for (const call of afterLogin) expect(ALLOWED).toContain(call)
    expect(afterLogin.some((call) => call.includes('/api/shop/closures'))).toBe(false) // 71·72
    expect(calls('/api/me/password')).toHaveLength(0) // 24
    expect(calls('/api/me/terms-agreement')).toHaveLength(0) // 52
  })

  it('(P2-E1) 약관과 사업장정보가 둘 다 남은 사장: 약관 단계가 먼저(0.6 순서 4 → 5), 52 성공 뒤 업무 화면이 아니라 사업장정보 단계', async () => {
    account = { ...OWNER, passwordChangeRequired: false, termsAgreementRequired: true, termsVersion: VERSION, shopProfileRequired: true }
    server.shopProfile = () => ok({ shopId: 1, name: '차곡카센터', phone: '02-0000-0001', ownerName: null, ownerPhone: null, brn: '0000000001', shopAddress: '',
      profileCompleted: false, missingFields: ['ownerName', 'ownerPhone', 'shopAddress', 'businessHours'], version: 0, today: null })
    server.businessHours = () => ok({ configured: false, weekdays: [], closures: [], version: 0, effectiveFrom: null })
    const router = renderAt(PATHS.LOGIN)
    await login('owner_a')
    expect(termsStepShown()).toBe(true)
    expect(byText('h1', '사업장정보 확인')).toBeFalsy()
    expect(calls('/api/shop/profile')).toHaveLength(0) // 약관 전에는 사업장 API를 부르지 않는다
    await agreeTerms()
    await settle()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(byText('h1', '사업장정보 확인')).toBeTruthy()
    expect($('[data-testid="page"]')).toBeNull() // 업무 화면은 잠깐도 그리지 않는다
  })

  it('(P2-E1 08 52) 동의를 이미 마친 사장이 약관 단계에서 52를 다시 보내 403 SHOP_PROFILE_REQUIRED → 03을 다시 불러 사업장정보 단계(권한 안내 아님)', async () => {
    account = { ...OWNER, passwordChangeRequired: false, termsAgreementRequired: true, termsVersion: VERSION, shopProfileRequired: false }
    server.shopProfile = () => ok({ shopId: 1, name: '차곡카센터', phone: '02-0000-0001', ownerName: null, ownerPhone: null, brn: '0000000001', shopAddress: '',
      profileCompleted: false, missingFields: ['ownerName', 'ownerPhone', 'shopAddress', 'businessHours'], version: 0, today: null })
    server.businessHours = () => ok({ configured: false, weekdays: [], closures: [], version: 0, effectiveFrom: null })
    const router = renderAt(PATHS.LOGIN)
    await login('owner_a')
    expect(termsStepShown()).toBe(true)
    // 다른 탭에서 동의를 마침 → 서버는 0.6 5번(사업장정보 미완료)이라 52가 허용 API가 아님
    account = { ...account, termsAgreementRequired: false, termsVersion: null, shopProfileRequired: true }
    server.terms = () => fail(403, 'SHOP_PROFILE_REQUIRED', '사업장 기본 정보와 운영시간을 먼저 입력해 주세요.')
    const meCalls = calls('/api/me').length
    await agreeTerms()
    await settle()
    expect(calls('/api/me').length).toBeGreaterThan(meCalls) // 03 재조회
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(byText('h1', '사업장정보 확인')).toBeTruthy()
    expect(getToken()).toBe('step-token') // 토큰 유지(로그아웃 아님)
    expect($('[data-testid="page"]')).toBeNull()
  })

  it('L9: 정비사는 비밀번호 단계만, 약관 단계 없이 S-02 — 단계를 거쳤으면 from이 아니라 S-02', async () => {
    account = { ...MECHANIC, passwordChangeRequired: true, termsAgreementRequired: false, termsVersion: null }
    const router = renderAt('/customers?q=kim') // 토큰 없음 → S-01, from = /customers?q=kim
    await settle()
    await login('mech_new')
    expect(passwordStepShown()).toBe(true)

    await changePassword()
    expect(termsStepShown()).toBe(false)
    expect(calls('/api/me/terms-agreement')).toHaveLength(0)
    expect(router.state.location.pathname).toBe(PATHS.HOME)
  })

  it('D-68 회귀: 단계가 없으면 로그인 뒤 from으로 돌아간다', async () => {
    account = { ...OWNER, passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null }
    const router = renderAt('/customers?q=kim')
    await settle()
    await login('owner_a')
    expect(router.state.location.pathname + router.state.location.search).toBe('/customers?q=kim')
    expect($('[data-testid="page"]').textContent).toBe('/customers?q=kim')
  })

  it('L10: 52가 버전 불일치(400)면 03을 다시 불러 새 버전을 보이고, 체크가 풀려 다시 체크해야 한다', async () => {
    account = { ...OWNER, passwordChangeRequired: false, termsAgreementRequired: true, termsVersion: VERSION }
    setToken('step-token')
    const router = renderAt(PATHS.LOGIN)
    await settle()
    expect(termsStepShown()).toBe(true)
    const meCalls = calls('/api/me').length

    account = { ...account, termsVersion: '2026-12-01' } // 그사이 서버 약관 버전이 바뀜
    await agreeTerms()
    expect(calls('/api/me').length).toBe(meCalls + 1)
    expect($('.onboarding-step__version').textContent).toBe('버전 2026-12-01')
    expect($('input[type="checkbox"]').checked).toBe(false)
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)

    await agreeTerms()
    expect(router.state.location.pathname).toBe(PATHS.HOME)
  })

  it('L12·단계 가드: 단계가 남은 토큰으로 S-05 주소를 직접 열면 S-01의 그 단계, 칸은 비어 있다', async () => {
    setToken('step-token')
    const router = renderAt('/customers')
    await settle()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(passwordStepShown()).toBe(true)
    expect($('[data-testid="page"]')).toBeNull()
    for (const id of ['currentPassword', 'newPassword', 'confirmPassword']) expect($(`#pw-step-${id}`).value).toBe('')
  })

  it('단계 가드: 업무 API가 403 TERMS_AGREEMENT_REQUIRED면 S-01이 03을 다시 불러 약관 단계', async () => {
    account = { ...OWNER, passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null }
    setToken('step-token')
    const router = renderAt('/customers')
    await settle()
    expect($('[data-testid="page"]').textContent).toBe('/customers')

    account = { ...account, termsAgreementRequired: true, termsVersion: VERSION } // 약관 버전이 올라감
    // 화면이 부르는 업무 API 하나가 403을 받는다 (0.6 허용 API 밖)
    fetchMock.mockImplementationOnce(() => Promise.resolve(fail(403, 'TERMS_AGREEMENT_REQUIRED')))
    await act(async () => { await request('GET', '/api/customers').catch(() => {}) })
    await settle()

    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(termsStepShown()).toBe(true)
    expect(getToken()).toBe('step-token')
  })

  it('(#285) 단계 403으로 S-01에 온 뒤 비밀번호를 입력하는 중 늦은 단계 403이 와도 입력값이 남고 S-01을 다시 이동하지 않는다', async () => {
    account = { ...OWNER, passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null }
    setToken('step-token')
    const router = renderAt('/customers')
    await settle()
    expect($('[data-testid="page"]').textContent).toBe('/customers')

    account = { ...account, passwordChangeRequired: true } // 35 임시 비밀번호 재발급
    fetchMock.mockImplementationOnce(() => Promise.resolve(fail(403, 'PASSWORD_CHANGE_REQUIRED')))
    await act(async () => { await request('GET', '/api/customers').catch(() => {}) })
    await settle()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(passwordStepShown()).toBe(true)
    const key = router.state.location.key
    const meCalls = calls('/api/me').length

    type($('#pw-step-currentPassword'), 'temp!234')
    type($('#pw-step-newPassword'), 'newpass1!')
    // 느린 prefetch 두 개가 늦게 403을 받는다
    fetchMock.mockImplementationOnce(() => Promise.resolve(fail(403, 'PASSWORD_CHANGE_REQUIRED')))
    fetchMock.mockImplementationOnce(() => Promise.resolve(fail(403, 'PASSWORD_CHANGE_REQUIRED')))
    await act(async () => {
      await Promise.all([request('GET', '/api/home').catch(() => {}), request('GET', '/api/targets').catch(() => {})])
    })
    await settle()

    expect(router.state.location.key).toBe(key)
    expect(passwordStepShown()).toBe(true)
    expect($('#pw-step-currentPassword').value).toBe('temp!234')
    expect($('#pw-step-newPassword').value).toBe('newpass1!')
    expect(calls('/api/me').length).toBeLessThanOrEqual(meCalls + 1) // 요청 수만큼 다시 부르지 않는다
    expect(getToken()).toBe('step-token')
  })

  it('단계 도중 로그아웃: 토큰을 지우고 로그인 칸으로, 「로그아웃했습니다.」', async () => {
    setToken('step-token')
    renderAt(PATHS.LOGIN)
    await settle()
    expect(passwordStepShown()).toBe(true)

    click(byText('button', '로그아웃'))
    await settle()
    expect(getToken()).toBeNull()
    expect($('#login-id')).not.toBeNull()
    expect($('.login-notice').textContent).toBe('로그아웃했습니다.')
  })

  it('단계 도중 로그아웃 → 다른 계정 로그인: 그 계정의 03이 실패해도 앞 계정의 단계 폼을 보이지 않는다', async () => {
    setToken('step-token')
    renderAt(PATHS.LOGIN)
    await settle()
    expect(passwordStepShown()).toBe(true) // 앞 계정: 비밀번호 단계

    click(byText('button', '로그아웃'))
    await settle()
    account = { ...MECHANIC, passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null }
    server.me = () => fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    await login('mech_a')

    expect(passwordStepShown()).toBe(false)
    expect(termsStepShown()).toBe(false)
    expect($('.error-notice').textContent).toContain('일시적인 오류가 발생했습니다.')
    expect(calls('/api/me/password')).toHaveLength(0)
  })

  it('01이 403 ACCOUNT_INACTIVE면 위 안내 하나만(폼 아래 문구 없음), 토큰 없음 (08 0.2 표)', async () => {
    server.login = () => fail(403, 'ACCOUNT_INACTIVE', '사용할 수 없는 계정입니다.')
    renderAt(PATHS.LOGIN)
    await login('mech_off')
    expect($('.login-notice').textContent).toBe('사용할 수 없는 계정입니다. 사장에게 문의해 주세요.')
    expect($('.login-error')).toBeNull()
    expect(getToken()).toBeNull()
    expect($('#login-id').value).toBe('mech_off') // 입력값 유지 (POL-122)
  })

  it('(P2 S6) 01이 403 SHOP_SUSPENDED면 위 안내 하나만(폼 아래 문구 없음), 토큰 없음, 입력값 유지', async () => {
    server.login = () => fail(403, 'SHOP_SUSPENDED', '정지된 정비소입니다. 서비스 관리자에게 문의해 주세요.')
    renderAt(PATHS.LOGIN)
    await login('owner_a')
    expect($('.login-notice').textContent).toBe('정지된 정비소입니다. 서비스 관리자에게 문의해 주세요.')
    expect($('.login-error')).toBeNull()
    expect(getToken()).toBeNull()
    expect($('#login-id').value).toBe('owner_a')
  })

  it('D-97: 01이 429 LOGIN_TOO_MANY_ATTEMPTS면 서버 문구 그대로(LOGIN_FAILED 문구로 바꾸지 않음), 입력값 유지, 자동으로 다시 보내지 않는다 (09 S-01, 08 0.2)', async () => {
    server.login = () => fail(429, 'LOGIN_TOO_MANY_ATTEMPTS', '로그인 시도가 너무 많습니다. 잠시 뒤 다시 시도해 주세요.')
    renderAt(PATHS.LOGIN)
    await login('owner_a', 'wrong')
    await settle()

    expect($('.login-error').textContent).toBe('로그인 시도가 너무 많습니다. 잠시 뒤 다시 시도해 주세요.')
    expect($('.login-notice')).toBeNull()
    expect(getToken()).toBeNull()
    expect($('#login-id').value).toBe('owner_a')
    expect(calls('/api/auth/login')).toHaveLength(1)
    expect(calls('/api/me')).toHaveLength(0)
  })

  it('403 단계 코드로 왔는데 03이 남은 단계 없음이면 자동으로 다시 보내지 않는다(반복 이동 방지) — 「홈으로」는 사람이 누른다', async () => {
    account = { ...OWNER, passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null }
    setToken('step-token')
    const router = renderAt(PATHS.LOGIN, { reason: 'onboarding' })
    await settle()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect($('.login-page__notice').textContent).toContain('남은 확인 단계가 없습니다.')

    click(byText('button', '홈으로'))
    await settle()
    expect(router.state.location.pathname).toBe(PATHS.HOME)
  })

  it('약관 단계에서 52가 403 PASSWORD_CHANGE_REQUIRED면(그사이 사장 재발급) 03을 다시 불러 비밀번호 단계 — 정상 흐름은 그대로 (08 0.6 순서 3·4)', async () => {
    account = { ...OWNER, passwordChangeRequired: false, termsAgreementRequired: true, termsVersion: VERSION }
    setToken('step-token')
    const router = renderAt(PATHS.LOGIN)
    await settle()
    expect(termsStepShown()).toBe(true)
    const meCalls = calls('/api/me').length

    account = { ...account, passwordChangeRequired: true } // 35 재발급으로 임시 비밀번호 상태가 됨
    server.terms = () => fail(403, 'PASSWORD_CHANGE_REQUIRED', '비밀번호를 먼저 변경해 주세요.')
    await agreeTerms()
    await settle()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(calls('/api/me').length).toBe(meCalls + 1) // 한 번 다시 부르고 멈춤
    expect(passwordStepShown()).toBe(true)
    expect(getToken()).toBe('step-token')
  })

  it('03 자신이 403 단계 코드면 S-01에 머물러 안내 + 수동 「다시 시도」 — S-01↔03 반복 이동 없음 (08 0.6 허용 API가 엇갈린 응답)', async () => {
    setToken('step-token')
    server.me = () => fail(403, 'PASSWORD_CHANGE_REQUIRED', '비밀번호를 먼저 변경해 주세요.')
    const router = renderAt(PATHS.LOGIN)
    await settle()
    await settle()
    expect(calls('/api/me')).toHaveLength(1)
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect($('.error-notice').textContent).toContain('비밀번호를 먼저 변경해 주세요.')
    expect(getToken()).toBe('step-token') // 단계 403은 토큰을 지우지 않는다
    expect(byText('button', '로그아웃')).toBeTruthy()

    server.me = () => ok(account)
    click(byText('button', '다시 시도'))
    await settle()
    expect(calls('/api/me')).toHaveLength(2)
    expect(passwordStepShown()).toBe(true)
  })

  it('가드의 03이 403 단계 코드면 500과 같이 오류 안내(07-1 B안, 반복 이동 없음), 업무 API 403으로 S-01에 한 번 온 뒤 멈춘다', async () => {
    setToken('step-token')
    server.me = () => fail(403, 'TERMS_AGREEMENT_REQUIRED', '약관 동의가 필요합니다.')
    const router = renderAt('/customers')
    await settle()
    expect(calls('/api/me')).toHaveLength(1)
    expect($('[data-testid="page"]')).toBeNull() // 보호 화면 대신 가드의 오류 안내 (막는 것은 서버, 08 0.6)
    expect($('h1').textContent).toBe('계정 정보를 불러오지 못했습니다.')
    expect(router.state.location.pathname).toBe('/customers') // client onboardingAllowed — S-01로 보내지 않음

    fetchMock.mockImplementationOnce(() => Promise.resolve(fail(403, 'TERMS_AGREEMENT_REQUIRED')))
    await act(async () => { await request('GET', '/api/customers').catch(() => {}) })
    await settle()
    await settle()
    expect(router.state.location.pathname).toBe(PATHS.LOGIN)
    expect(calls('/api/me')).toHaveLength(2) // S-01이 한 번 더 부르고 끝
    expect($('.error-notice').textContent).toContain('약관 동의가 필요합니다.')
    expect(getToken()).toBe('step-token')
  })

  it('03이 500이면 공통 안내 + 수동 「다시 시도」(자동 재전송 없음, POL-125), 로그아웃 가능', async () => {
    setToken('step-token')
    server.me = () => fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    renderAt(PATHS.LOGIN)
    await settle()
    expect(calls('/api/me')).toHaveLength(1)
    expect($('.error-notice').textContent).toContain('일시적인 오류가 발생했습니다.')
    expect(byText('button', '로그아웃')).toBeTruthy()

    server.me = () => ok(account)
    click(byText('button', '다시 시도'))
    await settle()
    expect(calls('/api/me')).toHaveLength(2)
    expect(passwordStepShown()).toBe(true)
    expect($('.error-notice')).toBeNull()
  })

  it('비밀번호를 브라우저 저장소에 두지 않는다 (09 S-01, POL-148)', async () => {
    setToken('step-token')
    renderAt(PATHS.LOGIN)
    await settle()
    type($('#pw-step-currentPassword'), 'temp!234')
    type($('#pw-step-newPassword'), 'newpass1!')
    const stored = [localStorage, sessionStorage].flatMap((s) => Object.keys(s).map((k) => s.getItem(k))).join('|')
    expect(stored).not.toContain('temp!234')
    expect(stored).not.toContain('newpass1!')
  })
})
