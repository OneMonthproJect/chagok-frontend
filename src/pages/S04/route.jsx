import { lazy } from 'react'
import { PATHS } from '@/app/paths'

// 화면 코드는 이 주소를 처음 열 때 받는다(라우트 단위 코드 분할). 라우트 정보(path·menu·roles)는 routes.js가 미리 모은다
const TargetsPage = lazy(() => import('./TargetsPage.jsx'))

// S-04 재점검 대상 라우트 (app/routes.js가 모은다). 메뉴: 고객 관리 묶음의 둘째(예약 현황 · 고객·차량 · 재점검 대상, #144 후속 — 09 0장 순서에서 바꿈, 문서 PR 필요).
const route = {
  path: PATHS.TARGETS,
  element: <TargetsPage />,
  menu: { label: '재점검 대상', order: 30, icon: 'targets', group: '고객 관리' },
}

export default route
