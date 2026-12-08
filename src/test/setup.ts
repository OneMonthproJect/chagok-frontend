// 모든 테스트 공통 준비 (vite.config.js test.setupFiles).
// 서버 상태 캐시(shared/api/queryClient)는 모듈 하나를 앱 전체가 같이 쓰므로, 같은 파일의 테스트끼리 캐시가 이어지지 않게 테스트마다 비운다.
// (테스트가 client를 vi.mock으로 바꿔 queryClient를 불러올 수 없으면 건너뛴다)
import { afterEach } from 'vitest'

afterEach(async () => {
  const mod = await import('@/shared/api/queryClient').catch(() => null)
  mod?.queryClient?.clear()
})
