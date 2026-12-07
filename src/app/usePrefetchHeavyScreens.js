import { useEffect } from 'react'
import { prefetchInsights } from '@/features/insights/prefetch'
import { prefetchTargets } from '@/features/target/prefetch'

// 무거운 세 화면(S-04 재점검 대상 14, S-13 오늘 운영 브리핑 57, S-12 운영 분석 58)의 첫 응답을 로그인한 틀이 뜬 뒤 미리 받아 둔다.
// 서버가 정비소별로 짧게 캐시하므로(chagok-backend ShopResponseCache) 사람이 그 화면을 열 때는 캐시에서 바로 온다.
// 무엇을 어떻게 부를지(기본 기간 쿼리 포함)는 각 feature의 prefetch가 안다. 이 훅은 "언제·누구에게"만 정한다.
// - 결과는 쓰지 않고 버린다(화면이 열릴 때 자기 훅이 다시 부른다). 실패해도 아무것도 하지 않는다 — 안내·재시도 없음(POL-125).
// - 사장만 57·58을 부른다(정비사는 서버 403). 정비사는 14만.
// - 홈 요약(04)보다 늦게 출발하도록 잠깐 뒤에 부른다(04 완료를 기다리지는 않는다). 역할이 바뀌거나 틀이 사라지면 취소한다. 주기적으로 다시 부르지 않는다.
// - LIMIT: S-04·S-12·S-13을 새로 고침·직접 주소로 열면 그 화면 훅과 같은 계산이 한 번 겹칠 수 있다(정비소 규모가 작아 허용).
export const PREFETCH_DELAY_MS = 300

export function usePrefetchHeavyScreens(role) {
  useEffect(() => {
    if (role !== 'OWNER' && role !== 'MECHANIC') return undefined
    const timer = setTimeout(() => {
      prefetchTargets()
      if (role === 'OWNER') prefetchInsights()
    }, PREFETCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [role])
}
