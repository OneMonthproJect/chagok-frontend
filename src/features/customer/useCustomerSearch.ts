// 08 05 검색을 화면에서 쓰는 훅 (S-05 목록, VehiclePicker). 검색어 입력이 멈춘 뒤 0.3초에 부르고,
// 늦게 온 이전 응답은 버린다(마지막 요청의 결과만 보인다). 실패해도 자동으로 다시 부르지 않는다 — reload는 사람이 누를 때만(POL-125).

import { useEffect, useRef, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ApiError } from '@/shared/api/client'
import { queryClient } from '@/shared/api/queryClient'
import { searchCustomers } from './api'
import { SEARCH_DELAY_MS } from './searchFlow'
import type { CustomerSearchResponse } from './types'

export interface CustomerSearchState {
  status: 'loading' | 'ready' | 'error'
  data: CustomerSearchResponse | null
  error: ApiError | null
  /** 지금 화면에 보이는 결과의 검색어 (입력 중인 값과 다를 수 있음) */
  query: string
  /** 지금 화면에 보이는 결과를 요청한 쪽(0부터). (P2-E5) 서버가 마지막 쪽으로 맞추면 data.page와 다르다 */
  requestedPage?: number
  /** A5 FE-2: 실패했을 때 그 직전에 보이던(성공한) 결과. S-05는 이것을 둔 채 오류를 안내한다(09 0장 「보이던 쪽을 둔 채」). 실패가 아니면 null */
  kept?: CustomerSearchResponse | null
  /** kept 결과의 검색어(S-05 건수 문구용). `query`는 늘 지금 요청의 검색어 그대로다 — VehiclePicker가 보기 모드를 정하는 값이라 바꾸지 않는다 */
  keptQuery?: string | null
  reload: () => void
}

/** 입력이 delay 동안 멈춘 뒤의 값 */
export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/**
 * delay: 검색어가 이미 멈춘 값(예: URL에 반영된 검색어)이면 0. includeInactive(P1, S-05 토글)·sort(P2-E5, `필드,방향`)는 08 05 쿼리 그대로.
 * sort를 주지 않으면 보내지 않는다(서버 기본 최근 등록순). enabled가 false면(S-05 「차량」 보기, P2-E5) 부르지 않는다.
 *
 * 서버 상태 캐시(TanStack Query, shared/api/queryClient — 개선가이드 프론트_2 06): 같은 조건(검색어·쪽·크기·비활성 포함·정렬)을
 * 30초 안에 다시 열면 서버에 묻지 않고 바로 보인다(목록 → 고객 상세 → 뒤로). 조건이 바뀌는 동안에는 이전 목록을 그대로 두고(흐리게) 새 결과로 바꾼다.
 * 늦게 온 이전 조건의 응답은 쓰지 않는다(조건마다 캐시 칸이 다름). 반환 모양은 전과 같다(화면 코드는 그대로).
 */
export function useCustomerSearch(
  query: string,
  page = 0,
  size?: number,
  delay = SEARCH_DELAY_MS,
  includeInactive = false,
  sort?: string,
  enabled = true,
): CustomerSearchState {
  const debouncedQuery = useDebouncedValue(query.trim(), delay)
  const params = { q: debouncedQuery, page, size, includeInactive, ...(sort ? { sort } : {}) }
  const result = useQuery<CustomerSearchResponse, ApiError>(
    {
      queryKey: ['customers', 'search', params],
      queryFn: () => searchCustomers(params),
      enabled,
      placeholderData: keepPreviousData,
    },
    queryClient,
  )

  // 지금 보이는 결과가 어느 조건의 것인지: 이전 목록을 잠깐 보이는 중이면 이전 조건
  const shown = result.isPlaceholderData ? lastParams.get(result.data) : params
  if (result.data && !result.isPlaceholderData) lastParams.set(result.data, params)
  // 마지막으로 성공해 보였던 결과(실패 때 kept로 돌려준다)
  const lastGood = useRef<{ data: CustomerSearchResponse; q: string } | null>(null)
  if (result.data && !result.isError) lastGood.current = { data: result.data, q: shown?.q ?? debouncedQuery }
  const kept = result.isError ? lastGood.current : null
  const status: CustomerSearchState['status'] = result.isFetching || result.isPending ? 'loading' : result.isError ? 'error' : 'ready'

  return {
    status,
    data: result.isError ? null : (result.data ?? null),
    error: result.isError ? result.error : null,
    kept: kept?.data ?? null,
    keptQuery: kept?.q ?? null,
    query: shown?.q ?? debouncedQuery,
    ...(result.data || result.isError ? { requestedPage: shown?.page ?? page } : {}),
    reload: () => {
      void result.refetch()
    },
  }
}

// 응답 객체 → 그 응답을 요청한 조건 (이전 목록을 보이는 동안 query·requestedPage를 이전 값으로 돌려주려고)
const lastParams = new WeakMap<object, { q: string; page: number }>()
