import { lazy } from 'react'
import { PATHS } from '@/app/paths'

// 화면 코드는 이 주소를 처음 열 때 받는다(라우트 단위 코드 분할). 라우트 정보(path·menu·roles)는 routes.js가 미리 모은다
const SettingsPage = lazy(() => import('./SettingsPage.jsx'))

// S-09 설정 라우트 (app/routes.js가 모은다, chagok-frontend#115). 사장 전용(09 S-09 「설정 (사장)」, 「정비사에게는 메뉴가 보이지 않는다」).
// roles: 메뉴를 사장에게만 보이고, 정비사가 주소로 열면 S-02로 보낸다(App.jsx RequireRole, #134 — 06 「메뉴·라우팅으로도 막지만」). 막는 것은 서버(403).
// 메뉴: 정비소 관리 묶음 「정비소 설정」, 주요 메뉴 뒤(#144 후속 — 09 S-09 「설정」에서 이름을 바꿈, 문서 PR 필요).
const route = {
  path: PATHS.SETTINGS,
  element: <SettingsPage />,
  roles: ['OWNER'],
  menu: { label: '정비소 설정', order: 90, icon: 'settings', group: '정비소 관리' },
}

export default route
