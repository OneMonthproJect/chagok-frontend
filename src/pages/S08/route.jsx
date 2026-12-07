import { lazy } from 'react'
import { PATHS } from '@/app/paths'

// 화면 코드는 이 주소를 처음 열 때 받는다(라우트 단위 코드 분할). 라우트 정보(path·menu·roles)는 routes.js가 미리 모은다
const VisitRecordPage = lazy(() => import('./VisitRecordPage.jsx'))

// S-08 방문·정비 기록 라우트 (app/routes.js가 모은다). 메뉴 항목은 없다 —
// 예약 상세 패널의 방문 완료(S-02)·차량 상세(S-07)에서 `?vehicleId=`(·`?reservationId=`)로 들어온다. 쿼리가 없으면 화면에서 차량을 검색한다.
// 이 화면에서는 「고객·차량」 메뉴를 켠다(09 0장 D-89).
const route = {
  path: PATHS.VISIT_NEW,
  element: <VisitRecordPage />,
  menuGroup: PATHS.CUSTOMERS,
}

export default route
