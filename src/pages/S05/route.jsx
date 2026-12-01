import CustomerListPage from './CustomerListPage.jsx'
import { PATHS } from '@/app/paths'

// S-05 고객·차량 목록 라우트 (app/routes.js가 모은다). 메뉴: 고객 관리 묶음의 첫째(예약 현황 · 고객·차량 · 재점검 대상, #144 후속 — 09 0장 순서에서 바꿈, 문서 PR 필요).
const route = {
  path: PATHS.CUSTOMERS,
  element: <CustomerListPage />,
  menu: { label: '고객·차량', order: 20, icon: 'customers', group: '고객 관리' },
}

export default route
