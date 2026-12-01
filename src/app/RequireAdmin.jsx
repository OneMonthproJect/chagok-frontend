import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { getAccountKind } from '@/shared/lib/tokenStore'
import { PATHS } from '@/app/paths'

// (P1) 서비스 관리자 가드 (09 S-10 「서비스 관리자 전용」, chagok-frontend#128 31-b). 서비스 관리자 화면은 App.jsx에서 이 경로의 자식으로 둔다.
// - 토큰 없음 → 로그인 화면(from). from이 관리자 화면이라 S-01은 「서비스 관리자 로그인」으로 열린다(loginFlow.isAdminReturn).
// - 사장·정비사 토큰 → 홈(S-02). 그 뒤는 RequireAuth(단계 가드)가 본다.
// - 03을 부르지 않는다: 서비스 관리자 토큰은 정비소 API가 403이다(08 0.1 공통 오류). 관리자 계정 상태 확인 API는 08에 없다.
// 화면 가드는 편의이고 막는 것은 서버다(사장·정비사 토큰으로 31~35는 403, 08 X18).
export default function RequireAdmin() {
  const location = useLocation()
  const kind = getAccountKind()

  if (kind === null) {
    return <Navigate to={PATHS.LOGIN} replace state={{ from: location.pathname + location.search }} />
  }
  if (kind !== 'admin') return <Navigate to={PATHS.HOME} replace />
  return <Outlet />
}
