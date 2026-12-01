// @vitest-environment jsdom
import { Outlet, RouterProvider, createMemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import RouteErrorPage from '@/app/RouteErrorPage.jsx'
import { PATHS } from '@/app/paths'

// chagok-frontend#133 R2: 화면을 그리다 예외가 나면 한국어 오류 화면 (품질 점검 12-09).
// LIMIT: 라우트 트리는 App.jsx Root(errorElement)의 사본. 실제처럼 경로 없는 층 두 개(RequireAuth·AppLayout 자리)를
//        거쳐 화면이 있다. App.jsx에서 Root의 errorElement를 옮기면 함께 고친다.

function Boom() {
  throw new Error('boom-internal-detail at VehicleDetailPage.jsx:42')
}

function renderAt(path) {
  const router = createMemoryRouter(
    [
      {
        element: <Outlet />,
        errorElement: <RouteErrorPage />,
        children: [
          {
            element: <Outlet />, // RequireAuth 자리
            children: [
              {
                element: <Outlet />, // AppLayout 자리
                children: [
                  { path: PATHS.HOME, element: <p data-testid="home">홈</p> },
                  { path: PATHS.VEHICLE_DETAIL, element: <Boom /> },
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

beforeEach(() => {
  // 라우터·React가 잡은 예외를 콘솔에 남기는 것은 정상 동작이라 이 테스트 출력에서는 숨긴다
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('RouteErrorPage (App.jsx Root errorElement)', () => {
  it('화면이 예외를 던지면 한국어 안내와 「새로 고침」·「홈으로」를 보이고, 오류 내용·라우터 기본 화면은 보이지 않는다', () => {
    renderAt('/vehicles/3')
    const text = document.body.textContent
    expect(document.querySelector('[role="alert"] h1').textContent).toBe('일시적인 오류가 발생했습니다.')
    expect(text).toContain('새로 고침하거나 홈으로 이동해 주세요.')
    expect(document.querySelector('button[type="button"]').textContent.trim()).toBe('새로 고침')
    expect(document.querySelector('a[href="/"]').textContent.trim()).toBe('홈으로')
    expect(text).not.toContain('boom-internal-detail')
    expect(text).not.toContain('Unexpected Application Error')
  })

  it('화면이 뜨면 초점이 제목(h1)에 있고, 제목은 Tab 순서에 들어가지 않는다 (#133 R2-b)', () => {
    renderAt('/vehicles/3')
    const heading = document.querySelector('[role="alert"] h1')
    expect(document.activeElement).toBe(heading)
    expect(heading.getAttribute('tabindex')).toBe('-1')
  })

  it('「홈으로」를 누르면 오류가 풀리고 홈 화면을 그린다', () => {
    const router = renderAt('/vehicles/3')
    click(document.querySelector('a[href="/"]'))
    expect(router.state.location.pathname).toBe(PATHS.HOME)
    expect(document.querySelector('[data-testid="home"]')).not.toBeNull()
    expect(document.querySelector('[role="alert"]')).toBeNull()
  })

  it('정상 화면에는 영향이 없다', () => {
    renderAt(PATHS.HOME)
    expect(document.querySelector('[data-testid="home"]')).not.toBeNull()
    expect(document.querySelector('[role="alert"]')).toBeNull()
  })
})
