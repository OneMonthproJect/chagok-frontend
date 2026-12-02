// 08 55 방문 한 건을 화면에서 쓰는 훅 (S-11, P1-보완 03-3). 주소(vehicleId·visitKey)가 바뀌면 다시 받고 늦게 온 이전 응답은 버린다.
// 실패해도 자동으로 다시 부르지 않는다 — reload는 사람이 누를 때나 화면이 저장·충돌 뒤 부를 때만(POL-125).
// 404 NOT_FOUND(없는 차량·남의 차량·그 차량에 없는 방문)는 'notFound', 그 밖의 실패는 'error'.
// 다시 부르는 동안(status 'loading')에도 받은 방문(data)은 그대로 둔다 — M-03 저장 뒤 화면이 비지 않게.

import { useEffect, useState } from 'react'
import type { ApiError } from '@/shared/api/client'
import { getVisit } from './api'
import type { Visit } from './types'

export interface VisitDetailState {
  status: 'loading' | 'ready' | 'notFound' | 'error'
  data: Visit | null
  error: ApiError | null
  reload: () => void
}

type Result = Omit<VisitDetailState, 'reload'>

/** vehicleId·visitKey가 null(주소 형식이 아님)이면 부르지 않고 'notFound' */
export function useVisitDetail(vehicleId: number | null, visitKey: string | null): VisitDetailState {
  const [reloadKey, setReloadKey] = useState(0)
  const invalid = vehicleId == null || visitKey == null
  const [result, setResult] = useState<Result>({ status: invalid ? 'notFound' : 'loading', data: null, error: null })
  // 다른 방문으로 바뀌면 이전 방문 값을 지운다(같은 방문을 다시 부를 때만 남긴다)
  const target = `${vehicleId}|${visitKey}`
  const [shownFor, setShownFor] = useState(target)
  if (shownFor !== target) {
    setShownFor(target)
    setResult({ status: invalid ? 'notFound' : 'loading', data: null, error: null })
  }

  useEffect(() => {
    if (vehicleId == null || visitKey == null) {
      setResult({ status: 'notFound', data: null, error: null })
      return
    }
    let current = true
    setResult((prev) => ({ status: 'loading', data: prev.data, error: null }))
    getVisit(vehicleId, visitKey).then(
      (data) => {
        if (current) setResult({ status: 'ready', data, error: null })
      },
      (error: ApiError) => {
        if (current) setResult({ status: error.code === 'NOT_FOUND' ? 'notFound' : 'error', data: null, error })
      },
    )
    return () => {
      current = false
    }
  }, [vehicleId, visitKey, reloadKey])

  return { ...result, reload: () => setReloadKey((key) => key + 1) }
}
