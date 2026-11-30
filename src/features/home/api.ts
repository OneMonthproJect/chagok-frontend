// features/home의 API 호출 (08 04·30). 요청은 shared/api/client를 거친다.
// Mock은 개발 서버에서 VITE_USE_MOCK=true일 때만, 동적 import()로 불러 운영 번들에 들어가지 않는다 (CONVENTIONS 7장 「Mock」).

import { MOCK_ENABLED, request } from '@/shared/api/client'
import type { CustomerStats, CustomerStatsQuery, HomeSummary } from './types'

/** 08 04 */
export function getHome(): Promise<HomeSummary> {
  return request<HomeSummary>('GET', '/api/home', {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockGetHome()) : undefined,
  })
}

/** 08 30 (8.2). from·to 포함, 기간 상한 없음 */
export function getCustomerStats(query: CustomerStatsQuery): Promise<CustomerStats> {
  const params = new URLSearchParams({ from: query.from, to: query.to })
  return request<CustomerStats>('GET', `/api/stats/customers?${params}`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockGetCustomerStats(query)) : undefined,
  })
}
