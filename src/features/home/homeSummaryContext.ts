import { createContext, useContext } from 'react'
import type { HomeSummaryState } from './useHomeSummary'

// 공유 홈 요약(08 04)의 자리. 값은 HomeSummaryContext.jsx의 HomeSummaryProvider가 넣는다 (#144 후속).
export interface SharedHomeSummary {
  state: HomeSummaryState
  reload: () => void
}

export const HomeSummaryContext = createContext<SharedHomeSummary | null>(null)

/** 공유 요약 { state, reload }. AppLayout 밖(화면 단독 테스트 등)이면 null */
export function useHomeSummaryContext(): SharedHomeSummary | null {
  return useContext(HomeSummaryContext)
}
