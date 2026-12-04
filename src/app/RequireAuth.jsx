import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { logout } from '@/features/auth/api'
import MeProvider from '@/features/auth/MeProvider.jsx'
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
// - (07-1 B안, chagok-docs#315 ⑤) 03이 500·네트워크·단계 403(08 0.6과 다른 응답, client.ts onboardingAllowed)으로 실패하면
//   보호 화면 대신 오류 안내 + [다시 불러오기] + [로그아웃]을 그린다. 자동 로그아웃·자동 재호출은 없다(POL-125, 다시 부르는 것은 사람).
//   메뉴·머리 없이 그려지므로 로그아웃 버튼을 이 화면에 둔다(PM ⑤ — 새 화면·새 흐름 없이 머리의 로그아웃과 같은 동작).
//   막는 것은 여전히 서버다(08 0.6). 401·403 비활성·정지는 client가 토큰을 지우고 S-01로 보낸다.
// - 03 성공 값은 MeProvider로 넘겨 앱 틀(머리·메뉴·화면)이 다시 부르지 않는다 — 새로 고침당 03 한 번.
// (P1) 서비스 관리자 토큰이면 03을 부르지 않고 S-10으로 보낸다 — 정비소 화면·API는 관리자에게 403이다(08 0.1 공통 오류, #128 31-b).
export default function RequireAuth() {
  const location = useLocation()
  const kind = getAccountKind()
  const { status, data, reload } = useOnboardingStep(kind === 'staff')
  // 사람이 [다시 불러오기]를 누른 뒤 응답을 기다리는 동안은 빈 화면 대신 오류 안내를 그대로 두고 버튼만 막는다(멈춘 것처럼 보이지 않게).
  // 03을 다시 부르는 것은 이 버튼뿐이라(가드는 sessionKey를 쓰지 않음) 한 번 누른 뒤의 loading은 늘 다시 불러오는 중이다.
  const [retrying, setRetrying] = useState(false)
  const handleReload = useCallback(() => {
    setRetrying(true)
    reload()
  }, [reload])

  if (kind === null) {
    return <Navigate to={PATHS.LOGIN} replace state={{ from: location.pathname + location.search }} />
  }
  if (kind === 'admin') return <Navigate to={PATHS.ADMIN} replace />
  if (status === 'loading') return retrying ? <MeLoadError onReload={handleReload} reloading /> : null
  if (status === 'error') return <MeLoadError onReload={handleReload} />
  if (nextOnboardingStep(data) !== null) return <Navigate to={PATHS.LOGIN} replace />
  return (
    <MeProvider me={data}>
      <Outlet />
    </MeProvider>
  )
}

// 03 실패 화면. 모양·초점은 RouteErrorPage(메뉴 없는 공통 오류, AppLayout.css의 .not-found)와 같다.
// 문구는 09 S-01 「단계 가드」. client의 네트워크 기본 문구(「저장됐는지…」)는 조회에 맞지 않아 쓰지 않는다. 오류 내용은 보이지 않는다.
function MeLoadError({ onReload, reloading = false }) {
  const navigate = useNavigate()
  const headingRef = useRef(null)

  // 처음 그릴 때와 다시 불러오기가 또 실패했을 때 제목으로 초점(누른 버튼이 막히며 초점을 잃으므로)
  useEffect(() => {
    if (!reloading) headingRef.current?.focus()
  }, [reloading])

  const handleLogout = () => {
    logout()
    navigate(PATHS.LOGIN, { replace: true, state: { reason: 'logout' } })
  }

  return (
    <section className="not-found" role="alert">
      <h1 className="route-error__title" tabIndex={-1} ref={headingRef}>
        계정 정보를 불러오지 못했습니다.
      </h1>
      <p>다시 불러오거나, 로그아웃한 뒤 다시 로그인해 주세요.</p>
      <div className="route-error__actions">
        <button type="button" className="not-found__link" onClick={onReload} disabled={reloading}>
          {reloading ? '불러오는 중…' : '다시 불러오기'}
        </button>
        <button type="button" className="not-found__link not-found__link--subtle" onClick={handleLogout}>
          로그아웃
        </button>
      </div>
    </section>
  )
}
