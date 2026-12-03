import InsightsPage from './InsightsPage.jsx'
import { PATHS } from '@/app/paths'

// 「운영 분석」 라우트 (P1-보완 04, 사장 전용 — chagok-docs#315 ⑯). roles: 메뉴를 사장에게만 보이고 정비사가 주소로 열면 S-02로 보낸다
// (App.jsx RequireRole, S-09와 같음). 막는 것은 서버(57·58 403). 메뉴: 정비소 관리 묶음, 정비소 설정 앞. 09 화면 ID는 문서 일괄(❓, 가안 S-12).
const route = {
  path: PATHS.INSIGHTS,
  element: <InsightsPage />,
  roles: ['OWNER'],
  menu: { label: '운영 분석', order: 80, icon: 'insights', group: '정비소 관리' },
}

export default route
