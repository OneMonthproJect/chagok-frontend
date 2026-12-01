import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { onUnauthorized } from '@/shared/api/client'
import { PATHS } from '@/app/paths'
import { unauthorizedState } from '@/app/unauthorizedState'

// client가 로그인 화면으로 보낼 응답을 받으면 S-01로 보낸다 (05 POL-126, 08 0.2 표, 09 S-01 「단계 가드」).
// - expired(401 AUTH_REQUIRED, 토큰은 client가 이미 지움): reason 'expired' → 「다시 로그인해 주세요.」, from = 401이 난 화면 (D-68)
// - inactive(403 ACCOUNT_INACTIVE, 토큰은 client가 이미 지움): reason 'inactive' → 「사용할 수 없는 계정입니다. …」
// - onboarding(403 PASSWORD_CHANGE_REQUIRED·TERMS_AGREEMENT_REQUIRED, 토큰 유지): reason 'onboarding' → S-01이 03을 다시 불러 남은 단계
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
      navigate(PATHS.LOGIN, { replace: true, state: unauthorizedState(locationRef.current, PATHS.LOGIN, reason) })
    }),
    [navigate],
  )
  return null
}
