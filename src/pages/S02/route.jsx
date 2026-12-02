import HomePage from './HomePage.jsx'
import { PATHS } from '@/app/paths'

// S-02 홈 라우트 (app/routes.js가 모은다). 메뉴 첫 항목 「예약 현황」(예약 관리 묶음, #144 후속 — 09 0장 「홈」에서 바꿈, 문서 PR 필요).
const route = { path: PATHS.HOME, element: <HomePage />, menu: { label: '예약 현황', order: 10, icon: 'home', group: '예약 관리' } }

export default route
