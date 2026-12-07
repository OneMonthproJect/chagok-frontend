import { lazy } from 'react'
import { PATHS } from '@/app/paths'

// 화면 코드는 이 주소를 처음 열 때 받는다(라우트 단위 코드 분할). 라우트 정보(path·menu·roles)는 routes.js가 미리 모은다
const BriefingPage = lazy(() => import('./BriefingPage.jsx'))

// 「운영 브리핑」(옛 이름 「오늘 운영 브리핑」, 이름 변경 chagok-frontend#258) 라우트 (P1-보완 04, 사장 전용 — chagok-docs#315 ⑯, 사용자 결정 2026-12-03: S-02에서 빼고 별도 메뉴).
// roles: 메뉴를 사장에게만 보이고 정비사가 주소로 열면 S-02로 보낸다(App.jsx RequireRole). 막는 것은 서버(57 403).
// 메뉴: 정비소 관리 묶음 첫 줄(운영 분석·정비소 설정 앞). 09 화면 ID는 문서 일괄(❓, 가안 S-13).
const route = {
  path: PATHS.BRIEFING,
  element: <BriefingPage />,
  roles: ['OWNER'],
  menu: { label: '운영 브리핑', order: 70, icon: 'briefing', group: '정비소 관리' },
}

export default route
