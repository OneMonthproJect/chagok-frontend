// @vitest-environment jsdom
import { Link, Outlet, RouterProvider, createMemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import RouteErrorPage from '@/app/RouteErrorPage.jsx'

// 개선가이드 프론트_2 04 운영·관측: 화면 하나가 깨져도 로그인한 틀(메뉴)은 남고, 오류는 errorReporter로 한 번 보고된다.
// LIMIT: 라우트 트리는 App.jsx의 사본(AppLayout 안 경로 없는 층의 errorElement). App.jsx 구조를 바꾸면 함께 고친다.

function Boom() {
  throw new Error('boom-internal-detail at InsightsPage.jsx:42')
}

function Layout() {
  return (
    <>
      <nav aria-label="메뉴"><Link to="/customers">고객·차량</Link></nav>
      <main><Outlet /></main>
    </>
  )
}

function renderAt(path) {
  const router = createMemoryRouter(
    [{
      element: <Outlet />,
      errorElement: <p data-testid="root-error">틀 오류</p>,
      children: [{
        element: <Layout />,
        children: [{
          errorElement: <RouteErrorPage />,
          children: [
            { path: '/customers', element: <p data-testid="customers">고객 목록</p> },
            { path: '/insights', element: <Boom /> },
          ],
        }],
      }],
    }],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

let errorSpy
beforeEach(() => {
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('RouteErrorPage — 로그인한 틀 안 (AppLayout 안 errorElement)', () => {
  it('화면이 예외를 던져도 메뉴는 남고, 본문 자리에만 오류 안내를 그린다', () => {
    renderAt('/insights')
    expect(document.querySelector('nav[aria-label="메뉴"]')).not.toBeNull()
    expect(document.querySelector('main [role="alert"] h1').textContent).toBe('일시적인 오류가 발생했습니다.')
    expect(document.querySelector('[data-testid="root-error"]')).toBeNull()
  })

  it('메뉴를 누르면 오류가 풀리고 그 화면을 그린다', () => {
    const router = renderAt('/insights')
    click(document.querySelector('nav a[href="/customers"]'))
    expect(router.state.location.pathname).toBe('/customers')
    expect(document.querySelector('[data-testid="customers"]')).not.toBeNull()
    expect(document.querySelector('[role="alert"]')).toBeNull()
  })

  it('오류를 errorReporter로 한 번 보고한다(오류 이름·메시지 앞부분·주소). 화면에는 오류 내용이 보이지 않는다', () => {
    renderAt('/insights')
    const reports = errorSpy.mock.calls.map((c) => String(c[0])).filter((line) => line.startsWith('[chagok-report]'))
    expect(reports).toHaveLength(1)
    const report = JSON.parse(reports[0].replace('[chagok-report] ', ''))
    expect(report).toMatchObject({ kind: 'render-error', name: 'Error', path: '/' })
    expect(report.message).toContain('boom-internal-detail')
    expect(document.body.textContent).not.toContain('boom-internal-detail')
  })
})
