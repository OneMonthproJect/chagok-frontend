import { useContext, useEffect, useState } from 'react'
import { getMe } from './api'
import { MeContext } from './meContext'
import type { Me } from './types'

// 08 03 GET /api/me — 공통 머리(정비소명·이름·역할)와 화면(담당 기본값·사장 전용 버튼)이 쓴다 (chagok-frontend#17).
// 401이면 client가 로그인 화면으로 보낸다. 앱 안에서는 로그인 가드가 03 실패를 오류 화면으로 처리하고(07-1 B안),
// Provider 밖(화면 단독)에서 실패하면 화면은 계속 쓸 수 있고 이름만 비어 보인다.
// #133 R8: MeProvider가 한 번 받은 값을 나눠 준다(앱에서는 로그인 가드가 단계 확인에 받은 03 값, 07-1 B안). 그 안에서는 이 훅이 다시 부르지 않고 공유 값을 돌려준다
// (STARTER 07 2장 「03 한 번 읽어 공유」). Provider 밖(화면 단독 테스트 등)에서는 예전처럼 직접 부른다 — 반환 모양은 같다.
export function useMe(): { me: Me | null; error: unknown } {
  const shared = useContext(MeContext)
  const own = useOwnMe(shared === null)
  return shared ?? own
}

/** 직접 부르기 (MeProvider와 Provider 밖의 useMe가 쓴다). enabled가 false면 부르지 않는다 */
export function useOwnMe(enabled = true): { me: Me | null; error: unknown } {
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    if (!enabled) return undefined
    let alive = true
    getMe()
      .then((data) => { if (alive) setMe(data) })
      .catch((e) => { if (alive) setError(e) })
    return () => { alive = false }
  }, [enabled])

  return { me, error }
}
