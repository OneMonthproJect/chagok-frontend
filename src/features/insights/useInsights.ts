// 04 운영 지원 조회 훅 (57 브리핑·58 운영 분석). 조회 훅 모양은 CONVENTIONS 7장 D-91 방식 A(features/home useCustomerStats와 같음).
// 늦게 온 이전 응답은 버리고(정리 함수), 실패해도 자동으로 다시 부르지 않는다 — reload는 사람이 누를 때만(POL-125).
// enabled가 false면 부르지 않는다(정비사·관리자에게는 화면이 부르지 않음 — 막는 것은 서버 403).

import { useEffect, useState } from 'react'
import type { ApiError } from '@/shared/api/client'
import { getBriefing, getReport } from './api'
import type { BriefingResponse, ReportQuery, ReportResponse } from './types'

export interface QueryState<T> {
  status: 'idle' | 'loading' | 'ready' | 'error'
  data: T | null
  error: ApiError | null
  reload: () => void
}

function useQuery<T>(load: () => Promise<T>, key: string, enabled: boolean): QueryState<T> {
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState<Omit<QueryState<T>, 'reload'>>({ status: enabled ? 'loading' : 'idle', data: null, error: null })

  useEffect(() => {
    if (!enabled) {
      setResult({ status: 'idle', data: null, error: null })
      return
    }
    let current = true
    // 다시 부르는 동안 보이던 값은 둔다(기간을 바꿔도 화면이 비지 않게, 흐리게 표시는 화면 몫)
    setResult((prev) => ({ status: 'loading', data: prev.data, error: null }))
    load().then(
      (data) => { if (current) setResult({ status: 'ready', data, error: null }) },
      (error: ApiError) => { if (current) setResult({ status: 'error', data: null, error }) },
    )
    return () => { current = false }
    // load는 key로 바뀐다(값이 같으면 다시 부르지 않음)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, reloadKey])

  return { ...result, reload: () => setReloadKey((k) => k + 1) }
}

export function useBriefing(enabled: boolean): QueryState<BriefingResponse> {
  return useQuery(getBriefing, 'briefing', enabled)
}

export function useReport(query: ReportQuery, enabled = true): QueryState<ReportResponse> {
  const key = `${query.from ?? ''}|${query.to ?? ''}`
  return useQuery(() => getReport(query), key, enabled)
}
