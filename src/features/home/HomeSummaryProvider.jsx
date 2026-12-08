import { useHomeSummary } from './useHomeSummary'
import { HomeSummaryContext } from './homeSummaryContext'

// 홈 요약(08 04) 공유 (#144 후속, 사이드바 업무 건수).
// 앱 틀(AppLayout)이 한 번 감싸 한 번 부르고, 사이드바 건수·S-02 요약 카드·오늘 예약 패널이 같은 값을 쓴다(같은 API를 두 번 부르지 않음).
// 예약이 바뀌면 그 화면(S-02·S-04·S-07)이 reload()를 부른다. 실패해도 자동으로 다시 부르지 않는다(05 POL-125).
export default function HomeSummaryProvider({ children }) {
  const summary = useHomeSummary()
  return <HomeSummaryContext.Provider value={summary}>{children}</HomeSummaryContext.Provider>
}
