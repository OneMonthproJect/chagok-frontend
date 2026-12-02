import { createContext } from 'react'
import type { Me } from './types'

// 공유 계정 정보(08 03 GET /api/me)의 자리. 값은 MeProvider.jsx가 넣는다 (chagok-frontend#133 R8).
export interface SharedMe {
  me: Me | null
  error: unknown
}

/** AppLayout 밖(화면 단독 테스트·관리자 틀 등)이면 null — 그때 useMe()는 직접 부른다 */
export const MeContext = createContext<SharedMe | null>(null)
