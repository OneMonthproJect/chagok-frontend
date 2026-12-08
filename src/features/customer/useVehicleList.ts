// (P2-E5) S-05 「차량」 보기의 차량 목록 훅 (API 74, chagok-docs#335 규약 3장). 모양은 useCustomerSearch와 같다:
// 늦게 온 이전 응답은 버리고, 실패해도 자동으로 다시 부르지 않는다(reload는 사람이 누를 때만, POL-125).
// enabled가 false면(고객 보기) 부르지 않는다.

import { useEffect, useState } from 'react'
import type { ApiError } from '@/shared/api/client'
import { listVehicles } from './api'
import type { VehicleListParams, VehicleListResponse } from './types'

export interface VehicleListState {
  status: 'loading' | 'ready' | 'error'
  data: VehicleListResponse | null
  error: ApiError | null
  /** 지금 화면에 보이는 결과의 검색어 */
  query: string
  /** 지금 화면에 보이는 결과를 요청한 쪽(0부터). 서버가 마지막 쪽으로 맞추면 data.page와 다르다 */
  requestedPage?: number
  /** A5 FE-2: 실패했을 때 그 직전에 보이던(성공한) 결과 — S-05가 둔 채 안내한다. 실패가 아니면 null */
  kept?: VehicleListResponse | null
  /** kept 결과의 검색어(S-05 건수 문구용). `query`는 지금 요청의 검색어 그대로 */
  keptQuery?: string | null
  reload: () => void
}

export function useVehicleList(params: VehicleListParams, enabled = true): VehicleListState {
  const q = params.q?.trim() ?? ''
  const { page = 0, size, includeInactive = false, sort } = params
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState<Omit<VehicleListState, 'reload'>>({ status: 'loading', data: null, error: null, query: q })

  useEffect(() => {
    if (!enabled) return undefined
    let current = true
    setResult((prev) => ({ ...prev, status: 'loading', error: null }))
    listVehicles({ q, page, size, includeInactive, ...(sort ? { sort } : {}) }).then(
      (data) => {
        if (current) setResult({ status: 'ready', data, error: null, query: q, requestedPage: page })
      },
      (error: ApiError) => {
        if (current) {
          // A5 FE-2: 보이던 결과(와 그 검색어)는 kept로 둔다 — 처음부터 실패면 kept 없음
          setResult((prev) => {
            const kept = prev.data ?? prev.kept ?? null
            const keptQuery = prev.data ? prev.query : (prev.keptQuery ?? null)
            return { status: 'error', data: null, error, query: q, requestedPage: page, kept, keptQuery: kept ? keptQuery : null }
          })
        }
      },
    )
    return () => {
      current = false
    }
  }, [enabled, q, page, size, includeInactive, sort, reloadKey])

  return { ...result, reload: () => setReloadKey((key) => key + 1) }
}
