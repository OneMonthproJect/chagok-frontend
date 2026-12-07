// 서버 상태(서버가 원본인 데이터) 캐시 — TanStack Query (개선가이드 프론트_2 06 아키텍처·협업).
// 서버 상태 = 고객 목록처럼 서버가 원본이고 여러 화면이 같이 보는 값 → 여기(캐시)에 둔다.
// 클라이언트 상태 = 입력 중인 검색어·열린 대화상자처럼 이 화면만 아는 값 → 지금처럼 useState·URL에 둔다.
//
// 기본값은 우리 규칙에 맞춘다:
// - retry: false, refetchOnWindowFocus·Reconnect: false — 실패해도 자동으로 다시 부르지 않는다(05 POL-125). 다시 시도는 사람이 누른다
// - staleTime 30초: 같은 조건을 30초 안에 다시 열면(목록 → 상세 → 뒤로) 서버에 다시 묻지 않고 캐시를 바로 보인다
// - 쓰기(등록·수정·삭제)가 성공하면 전부 "오래됨"으로 표시해, 지금 보이는 목록은 곧바로·나중에 열 목록은 열 때 다시 받는다(client onWriteSuccess)
// - 이 탭에서 로그인·로그아웃하면 캐시를 비운다(앞 계정의 데이터가 남지 않게, tokenStore onLocalTokenChange)
// LIMIT: 다른 직원이 바꾼 값은 최대 30초 늦게 보일 수 있다(지금도 화면을 다시 열기 전에는 안 바뀌는 것과 같은 수준). 시범 적용은 고객 검색(useCustomerSearch)만
import { QueryClient, notifyManager } from '@tanstack/react-query'
import { onLocalTokenChange } from '@/shared/lib/tokenStore'
import { onWriteSuccess } from './client'

export const SERVER_STATE_STALE_MS = 30_000

// 결과를 화면에 알리는 시점을 setTimeout(0) 대신 마이크로태스크로: 응답 직후 바로 그리고, 가짜 타이머를 쓰는 테스트에서도 같은 순서로 동작한다
notifyManager.setScheduler(queueMicrotask)

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      staleTime: SERVER_STATE_STALE_MS,
      gcTime: 5 * 60_000,
    },
    mutations: { retry: false },
  },
})

onWriteSuccess(() => {
  void queryClient.invalidateQueries()
})
onLocalTokenChange(() => {
  queryClient.clear()
})
