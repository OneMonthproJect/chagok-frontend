import { Suspense } from 'react'
import { Outlet, RouterProvider, createBrowserRouter } from 'react-router-dom'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import RequireAuth from '@/app/RequireAuth.jsx'
import RequireAdmin from '@/app/RequireAdmin.jsx'
import RequireRole from '@/app/RequireRole.jsx'
import UnauthorizedRedirect from '@/app/UnauthorizedRedirect.jsx'
import AppLayout from '@/app/AppLayout.jsx'
import AdminLayout from '@/app/AdminLayout.jsx'
import NotFoundPage from '@/app/NotFoundPage.jsx'
import RouteErrorPage from '@/app/RouteErrorPage.jsx'
import { adminRoutes, appRoutes, publicRoutes } from '@/app/routes'

// 라우팅 (chagok-frontend#17, FRONTEND_STRUCTURE 2장·11-1).
// - data router(createBrowserRouter): 이탈 확인(useBlocker)·스크롤 복원을 쓸 수 있게 골랐다 (설계 Q3). 둘 다 09에 없어 지금은 쓰지 않는다.
// - 화면은 pages/Sxx/route.jsx 를 routes.js가 모은다. 화면 이슈는 이 파일을 고치지 않는다.
//
//   Root (UnauthorizedRedirect: 401·(P1) 계정 상태 403 → /login, from·reason) — errorElement: 틀(레이아웃)이 깨지면 RouteErrorPage (#133 R2)
//   ├─ 공개 라우트 (S-01 — P1 단계 화면·서비스 관리자 로그인 전환 포함)
//   ├─ (P1) RequireAdmin (토큰 없으면 /login, from. 사장·정비사면 /) — #128 31-b
//   │  └─ AdminLayout (정비소 메뉴 없음, 위쪽 줄 + Outlet)
//   │     └─ 서비스 관리자 라우트 (S-10)
//   └─ RequireAuth (서비스 관리자 토큰이면 S-10) (토큰 없으면 /login, from. (P1) 03에 남은 단계가 있으면 /login)
//      └─ AppLayout (사이드바·위쪽 탭 + Outlet)
//         └─ (경로 없는 층) errorElement: 화면 하나가 깨지면 본문 자리에만 RouteErrorPage — 메뉴는 남는다 (개선가이드 프론트_2 04)
//         ├─ 화면 라우트 (S-02 …) — roles가 있으면 RequireRole(다른 역할 → /, #134)
//         └─ *  NotFoundPage (로그인한 상태의 없는 주소)

function Root() {
  return (
    <>
      <UnauthorizedRedirect />
      <Outlet />
    </>
  )
}

// roles가 있는 화면(S-09 사장 전용)은 RequireRole로 감싼다 — 다른 역할이 주소로 열면 S-02 (#134, 06 「메뉴·라우팅으로도」)
// 화면(S-02~S-14)은 route.jsx에서 lazy로 나눠 받으므로, 받는 동안 화면 자리에 공용 Skeleton을 보여 준다(메뉴·위쪽 줄은 그대로).
// S-01 로그인은 모든 사용자의 첫 화면이라 나누지 않는다(받는 단계가 하나 더 생기지 않게).
const toRoute = ({ path, element, roles }) => {
  const page = <Suspense fallback={<Skeleton shape="cards" label="화면을 불러오는 중" />}>{element}</Suspense>
  return { path, element: roles ? <RequireRole roles={roles}>{page}</RequireRole> : page }
}

const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteErrorPage />,
    children: [
      ...publicRoutes.map(toRoute),
      {
        element: <RequireAdmin />,
        children: [{ element: <AdminLayout />, children: [{ errorElement: <RouteErrorPage />, children: adminRoutes.map(toRoute) }] }],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppLayout />,
            // 화면을 그리다 예외가 나면 이 층이 받아 본문 자리에만 오류 안내를 그린다(메뉴는 남음). Root의 errorElement는 틀이 깨졌을 때만
            children: [{ errorElement: <RouteErrorPage />, children: [...appRoutes.map(toRoute), { path: '*', element: <NotFoundPage /> }] }],
          },
        ],
      },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
