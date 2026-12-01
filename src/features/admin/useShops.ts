// 08 31 정비소 목록을 화면에서 쓰는 훅 (S-10, CONVENTIONS 7장 D-91 방식 A: { status, data, error, reload }).
// 실패해도 자동으로 다시 부르지 않는다 — reload는 사람이 누르거나 33·34·35 결과 뒤 화면이 부를 때만(POL-125).
// 다시 부르는 동안·실패해도 이전 목록을 남겨 화면이 깜빡이지 않게 한다.

import { useEffect, useState } from 'react'
import type { ApiError } from '@/shared/api/client'
import { listShops } from './api'
import type { ShopSummary } from './types'

export interface ShopsState {
  status: 'loading' | 'ready' | 'error'
  data: ShopSummary[] | null
  error: ApiError | null
  reload: () => void
}

export function useShops(): ShopsState {
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState<Omit<ShopsState, 'reload'>>({ status: 'loading', data: null, error: null })

  useEffect(() => {
    let current = true
    setResult((prev) => ({ ...prev, status: 'loading', error: null }))
    listShops().then(
      (data) => {
        if (current) setResult({ status: 'ready', data, error: null })
      },
      (error: ApiError) => {
        if (current) setResult((prev) => ({ status: 'error', data: prev.data, error }))
      },
    )
    return () => {
      current = false
    }
  }, [reloadKey])

  return { ...result, reload: () => setReloadKey((key) => key + 1) }
}
