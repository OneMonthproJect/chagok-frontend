import { useCallback, useEffect, useRef, useState } from 'react'
import { getBusinessHours, getShopProfile } from './api'
import type { BusinessHours, ShopProfile } from './types'

// 67·69 조회 훅 — CONVENTIONS 7장 D-91 모양 { status, data, error, reload } + 저장 응답으로 바로 바꾸는 replace(68·70 응답이 최신 값).
// 실패해도 다시 보내지 않는다(POL-125). reload는 사람이 누르거나 409 뒤에만.

export type LoadStatus = 'loading' | 'success' | 'error'

export interface Loaded<T> {
  status: LoadStatus
  data: T | null
  error: unknown
  /** reload()를 부른 횟수 — 폼 key로 쓴다(저장 응답 replace로는 바뀌지 않음) */
  reloads: number
  reload: () => void
  replace: (data: T) => void
}

function useLoad<T>(load: () => Promise<T>, enabled: boolean): Loaded<T> {
  const [state, setState] = useState<{ status: LoadStatus; data: T | null; error: unknown }>({ status: 'loading', data: null, error: null })
  const [nonce, setNonce] = useState(0)
  const seq = useRef(0)
  useEffect(() => {
    if (!enabled) return
    const id = ++seq.current
    setState((prev) => ({ ...prev, status: 'loading', error: null }))
    load().then(
      (data) => { if (id === seq.current) setState({ status: 'success', data, error: null }) },
      (error) => { if (id === seq.current) setState((prev) => ({ status: 'error', data: prev.data, error })) },
    )
  }, [enabled, nonce, load])
  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const replace = useCallback((data: T) => setState({ status: 'success', data, error: null }), [])
  return { ...state, reloads: nonce, reload, replace }
}

export function useShopProfile(enabled = true): Loaded<ShopProfile> {
  return useLoad(getShopProfile, enabled)
}

export function useBusinessHours(enabled = true): Loaded<BusinessHours> {
  return useLoad(getBusinessHours, enabled)
}
