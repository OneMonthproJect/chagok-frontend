import { lazy } from 'react'
import { PATHS } from '@/app/paths'

// 화면 코드는 이 주소를 처음 열 때 받는다(라우트 단위 코드 분할). 라우트 정보(path·menu·roles)는 routes.js가 미리 모은다
const CustomerListPage = lazy(() => import('./CustomerListPage.jsx'))

// S-05 고객·차량 목록 라우트 (app/routes.js가 모은다). 메뉴: 고객 관리 묶음의 첫째(예약 현황 · 고객·차량 · 재점검 대상, #144 후속 — 09 0장 순서에서 바꿈, 문서 PR 필요).
const route = {
  path: PATHS.CUSTOMERS,
  element: <CustomerListPage />,
  menu: { label: '고객·차량', order: 20, icon: 'customers', group: '고객 관리' },
}

export default route
