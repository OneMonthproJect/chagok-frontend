// features/insights의 API 호출 (P1-보완 04, 사장 전용: 57 브리핑·58 운영 분석). 요청은 shared/api/client를 거친다.
// Mock은 개발 서버에서 VITE_USE_MOCK=true일 때만, 동적 import()로 불러 운영 번들에 들어가지 않는다 (CONVENTIONS 7장 「Mock」).
// 정비사·관리자 토큰이면 서버가 403 — 화면은 사장에게만 부른다(막는 것은 서버).

import { MOCK_ENABLED, request } from '@/shared/api/client'
import type { BriefingResponse, ReportQuery, ReportResponse } from './types'

/** 57 오늘 운영 브리핑 */
export function getBriefing(): Promise<BriefingResponse> {
  return request<BriefingResponse>('GET', '/api/insights/briefing', {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockGetBriefing()) : undefined,
  })
}

/** 58 쿼리 문자열. 정하지 않은 값은 빼서 서버 기본값(오늘까지 30일)을 쓴다 */
export function reportQuery(query: ReportQuery = {}): string {
  const params = new URLSearchParams()
  if (query.from) params.set('from', query.from)
  if (query.to) params.set('to', query.to)
  const text = params.toString()
  return text ? `?${text}` : ''
}

/** 58 운영 분석. from > to·366일 초과는 400(field from) */
export function getReport(query: ReportQuery = {}): Promise<ReportResponse> {
  return request<ReportResponse>('GET', `/api/insights/report${reportQuery(query)}`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockGetReport(query)) : undefined,
  })
}
