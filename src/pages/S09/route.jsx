import SettingsPage from './SettingsPage.jsx'
import { PATHS } from '@/app/paths'

// S-09 설정 라우트 (app/routes.js가 모은다, chagok-frontend#115). 메뉴는 사장에게만(09 S-09 「정비사에게는 메뉴가 보이지 않는다」).
// 메뉴 순서는 09 0장의 주요 메뉴(홈 · 재점검 대상 · 고객·차량) 뒤.
const route = {
  path: PATHS.SETTINGS,
  element: <SettingsPage />,
  menu: { label: '설정', order: 90, icon: 'settings', roles: ['OWNER'] },
}

export default route
