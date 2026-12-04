import { useCallback, useEffect, useState } from 'react'
import { PAGE_SIZE } from '@/shared/lib/paging'
import { getRetentionDue } from './api'
import type { RetentionDuePage, RetentionDueQuery } from './types'

// 08 48 보관 기간 경과 고객 조회 훅 (CONVENTIONS 7장 D-91 모양: { status, data, error, reload }, #134 34-5-b).
// useEffect 안에서 요청, 늦은 응답 무시. 실패해도 자동으로 다시 부르지 않는다 — reload는 사람이 누르거나 49 결과 뒤에만(POL-125).
// 다시 부르는 동안 이전 목록을 그대로 보인다. 한 쪽 10개(shared/lib/paging, P1-보완 chagok-docs#317 — 08 0.1 size 계약 안).
export interface RetentionDueState {
  status: 'loading' | 'success' | 'error'
  data: RetentionDuePage | null
  error: unknown
  /** 지금 data를 요청한 쪽. (P2-E5) 서버가 마지막 쪽으로 맞추면 data.page와 다르다 */
  requestedPage?: number
  /** 지금 data를 요청한 검색어 — 건수·빈 상태 문구는 이 값으로(새 응답을 기다리는 동안 섞이지 않게) */
  query?: string
  reload: () => void
}

/** (P2-E5) query: q(이름·연락처)·sort — 비어 있으면 보내지 않는다(서버 기본) */
export function useRetentionDue(page: number, query: RetentionDueQuery = {}): RetentionDueState {
  const q = query.q?.trim() ?? ''
  const sort = query.sort
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<Omit<RetentionDueState, 'reload'>>({ status: 'loading', data: null, error: null })

  useEffect(() => {
    let current = true
    setState((prev) => ({ ...prev, status: 'loading', error: null }))
    getRetentionDue(page, PAGE_SIZE, { ...(q ? { q } : {}), ...(sort ? { sort } : {}) })
      .then((data) => { if (current) setState({ status: 'success', data, error: null, requestedPage: page, query: q }) })
      .catch((error) => { if (current) setState((prev) => ({ status: 'error', data: prev.data, error })) })
    return () => { current = false }
  }, [page, q, sort, tick])

  const reload = useCallback(() => setTick((n) => n + 1), [])
  return { ...state, reload }
}
