// 고객 집계 숫자 (08 30, S-02 하단 카드). 조회 훅 모양은 CONVENTIONS 7장 D-91 방식 A.
// 기간(from·to)이 바뀌면 한 번 부르고, 늦게 온 이전 기간의 응답은 버린다(정리 함수).
// 실패해도 자동으로 다시 부르지 않는다 — reload는 사람이 [다시 시도]를 누를 때만(POL-125).

import { useEffect, useState } from 'react'
import type { ApiError } from '@/shared/api/client'
import { getCustomerStats } from './api'
import type { CustomerStats, CustomerStatsQuery } from './types'

export interface CustomerStatsResult {
  status: 'loading' | 'ready' | 'error'
  data: CustomerStats | null
  error: ApiError | null
  reload: () => void
}

type Result = Omit<CustomerStatsResult, 'reload'>
const LOADING: Result = { status: 'loading', data: null, error: null }

export function useCustomerStats(query: CustomerStatsQuery): CustomerStatsResult {
  const { from, to } = query
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState<Result>(LOADING)

  useEffect(() => {
    let current = true
    setResult(LOADING)
    getCustomerStats({ from, to }).then(
      (data) => { if (current) setResult({ status: 'ready', data, error: null }) },
      (error: ApiError) => { if (current) setResult({ status: 'error', data: null, error }) },
    )
    return () => { current = false }
  }, [from, to, reloadKey])

  return { ...result, reload: () => setReloadKey((key) => key + 1) }
}
