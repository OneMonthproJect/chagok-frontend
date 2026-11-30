// 개발용 Mock (CONVENTIONS 7장 「Mock」). 08 04·30의 사본이며 계약의 기준은 08이다.
// 값은 07 7.5 기대값 그대로(오늘 예약 3건(진행중 1건 포함)·오늘 연락할 고객 5명). 날짜만 오늘(서울)로 바꾼다.
// 다른 feature의 Mock(예약)과 데이터를 나누지 않으므로, Mock으로 예약을 등록해도 이 숫자는 바뀌지 않는다.

import type { MockResponse } from '@/shared/api/client'
import type { HomeReservation, HomeSummary } from '../types'
import fixture from './home.json'
import customerStats from './customerStats.json'

function todaySeoul(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

/** 08 04 */
export function mockGetHome(): MockResponse {
  const date = todaySeoul()
  const data: HomeSummary = {
    date,
    todayReservationCount: fixture.todayReservationCount,
    todayContactCount: fixture.todayContactCount,
    todayReservations: fixture.todayReservations.map(({ time, ...r }) => ({
      ...r,
      reservedAt: `${date}T${time}`,
      status: r.status as HomeReservation['status'],
    })),
  }
  return { status: 200, body: { success: true, data, error: null } }
}

/** 08 30 (8.2). 정상 응답은 08 JSON 예시 그대로(customerStats.json, 기간과 관계없이 같은 숫자 — 계산은 서버 몫).
 *  검증은 08 표대로: 누락·형식 오류는 그 필드, from > to면 from 필드의 400 INVALID_INPUT. */
export function mockGetCustomerStats(query: { from: string; to: string }): MockResponse {
  const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)
  const fieldErrors: { field: string; reason: string }[] = []
  if (!isDate(query.from)) fieldErrors.push({ field: 'from', reason: '날짜 형식(YYYY-MM-DD)이어야 합니다.' })
  if (!isDate(query.to)) fieldErrors.push({ field: 'to', reason: '날짜 형식(YYYY-MM-DD)이어야 합니다.' })
  if (fieldErrors.length === 0 && query.from > query.to) fieldErrors.push({ field: 'from', reason: '시작일은 종료일보다 늦을 수 없습니다.' })
  if (fieldErrors.length > 0) {
    return { status: 400, body: { success: false, data: null, error: { code: 'INVALID_INPUT', message: '입력값을 확인해 주세요.', fieldErrors, details: null } } }
  }
  return { status: 200, body: customerStats }
}
