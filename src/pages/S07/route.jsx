import { lazy } from 'react'
import { PATHS } from '@/app/paths'

// 화면 코드는 이 주소를 처음 열 때 받는다(라우트 단위 코드 분할). 라우트 정보(path·menu·roles)는 routes.js가 미리 모은다
const VehicleDetailPage = lazy(() => import('./VehicleDetailPage.jsx'))

// S-07 차량 상세 라우트 (app/routes.js가 모은다). 메뉴 항목은 없다 — S-06 차량 카드에서 들어온다.
// 이 화면에서는 「고객·차량」 메뉴를 켠다(09 0장 D-89).
const route = {
  path: PATHS.VEHICLE_DETAIL,
  element: <VehicleDetailPage />,
  menuGroup: PATHS.CUSTOMERS,
}

export default route
