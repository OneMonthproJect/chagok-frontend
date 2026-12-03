// 08 11 방문 단위 정비 이력을 화면에서 쓰는 훅 (S-07·공통 「정비 이력」 대화상자).
// P1-보완(chagok-docs#317): 「더 보기」 대신 한 쪽 10개 + 쪽 번호(shared/lib/paging PAGE_SIZE, 08 11 size 계약 안 — 기본 20·최대 50).
// - 차량이나 필터가 바뀌면 1쪽부터 다시 받는다. 쪽을 옮기는 동안에는 지금 쪽을 그대로 보이고(pageLoading) 쪽 번호를 막는다(겹친 요청 없음).
// - 늦게 온 이전 응답(차량·필터·쪽이 그사이 바뀜)은 버린다(generation).
// - 실패해도 자동으로 다시 부르지 않는다 — reload·goToPage는 사람이 누를 때만(POL-125).
//   404 NOT_FOUND(없는 차량·다른 정비소 차량, X2)는 'notFound', 그 밖의 실패는 'error'.
//   다른 쪽으로 옮기다 실패하면 보이던 쪽을 그대로 두고 pageError로 알린다(다시 누르면 다시 부름).
// - reload는 지금 보이는 쪽을 처음 부를 때처럼 다시 받는다(status 'loading' → 'ready'·'error'). S-07 기록 수정 409 처리가 이 상태를 본다.
//   보이는 쪽이 없으면(오류 상태) 받으려던 쪽을 다시 받는다(0쪽으로 돌아가지 않음).
// - 받은 쪽이 비었는데 전체가 있으면(그사이 줄어 쪽 수가 줄었음) 마지막 쪽으로 옮긴다.
// - P1-보완 03-2: filter(itemId·from·to, 선택)를 주면 서버가 거른 결과를 받는다(받은 쪽만 화면에서 거르지 않음).

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ApiError } from '@/shared/api/client'
import { PAGE_SIZE } from '@/shared/lib/paging'
import { getVisits } from './api'
import type { Visit, VisitListParams, VisitListResponse } from './types'

/** 11 필터(03-2). 비어 있는 값은 보내지 않는다 */
export type VisitFilter = Pick<VisitListParams, 'itemId' | 'from' | 'to'>

export interface VisitHistoryState {
  status: 'loading' | 'ready' | 'notFound' | 'error'
  /** 지금 보이는 쪽의 방문 */
  visits: Visit[]
  /** 지금 보이는 쪽의 응답 (page·size·totalElements·totalPages·visitCount) */
  last: VisitListResponse | null
  error: ApiError | null
  /** 다른 쪽을 받는 중 */
  pageLoading: boolean
  /** 다른 쪽으로 옮기다 실패 (보이던 쪽은 그대로) */
  pageError: ApiError | null
  reload: () => void
  goToPage: (page: number) => void
}

type Result = Omit<VisitHistoryState, 'reload' | 'goToPage'>

const EMPTY: Result = { status: 'loading', visits: [], last: null, error: null, pageLoading: false, pageError: null }

