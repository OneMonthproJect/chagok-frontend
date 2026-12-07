import { lazy } from 'react'
import { PATHS } from '@/app/paths'

// 화면 코드는 이 주소를 처음 열 때 받는다(라우트 단위 코드 분할). 라우트 정보(path·menu·roles)는 routes.js가 미리 모은다
const CustomerDetailPage = lazy(() => import('./CustomerDetailPage.jsx'))

// S-06 고객 상세 라우트 (app/routes.js가 모은다). 메뉴 항목은 없다 — S-05 줄에서 들어오고, 메뉴는 "고객·차량"이 켜진다.
const route = {
  path: PATHS.CUSTOMER_DETAIL,
  element: <CustomerDetailPage />,
}

export default route
