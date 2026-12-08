import { lazy } from 'react'
import { PATHS } from '@/app/paths'

// 화면 코드는 이 주소를 처음 열 때 받는다(라우트 단위 코드 분할). 라우트 정보(path·menu·roles)는 routes.js가 미리 모은다
const HomePage = lazy(() => import('./HomePage.jsx'))

// S-02 홈 라우트 (app/routes.js가 모은다). 메뉴 첫 항목 「예약 현황」(예약 관리 묶음, #144 후속 — 09 0장 「홈」에서 바꿈, 문서 PR 필요).
const route = { path: PATHS.HOME, element: <HomePage />, menu: { label: '예약 현황', order: 10, icon: 'home', group: '예약 관리' } }

export default route