/** vehicleId가 null(주소가 양의 정수가 아님)이면 부르지 않고 'notFound' */
export function useVisitHistory(vehicleId: number | null, filter: VisitFilter = {}): VisitHistoryState {
  // 객체가 렌더마다 새로 만들어져도 값이 같으면 다시 부르지 않게 값으로 비교한다
  const filterKey = `${filter.itemId ?? ''}|${filter.from ?? ''}|${filter.to ?? ''}`
  const queryKey = `${vehicleId ?? ''}#${filterKey}`
  // 쪽은 차량·필터 묶음(queryKey)마다 따로 — 묶음이 바뀌면 0쪽
  // try는 같은 쪽을 다시 누를 때(쪽 이동 실패 뒤) 다시 부르게 하는 값
  const [pageState, setPageState] = useState({ key: queryKey, page: 0, try: 0 })
  // 묶음이 바뀌면 그 자리에서 0쪽으로 되돌린다(예전 묶음으로 돌아와도 예전 쪽이 되살아나지 않게 — 렌더 중 상태 맞추기)
  if (pageState.key !== queryKey) setPageState({ key: queryKey, page: 0, try: 0 })
  const page = pageState.key === queryKey ? pageState.page : 0
  const pageTry = pageState.key === queryKey ? pageState.try : 0
  const [result, setResult] = useState<Result>(vehicleId == null ? { ...EMPTY, status: 'notFound' } : EMPTY)
  const generation = useRef(0)
  const shownKey = useRef<string | null>(null)
  // reload로 부르는 중이면 쪽 이동이 아니라 처음 부르기처럼 다룬다
  const reloading = useRef(false)

  useEffect(() => {
    generation.current += 1
    const mine = generation.current
    if (vehicleId == null) {
      shownKey.current = null
      setResult({ ...EMPTY, status: 'notFound' })
      return
    }
    // 같은 묶음에서 쪽만 옮기면 지금 쪽을 둔 채 받는다. 묶음이 바뀌거나 reload면 처음부터
    const paging = shownKey.current === queryKey && !reloading.current
    reloading.current = false
    setResult((prev) => (paging && prev.status === 'ready' ? { ...prev, pageLoading: true, pageError: null } : EMPTY))
    getVisits(vehicleId, { ...filterParams(filterKey), page, size: PAGE_SIZE }).then(
      (data) => {
        if (generation.current !== mine) return
        // 그사이 줄어 이 쪽이 비었으면 마지막 쪽으로(한 번에 끝남 — 마지막 쪽이 이 쪽이면 그대로 보인다)
        if (data.items.length === 0 && data.totalElements > 0 && page > 0 && data.totalPages - 1 < page) {
          setPageState((prev) => ({ key: queryKey, page: Math.max(data.totalPages - 1, 0), try: prev.try }))
          return
        }
        shownKey.current = queryKey
        setResult({ ...EMPTY, status: 'ready', visits: data.items, last: data })
      },
      (error: ApiError) => {
        if (generation.current !== mine) return
        setResult((prev) =>
          paging && prev.status === 'ready'
            ? { ...prev, pageLoading: false, pageError: error }
            : { ...EMPTY, status: error.code === 'NOT_FOUND' ? 'notFound' : 'error', error },
        )
      },
    )
  }, [vehicleId, filterKey, queryKey, page, pageTry])

  // 비교 기준은 지금 보이는 쪽(last.page). 실패한 쪽을 다시 누르면 try를 올려 다시 부른다
  const shownPage = result.last?.page ?? 0
  const goToPage = useCallback(
    (next: number) => {
      if (result.pageLoading || next === shownPage || next < 0) return
      setPageState((prev) => ({ key: queryKey, page: next, try: prev.try + 1 }))
    },
    [result.pageLoading, shownPage, queryKey],
  )

  return {
    ...result,
    // 지금 보이는 쪽을 다시 받는다(쪽 이동이 실패해 요청한 쪽과 보이는 쪽이 다를 때도 보이는 쪽 — 기록 수정 409가 그 쪽을 다시 찾음).
    // 보이는 쪽이 없으면(오류 상태 — 처음 부르기·reload 실패) 받으려던 쪽을 다시 받는다(0쪽으로 돌아가지 않게)
    reload: () => {
      reloading.current = true
      const target = result.last ? shownPage : page
      setPageState((prev) => ({ key: queryKey, page: target, try: prev.try + 1 }))
    },
    goToPage,
  }
}

/** filterKey → 11 쿼리(빈 값은 뺀다) */
function filterParams(filterKey: string): VisitFilter {
  const [itemId, from, to] = filterKey.split('|')
  return {
    ...(itemId ? { itemId: Number(itemId) } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  }
}
