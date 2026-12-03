import { useContext, useMemo } from 'react'
import { MeContext } from './meContext'
import { useOwnMe } from './useMe'

// 계정 정보(08 03) 공유 (chagok-frontend#133 R8).
// 로그인 가드(RequireAuth)가 넘긴 값을, 없으면 앱 틀(AppLayout)이 한 번 부른 값을 머리(AppHeader)·메뉴(역할별)·모든 화면이 같이 쓴다(화면을 옮겨도 다시 부르지 않음).
// 로그아웃하면 S-01로 가며 앱 틀이 사라져 값도 함께 버려지고, 다시 로그인하면 새로 부른다. 다른 탭에서 계정이 바뀌면 페이지를 새로 불러온다(D-90).
// 실패해도 자동으로 다시 부르지 않는다(05 POL-125).
// (07-1 B안, chagok-docs#315 ⑤) 새로 고침당 03은 한 번: 로그인 가드(RequireAuth)가 단계 확인에 받은 03 값을 me로 넘기면 그 값을 쓰고 다시 부르지 않는다.
// 위에서 이미 감쌌으면(가드 → 앱 틀) 안쪽은 그대로 통과한다. me도 위 값도 없을 때만(화면 단독 시험 등) 직접 부른다.
// 사용: <MeProvider me={data}>…</MeProvider> (가드) · <MeProvider>…</MeProvider> (앱 틀)
export default function MeProvider({ me: given, children }) {
  const parent = useContext(MeContext)
  const own = useOwnMe(given === undefined && parent === null)
  const value = useMemo(
    () => (given !== undefined ? { me: given, error: null } : { me: own.me, error: own.error }),
    [given, own.me, own.error],
  )
  if (given === undefined && parent !== null) return children
  return <MeContext.Provider value={value}>{children}</MeContext.Provider>
}
