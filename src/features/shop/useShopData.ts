import { useCallback, useEffect, useRef, useState } from 'react'
import { getBusinessHours, getShopProfile } from './api'
import type { BusinessHours, ShopProfile } from './types'

// 67·69 조회 훅 — CONVENTIONS 7장 D-91 모양 { status, data, error, reload } + 저장 응답으로 바로 바꾸는 replace(68·70 응답이 최신 값).
// 실패해도 다시 보내지 않는다(POL-125). reload는 사람이 누르거나 409 뒤에만.
// refresh는 저장 뒤 배경 재조회 — 폼을 내리지 않고(status 그대로) data만 바꾼다. 실패하면 refreshError만 남긴다(FE1-3).
// 요청 순번(seq) 하나를 reload·refresh·replace가 같이 써서, 늦게 온 옛 응답이 새 값(저장 응답)을 덮지 않는다(FE1-4).
// 폼은 data.version을 저장에 쓰지 않는다 — 값을 받은 시점의 version을 폼이 따로 가진다(FE1-1, ShopProfileForm·BusinessHoursEditor).

export type LoadStatus = 'loading' | 'success' | 'error'

export interface Loaded<T> {
  status: LoadStatus
  data: T | null
  error: unknown
  /** 배경 재조회(refresh) 실패 — 폼은 그대로 두고 안내만 한다 */
  refreshError: unknown
  /** reload()를 부른 횟수 — 폼 key로 쓴다(저장 응답 replace·배경 refresh로는 바뀌지 않음) */
  reloads: number
  reload: () => void
  refresh: () => void
  replace: (data: T) => void
}

function useLoad<T>(load: () => Promise<T>, enabled: boolean): Loaded<T> {
  const [state, setState] = useState<{ status: LoadStatus; data: T | null; error: unknown }>({ status: 'loading', data: null, error: null })
  const [refreshError, setRefreshError] = useState<unknown>(null)
  const [nonce, setNonce] = useState(0)
  const seq = useRef(0)
  const hasData = useRef(false)
  useEffect(() => { hasData.current = state.data !== null }, [state.data]) // 렌더 중 ref 대입 대신 커밋 뒤에
  useEffect(() => {
    if (!enabled) return
    const id = ++seq.current
    setRefreshError(null)
    setState((prev) => ({ ...prev, status: 'loading', error: null }))
    load().then(
      (data) => { if (id === seq.current) setState({ status: 'success', data, error: null }) },
      (error) => { if (id === seq.current) setState((prev) => ({ status: 'error', data: prev.data, error })) },
    )
  }, [enabled, nonce, load])
  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const refresh = useCallback(() => {
    const id = ++seq.current
    setRefreshError(null)
    load().then(
      (data) => { if (id === seq.current) setState({ status: 'success', data, error: null }) },
      (error) => {
        if (id !== seq.current) return
        // 처음 조회가 끝나기 전 refresh가 실패하면 보일 폼이 없다 — 오류(다시 불러오기)로 둔다. 폼이 있으면 안내만
        if (hasData.current) setRefreshError(error)
        else setState({ status: 'error', data: null, error })
      },
    )
  }, [load])
  const replace = useCallback((data: T) => {
    seq.current += 1 // 진행 중인 조회의 늦은 응답은 버린다
    setRefreshError(null)
    setState({ status: 'success', data, error: null })
  }, [])
  return { ...state, refreshError, reloads: nonce, reload, refresh, replace }
}

export function useShopProfile(enabled = true): Loaded<ShopProfile> {
  return useLoad(getShopProfile, enabled)
}

export function useBusinessHours(enabled = true): Loaded<BusinessHours> {
  return useLoad(getBusinessHours, enabled)
}
