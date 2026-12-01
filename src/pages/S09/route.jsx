import SettingsPage from './SettingsPage.jsx'
import { PATHS } from '@/app/paths'

// S-09 설정 라우트 (app/routes.js가 모은다, chagok-frontend#115). 메뉴는 사장에게만(09 S-09 「정비사에게는 메뉴가 보이지 않는다」).
// 메뉴: 정비소 관리 묶음 「정비소 설정」, 주요 메뉴 뒤(#144 후속 — 09 S-09 「설정」에서 이름을 바꿈, 문서 PR 필요).
const route = {
  path: PATHS.SETTINGS,
  element: <SettingsPage />,
  menu: { label: '정비소 설정', order: 90, icon: 'settings', roles: ['OWNER'], group: '정비소 관리' },
}

export default route
