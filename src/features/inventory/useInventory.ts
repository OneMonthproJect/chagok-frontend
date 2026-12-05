import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '@/shared/api/client'
import { getMovements, getPart, getParts, getVisitParts } from './api'
import type { MovementListResponse, Part, PartListParams, PartListResponse, VisitPartsResponse } from './types'

// 75·76·82 조회 훅 (CONVENTIONS 7장 D-91 모양): useEffect 안에서 요청, 늦은 응답 무시, { status, data, error, reload }.
// 실패해도 자동으로 다시 부르지 않는다 — reload는 사람이 누를 때만(05 POL-125). 다시 부르는 동안 이전 값을 그대로 보인다.
// 404 NOT_FOUND(없는 부품·다른 정비소 부품, 격리)는 조회 실패와 나눠 'notFound'로 돌려준다(D-91 ②) — 다시 불러와도 성공할 수 없다.
export interface LoadState<T> {
  status: 'idle' | 'loading' | 'success' | 'notFound' | 'error'
  data: T | null
  error: unknown
  reload: () => void
}

function useLoad<T>(load: (() => Promise<T>) | null, key: string): LoadState<T> {
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<Omit<LoadState<T>, 'reload'>>({ status: load ? 'loading' : 'idle', data: null, error: null })

  useEffect(() => {
    if (!load) {
      setState({ status: 'idle', data: null, error: null })
      return undefined
    }
    let current = true
    setState((prev) => ({ ...prev, status: 'loading', error: null }))
    load()
      .then((data) => { if (current) setState({ status: 'success', data, error: null }) })
      .catch((error) => {
        if (!current) return
        if (error instanceof ApiError && error.code === 'NOT_FOUND') setState({ status: 'notFound', data: null, error })
        else setState((prev) => ({ status: 'error', data: prev.data, error }))
      })
    return () => { current = false }
    // key가 요청 조건 전부다(load는 매 렌더 새 함수)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick])

  const reload = useCallback(() => setTick((n) => n + 1), [])
  return { ...state, reload }
}

/** 75 목록 */
export function useParts(params: PartListParams): LoadState<PartListResponse> {
  const key = JSON.stringify([params.q ?? '', params.category ?? '', params.stock ?? '', params.active ?? true, params.page ?? 0, params.size ?? null])
  return useLoad(() => getParts(params), key)
}

/** 76 상세. partId가 null이면 부르지 않는다 */
export function usePart(partId: number | null): LoadState<Part> {
  return useLoad(partId == null ? null : () => getPart(partId), String(partId))
}

/** 82 이동 이력 한 쪽. partId가 null이면 부르지 않는다 */
export function useMovements(partId: number | null, page: number, size: number): LoadState<MovementListResponse> {
  return useLoad(partId == null ? null : () => getMovements(partId, { page, size }), `${partId}:${page}:${size}`)
}

/** 83 방문 사용 부품. 둘 중 하나라도 null(주소 형식이 아님)이면 부르지 않는다. 404 = 'notFound' */
export function useVisitParts(vehicleId: number | null, visitKey: string | null): LoadState<VisitPartsResponse> {
  return useLoad(vehicleId == null || visitKey == null ? null : () => getVisitParts(vehicleId, visitKey), `${vehicleId}|${visitKey}`)
}

/** 부품 고르기 검색 — 입력이 멈춘 뒤 0.3초에 75(활성만, 10개)를 부른다. 검색어가 비면 부르지 않는다(idle) */
export const PART_SEARCH_SIZE = 10
export function usePartSearch(query: string): LoadState<PartListResponse> & { query: string } {
  const [debounced, setDebounced] = useState(query.trim())
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300)
    return () => clearTimeout(timer)
  }, [query])
  const state = useLoad(debounced === '' ? null : () => getParts({ q: debounced, size: PART_SEARCH_SIZE }), debounced)
  return { ...state, query: debounced }
}
