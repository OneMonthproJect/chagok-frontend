// 로그인 화면(S-01)으로 보낼 때 넘기는 router state (D-68, 08 0.2 표). UnauthorizedRedirect가 쓰고, 화면 없이 테스트한다.

import type { AuthRedirectReason } from '@/shared/api/client'

export interface CurrentLocation {
  pathname: string
  search?: string
  /** 지금 화면의 router state. 로그인 화면이면 앞선 이동이 남긴 안내·from이 들어 있다 */
  state?: unknown
}

export type LoginRedirectState =
  | { reason: 'expired'; from?: string }
  | { reason: 'inactive' }
  | { reason: 'suspended' }
  | { reason: 'onboarding' }
  | { reason: 'other-tab-logout'; from?: string }

/**
 * - expired(401): from은 401이 난 화면(쿼리 포함). 로그인 화면에서 난 401이면 from을 넘기지 않는다 (D-68).
 *   단, 앞선 401·다른 탭 로그아웃으로 이미 로그인 화면에 와 있으면 그 state(안내·from)를 그대로 둔다 —
 *   동시에 보낸 요청의 401이 늦게 와도 돌아갈 화면이 지워지지 않게
 * - inactive(403 ACCOUNT_INACTIVE): 쓸 수 없는 계정이라 돌아갈 곳(from)을 넘기지 않는다. 로그인 화면이 안내를 보인다 (09 S-01)
 * - suspended(403 SHOP_SUSPENDED, P2 S6): 정지된 정비소라 돌아갈 곳(from)을 넘기지 않는다. 로그인 화면이 안내를 보인다 (09 S-01)
 * - onboarding(403 PASSWORD_CHANGE_REQUIRED·TERMS_AGREEMENT_REQUIRED·(P2-E1) SHOP_PROFILE_REQUIRED): S-01이 03을 다시 불러 남은 단계를 보인다.
 *   단계를 마치면 S-02로 가므로 from을 넘기지 않는다 (09 S-01)
 *   이미 S-01이면 null(이동하지 않음): 새 이동은 location.key를 바꿔 입력 중인 단계 폼을 비운다 (#285, 05 POL-122). 03은 S-01이 다시 부른다
 */
export function unauthorizedState(location: CurrentLocation, loginPath: string, reason: AuthRedirectReason = 'expired'): LoginRedirectState | null {
  if (reason === 'inactive') return { reason: 'inactive' }
  if (reason === 'suspended') return { reason: 'suspended' }
  if (reason === 'onboarding') return location.pathname === loginPath ? null : { reason: 'onboarding' }
  if (location.pathname === loginPath) return earlierLogoutState(location.state) ?? { reason: 'expired' }
  return { reason: 'expired', from: location.pathname + (location.search ?? '') }
}

/** 로그인 화면에 앞선 401·다른 탭 로그아웃이 남긴 state가 있으면 그것, 없으면 null */
function earlierLogoutState(state: unknown): LoginRedirectState | null {
  if (typeof state !== 'object' || state === null) return null
  const { reason, from } = state as { reason?: unknown; from?: unknown }
  if (reason !== 'expired' && reason !== 'other-tab-logout') return null
  return typeof from === 'string' ? { reason, from } : { reason }
}

/**
 * 다른 탭에서 로그아웃(토큰 지움)했을 때 (D-90, 09 S-01). 401과 같은 방식으로 from을 남긴다(로그인 화면이면 넘기지 않음).
 */
export function otherTabLogoutState(location: CurrentLocation, loginPath: string): LoginRedirectState {
  if (location.pathname === loginPath) return { reason: 'other-tab-logout' }
  return { reason: 'other-tab-logout', from: location.pathname + (location.search ?? '') }
}
