import { useCallback, useEffect, useRef, useState } from 'react'
import { getTargets } from './api'
import type { TargetListResponse } from './types'

export type TargetsState =
  | { kind: 'loading' }
  | { kind: 'ok'; data: TargetListResponse; refreshing?: boolean }
  | { kind: 'error'; error: unknown }

// 재점검 대상 목록 (08 14). 실패해도 자동으로 다시 부르지 않는다(05 POL-125) — reload()는 사람이 누를 때.
// 화면을 떠난 뒤 늦게 온 응답은 버린다.
// 다시 부르는 동안 이전 목록을 그대로 두고 refreshing만 켠다(머리·검색 도구·목록이 사라졌다 돌아오지 않게, 초점 복귀 대상 유지 — #288 m6).
// 처음 부를 때만 loading.
export function useTargets(): { state: TargetsState; reload: () => void } {
  const [state, setState] = useState<TargetsState>({ kind: 'loading' })
  const requestRef = useRef(0)

  const load = useCallback(() => {
    const requestId = ++requestRef.current
    setState((prev) => (prev.kind === 'ok' ? { ...prev, refreshing: true } : { kind: 'loading' }))
    getTargets()
      .then((data) => { if (requestRef.current === requestId) setState({ kind: 'ok', data }) })
      .catch((error) => { if (requestRef.current === requestId) setState({ kind: 'error', error }) })
  }, [])

  useEffect(() => {
    const ref = requestRef
    load()
    return () => { ref.current++ }
  }, [load])

  return { state, reload: load }
}
