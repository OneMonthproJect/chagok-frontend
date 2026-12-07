import { lazy } from 'react'
import { PATHS } from '@/app/paths'

// 화면 코드는 이 주소를 처음 열 때 받는다(라우트 단위 코드 분할). 라우트 정보(path·menu·roles)는 routes.js가 미리 모은다
const InventoryPage = lazy(() => import('./InventoryPage.jsx'))

// S-14 재고관리 라우트 (P2-E4 1단계, chagok-frontend#223 — 계약 chagok-docs#335 issuecomment-7396500191).
// roles: 사장만(확정값 2 — 「정비소 관리」 메뉴의 사장 전용 규칙 그대로). 정비사가 주소로 열면 S-02로 보낸다(App.jsx RequireRole).
// 막는 것은 서버(77~81 403). 정비사는 S-08·S-11의 부품 선택 칸에서 현재고만 본다(2번째 PR).
// 메뉴: 정비소 관리 묶음, 운영 분석(80)과 정비소 설정(90) 사이. 09 화면 ID는 #335 문서 일괄 때 반영(❓, 계약에서 S-14 예약).
const route = {
  path: PATHS.INVENTORY,
  element: <InventoryPage />,
  roles: ['OWNER'],
  menu: { label: '재고관리', order: 85, icon: 'inventory', group: '정비소 관리' },
}

export default route
