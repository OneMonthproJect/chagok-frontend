import { useMemo } from 'react'
import { MeContext } from './meContext'
import { useOwnMe } from './useMe'

// 계정 정보(08 03) 공유 (chagok-frontend#133 R8).
// 앱 틀(AppLayout)이 한 번 감싸 한 번 부르고, 머리(AppHeader)·메뉴(역할별)·모든 화면이 같은 값을 쓴다(화면을 옮겨도 다시 부르지 않음).
// 로그아웃하면 S-01로 가며 앱 틀이 사라져 값도 함께 버려지고, 다시 로그인하면 새로 부른다. 다른 탭에서 계정이 바뀌면 페이지를 새로 불러온다(D-90).
// 실패해도 자동으로 다시 부르지 않는다(05 POL-125).
export default function MeProvider({ children }) {
  const { me, error } = useOwnMe()
  const value = useMemo(() => ({ me, error }), [me, error])
  return <MeContext.Provider value={value}>{children}</MeContext.Provider>
}
