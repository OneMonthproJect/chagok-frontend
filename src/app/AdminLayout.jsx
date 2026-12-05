import { Outlet, useNavigate } from 'react-router-dom'
import ChagokLogo from '@/features/auth/components/ChagokLogo.jsx'
import { logout } from '@/features/auth/api'
import MenuIcon from '@/app/menuIcons.jsx'
import { PATHS } from '@/app/paths'
import './AppLayout.css'
import './AdminLayout.css'

// (P1) 서비스 관리자 화면 틀 (09 S-10, FRONTEND_STRUCTURE 11장 AdminLayout 💡, 디자인 v3.0 S-10, chagok-frontend#128 31-b).
// 정비소 메뉴가 없다 — 서비스 관리자는 정비소 안을 볼 수 없다(06 D-07). 위쪽 줄에 로고 · 계정 표시 · 로그아웃만.
// 계정 표시는 「서비스 관리자」로 고정한다: 08에 관리자용 03이 없어 새로 고친 뒤 이름을 다시 받을 수 없다(#128 결정 4).
// 로그아웃 = 토큰 삭제 후 로그인 화면(05 POL-12). from을 관리자 화면으로 넘겨 S-01이 「서비스 관리자 로그인」으로 열린다.
const ADMIN_ACCOUNT_LABEL = '서비스 관리자'

export default function AdminLayout() {
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate(PATHS.LOGIN, { replace: true, state: { reason: 'logout', from: PATHS.ADMIN } })
  }

  return (
    <div className="admin-shell">
      <header className="top-bar">
        <div className="top-bar__row">
          <div className="sidebar-brand">
            <ChagokLogo size={32} />
            <span>차곡 운영</span>
          </div>
          <div className="top-bar__account">
            <span title={ADMIN_ACCOUNT_LABEL}>{ADMIN_ACCOUNT_LABEL}</span>
            <button type="button" className="app-logout" onClick={handleLogout}>
              <MenuIcon name="logout" size={16} />
              로그아웃
            </button>
          </div>
        </div>
      </header>
      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  )
}
