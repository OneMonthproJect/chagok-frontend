import VisitDetailPage from './VisitDetailPage.jsx'
import { PATHS } from '@/app/paths'

// S-11 방문 상세 라우트 (P1-보완 03-3, chagok-docs#314). 메뉴 항목은 없다 — S-07 정비 이력 「상세보기 →」에서 들어온다.
// S-07처럼 「고객·차량」 메뉴를 켠다(09 0장 D-89).
const route = {
  path: PATHS.VISIT_DETAIL,
  element: <VisitDetailPage />,
  menuGroup: PATHS.CUSTOMERS,
}

export default route
