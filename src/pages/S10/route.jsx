import { lazy } from 'react'
import { PATHS } from '@/app/paths'

// 화면 코드는 이 주소를 처음 열 때 받는다(라우트 단위 코드 분할). 라우트 정보(path·menu·roles)는 routes.js가 미리 모은다
const ShopAdminPage = lazy(() => import('./ShopAdminPage.jsx'))

// S-10 라우트 (app/routes.js가 모은다). 서비스 관리자만 — RequireAdmin·AdminLayout 안이고 업무 메뉴에 넣지 않는다 (09 S-10, #128 31-b).
// 목록(/admin)과 개설(/admin/shops/new) 두 화면을 이 라우트 하나 아래에 둔다(chagok-frontend#187). 나누는 것은 ShopAdminPage 안의 Routes
const route = { path: `${PATHS.ADMIN}/*`, element: <ShopAdminPage />, admin: true }

export default route
