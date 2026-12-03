import { useCallback, useEffect, useState } from 'react'
import { getToken } from '@/shared/lib/tokenStore'
import { getMe } from './api'
import type { Me } from './types'

// 08 03으로 S-01의 남은 단계를 읽을 계정 상태를 가져온다 (09 S-01 「단계 가드」, 08 0.6). 로그인 가드(app)와 S-01(pages)이 같이 쓴다.
// 조회 훅 모양은 CONVENTIONS 7장 D-91: { status, data, error, reload }.
// - 단계는 서버(03)가 정하고, 쓰는 쪽이 nextOnboardingStep(data)로 읽기만 한다.
// - sessionKey(로그인 한 번·S-01 이동 한 번)가 같은 동안만 직전 data를 남긴다 — reload() 중에도 단계 화면이 사라지지 않게.
//   sessionKey가 바뀌면(로그아웃·다른 계정 로그인·401·403으로 다시 옴) 앞 계정의 data를 버린다(남의 단계를 보이지 않음).
//   data를 다시 불러오는 동안(status 'loading') 쓸지는 화면이 정한다(D-91 ③).
// - 실패해도 다시 보내지 않는다. reload는 사람이 누르거나 단계 하나를 마쳤을 때만(POL-125). 401·403 비활성은 client가 로그인 화면으로 보내고,
//   03의 단계 403(08 0.6과 다른 응답)은 보내지 않고 error로 남는다(client.ts onboardingAllowed — 반복 이동 방지).
// 사용: const { status, data, error, reload } = useOnboardingStep(enabled, sessionKey)
//   enabled가 false(토큰 없음)면 03을 부르지 않고 status 'idle'.

export type OnboardingStatus = 'idle' | 'loading' | 'success' | 'error'

interface Result {
  sessionKey: string
  nonce: number
  ok: boolean
  data: Me | null
  error: unknown
}

export interface OnboardingState {
  status: OnboardingStatus
  /** 이번 sessionKey에서 받은 마지막 03 응답 (다시 부르는 중이면 직전 값) */
  data: Me | null
  /** 이번 요청이 실패했을 때만 */
  error: unknown
  reload: () => void
}

export function useOnboardingStep(enabled: boolean, sessionKey = ''): OnboardingState {
  const [nonce, setNonce] = useState(0)
  const [result, setResult] = useState<Result | null>(null)

  useEffect(() => {
    if (!enabled) return
    let current = true
    getMe()
      .then((data) => { if (current) setResult({ sessionKey, nonce, ok: true, data, error: null }) })
      .catch((error) => {
        // 토큰이 사라졌으면(401 AUTH_REQUIRED·403 ACCOUNT_INACTIVE·SHOP_SUSPENDED) client가 이미 이유(reason)를 붙여 로그인 화면으로 보냈다.
        // 여기서 상태를 바꿔 다시 그리면 로그인 가드의 「토큰 없음」 이동이 그 이유를 덮어쓰므로 아무것도 하지 않는다.
        if (current && getToken() !== null) {
          setResult((prev) => ({ sessionKey, nonce, ok: false, data: prev?.sessionKey === sessionKey ? prev.data : null, error }))
        }
      })
    return () => { current = false }
  }, [enabled, sessionKey, nonce])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const sameSession = enabled && result !== null && result.sessionKey === sessionKey
  const settled = sameSession && result.nonce === nonce
  const status: OnboardingStatus = !enabled ? 'idle' : !settled ? 'loading' : result.ok ? 'success' : 'error'
  return {
    status,
    data: sameSession ? result.data : null,
    error: status === 'error' ? result?.error ?? null : null,
    reload,
  }
}
