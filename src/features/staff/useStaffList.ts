import { useCallback, useEffect, useState } from 'react'
import { getStaff } from './api'
import type { StaffAccount } from './types'

// 08 25 목록 조회 훅 (CONVENTIONS 7장 D-91 모양): useEffect 안에서 요청, 늦은 응답 무시, { status, data, error, reload }.
// 실패해도 자동으로 다시 부르지 않는다 — reload는 사람이 누를 때만(05 POL-125). 다시 부르는 동안 이전 목록을 그대로 보인다.
export interface StaffListState {
  status: 'loading' | 'success' | 'error'
  data: StaffAccount[] | null
  error: unknown
  reload: () => void
}

export function useStaffList(): StaffListState {
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<Omit<StaffListState, 'reload'>>({ status: 'loading', data: null, error: null })

  useEffect(() => {
    let current = true
    setState((prev) => ({ ...prev, status: 'loading', error: null }))
    getStaff()
      .then((data) => { if (current) setState({ status: 'success', data, error: null }) })
      .catch((error) => { if (current) setState((prev) => ({ status: 'error', data: prev.data, error })) })
    return () => { current = false }
  }, [tick])

  const reload = useCallback(() => setTick((n) => n + 1), [])
  return { ...state, reload }
}
