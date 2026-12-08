import { useCallback, useEffect, useRef, useState } from 'react'
import { getReservationSummary, getReservations } from './api'
import { countByDate } from './monthCount'
import { monthGrid } from './dates'
import type { ReservationDaySummary } from './types'

export type MonthSummaryState =
  | { kind: 'loading' }
  | { kind: 'ok'; byDate: Record<string, ReservationDaySummary>; refreshing?: boolean }
  | { kind: 'error'; error: unknown }

// 월 캘린더의 날짜별 건수 (08 42, F-RSV-05). 조회 기간은 그 달 달력 42칸(monthGrid)이라 같은 달 안에서 날짜를 바꾸면 다시 부르지 않는다.
// 늦게 온 이전 달 응답은 버린다. 실패해도 자동으로 다시 부르지 않는다(05 POL-125). reload()로 사람이 다시 시도한다.
// 응답에 없는 날은 화면이 빈 칸으로 그린다(byDate에 없음).
// enabled가 false면 부르지 않는다(주 보기일 때, #36). 월 보기로 바뀌면 그때 부른다.
// 같은 달·담당을 다시 부를 때는 이전 건수를 그대로 두고 refreshing만 켠다(#288 m6). 달·담당이 바뀌었거나 처음이면 loading.
// assigneeId가 있으면(「내 담당」, P2-E6 #225) 42 대신 15(assigneeId)를 같은 42칸 기간으로 불러 날짜별로 센다(countByDate, 화면 필터일 뿐 권한이 아님).
export function useMonthSummary(date: string, enabled = true, assigneeId?: number): { state: MonthSummaryState; reload: () => void } {
  const { from, to } = monthGrid(date)
  const [state, setState] = useState<MonthSummaryState>({ kind: 'loading' })
  const requestRef = useRef(0)
  const loadedKeyRef = useRef<string | null>(null) // 지금 state.byDate가 어느 조건의 응답인지

  const load = useCallback(() => {
    if (!enabled) return
    const requestId = ++requestRef.current
    const key = `${from}|${to}|${assigneeId ?? ''}`
    const same = loadedKeyRef.current === key
    setState((prev) => (same && prev.kind === 'ok' ? { ...prev, refreshing: true } : { kind: 'loading' }))
    const request: Promise<Record<string, ReservationDaySummary>> =
      assigneeId === undefined
        ? getReservationSummary({ from, to }).then(({ items }) => {
            const byDate: Record<string, ReservationDaySummary> = {}
            for (const day of items) byDate[day.date] = day
            return byDate
          })
        : getReservations({ from, to, assigneeId }).then(({ items }) => countByDate(items))
    request
      .then((byDate) => {
        if (requestRef.current !== requestId) return
        loadedKeyRef.current = key
        setState({ kind: 'ok', byDate })
      })
      .catch((error) => {
        if (requestRef.current !== requestId) return
        loadedKeyRef.current = null
        setState({ kind: 'error', error })
      })
  }, [from, to, enabled, assigneeId])

  useEffect(() => {
    const ref = requestRef
    load()
    return () => { ref.current++ } // 화면을 떠나거나 달이 바뀌면 늦은 응답 무시
  }, [load])

  return { state, reload: load }
}
