import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { nextOnboardingStep } from '@/features/auth/onboardingFlow'
import { useOnboardingStep } from '@/features/auth/useOnboardingStep'
import { getAccountKind } from '@/shared/lib/tokenStore'
import { PATHS } from '@/app/paths'

// 로그인 가드: 토큰이 없으면 로그인 화면으로. 로그인이 필요한 화면은 App.jsx에서 이 경로의 자식으로 둔다.
// 토큰이 만료·위조되었는지는 서버가 판단하고(401), client가 토큰을 지운 뒤 UnauthorizedRedirect가 로그인으로 보낸다.
// (P1) 단계 가드 (09 S-01 「단계 가드」, 08 0.6): 토큰이 있으면 03을 한 번 불러, 단계(비밀번호 변경·약관 동의)가 남았으면 S-01로 보낸다.
// - 이 가드는 화면 묶음 밖에 한 번 그려지므로 03은 주소를 직접 열거나 새로 고칠 때 부르고, 앱 안에서 화면을 옮길 때는 다시 부르지 않는다.
//   그 사이 서버가 단계를 요구하면(403 PASSWORD_CHANGE_REQUIRED·TERMS_AGREEMENT_REQUIRED) client → UnauthorizedRedirect가 S-01로 보낸다.
// - 03을 기다리는 동안은 화면을 그리지 않는다(단계가 남은 계정에게 업무 화면이 잠깐 보이지 않게).
// - 03이 500·네트워크·단계 403(08 0.6과 다른 응답, client.ts onboardingAllowed)으로 실패하면 화면을 그대로 그린다. 화면 가드는 편의이고 막는 것은 서버다(08 0.6). 401·403 비활성은 client가 처리한다.
// (P1) 서비스 관리자 토큰이면 03을 부르지 않고 S-10으로 보낸다 — 정비소 화면·API는 관리자에게 403이다(08 0.1 공통 오류, #128 31-b).
export default function RequireAuth() {
  const location = useLocation()
  const kind = getAccountKind()
  const { status, data } = useOnboardingStep(kind === 'staff')

  if (kind === null) {
    return <Navigate to={PATHS.LOGIN} replace state={{ from: location.pathname + location.search }} />
  }
  if (kind === 'admin') return <Navigate to={PATHS.ADMIN} replace />
  if (status === 'loading') return null
  if (nextOnboardingStep(data) !== null) return <Navigate to={PATHS.LOGIN} replace />
  return <Outlet />
}
