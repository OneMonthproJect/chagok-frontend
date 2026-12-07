import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { onUnauthorized } from '@/shared/api/client'
import { PATHS } from '@/app/paths'
import { otherTabLogoutState, unauthorizedState } from '@/app/unauthorizedState'
import { restartAppAt } from '@/app/restartApp'
import { onTokenChangedElsewhere } from '@/shared/lib/tokenStore'

// client가 로그인 화면으로 보낼 응답을 받으면 S-01로 보낸다 (05 POL-126, 08 0.2 표, 09 S-01 「단계 가드」).
// - expired(401 AUTH_REQUIRED, 토큰은 client가 이미 지움): reason 'expired' → 「다시 로그인해 주세요.」, from = 401이 난 화면 (D-68)
// - inactive(403 ACCOUNT_INACTIVE, 토큰은 client가 이미 지움): reason 'inactive' → 「사용할 수 없는 계정입니다. …」
// - suspended(403 SHOP_SUSPENDED, 토큰은 client가 이미 지움): reason 'suspended' → 「정지된 정비소입니다. …」
// - onboarding(403 PASSWORD_CHANGE_REQUIRED·TERMS_AGREEMENT_REQUIRED·(P2-E1) SHOP_PROFILE_REQUIRED, 토큰 유지): reason 'onboarding' → S-01이 03을 다시 불러 남은 단계
//   이미 S-01이면 이동하지 않는다(새 이동이 입력 중인 단계 폼을 비움, #285). 그때는 LoginPage가 같은 화면에서 03을 다시 부른다
// 다른 탭에서 토큰이 바뀌면 (D-90, 05 POL-12, 09 S-01, chagok-frontend#136):
// - 지워짐: 401과 같은 방식으로 S-01, reason 'other-tab-logout' → 「다른 탭에서 로그아웃했습니다.」 (S-01 단계 화면에서도)
// - 다른 토큰: 화면 상태를 모두 버리도록 페이지를 새로 불러 그 계정으로 S-02부터(S-01 안내 없음). 작성 중 입력은 남지 않는다
export default function UnauthorizedRedirect() {
  const navigate = useNavigate()
  const location = useLocation()
  // 화면을 옮길 때마다 구독을 다시 하지 않도록, 지금 위치는 ref로 읽는다
  const locationRef = useRef(location)
  useEffect(() => {
    locationRef.current = location
  }, [location])

  useEffect(
    () => onUnauthorized((reason) => {
      const state = unauthorizedState(locationRef.current, PATHS.LOGIN, reason)
      if (state === null) return // 이미 S-01에서 온 단계 403: 이동하지 않는다(폼 유지). S-01(LoginPage)이 03을 다시 부른다 (#285)
      navigate(PATHS.LOGIN, { replace: true, state })
    }),
    [navigate],
  )

  useEffect(
    () => onTokenChangedElsewhere((change) => {
      if (change === 'switched') {
        restartAppAt(PATHS.HOME)
        return
      }
      // 이미 S-01이어도 다시 보낸다: 비밀번호 변경·약관 단계 화면(토큰 있음)이 토큰 없이 남지 않게.
      // 같은 경로라도 location.key가 바뀌어 LoginPage가 로그인 폼과 안내로 다시 그려진다
      navigate(PATHS.LOGIN, { replace: true, state: otherTabLogoutState(locationRef.current, PATHS.LOGIN) })
    }),
    [navigate],
  )
  return null
}
