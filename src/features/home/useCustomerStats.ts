import { useCallback, useEffect, useRef, useState } from 'react'
import { getCustomerStats } from './api'
import type { CustomerStats, CustomerStatsQuery } from './types'

export type CustomerStatsState =
  | { kind: 'loading' }
  | { kind: 'ok'; data: CustomerStats }
  | { kind: 'error'; error: unknown }

// 고객 집계 숫자 (08 30). 기간(from·to)이 바뀌면 한 번 부른다. 실패해도 자동으로 다시 부르지 않는다(05 POL-125) — reload()는 사람이 누른다.
// 기간을 빠르게 바꿨을 때 늦게 온 이전 기간의 응답은 버린다(화면을 떠난 뒤의 응답도 같음).
export function useCustomerStats(query: CustomerStatsQuery): { state: CustomerStatsState; reload: () => void } {
  const { from, to } = query
  const [state, setState] = useState<CustomerStatsState>({ kind: 'loading' })
  const requestRef = useRef(0)

  const load = useCallback(() => {
    const requestId = ++requestRef.current
    setState({ kind: 'loading' })
    getCustomerStats({ from, to })
      .then((data) => { if (requestRef.current === requestId) setState({ kind: 'ok', data }) })
      .catch((error) => { if (requestRef.current === requestId) setState({ kind: 'error', error }) })
  }, [from, to])

  useEffect(() => {
    const ref = requestRef
    load()
    return () => { ref.current++ }
  }, [load])

  return { state, reload: load }
}
