import { useCallback, useEffect, useState } from 'react'
import type { ApiError } from '@/shared/api/client'
import { getConsentHistory } from './api'
import type { ConsentHistoryEntry } from './types'

// (P2-B5) API 66 동의 이력 조회 훅 (CONVENTIONS 7장 D-91 모양). 늦게 온 응답은 버리고, 실패해도 자동으로 다시 부르지 않는다 —
// reload는 사람이 누를 때만(POL-125). 404(없는 고객·남의 고객)는 조회 실패와 나눠 'notFound'로 돌려준다.
export interface ConsentHistoryState {
  status: 'loading' | 'ready' | 'notFound' | 'error'
  data: ConsentHistoryEntry[] | null
  error: ApiError | null
  reload: () => void
}

export function useConsentHistory(customerId: number): ConsentHistoryState {
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<Omit<ConsentHistoryState, 'reload'>>({ status: 'loading', data: null, error: null })

  useEffect(() => {
    let current = true
    setState({ status: 'loading', data: null, error: null })
    getConsentHistory(customerId).then(
      (data) => {
        if (current) setState({ status: 'ready', data, error: null })
      },
      (error: ApiError) => {
        if (!current) return
        setState({ status: error.code === 'NOT_FOUND' ? 'notFound' : 'error', data: null, error })
      },
    )
    return () => {
      current = false
    }
  }, [customerId, tick])

  const reload = useCallback(() => setTick((n) => n + 1), [])
  return { ...state, reload }
}
