import ShopAdminPage from './ShopAdminPage.jsx'
import { PATHS } from '@/app/paths'

// S-10 라우트 (app/routes.js가 모은다). 서비스 관리자만 — RequireAdmin·AdminLayout 안이고 업무 메뉴에 넣지 않는다 (09 S-10, #128 31-b).
const route = { path: PATHS.ADMIN, element: <ShopAdminPage />, admin: true }

export default route
