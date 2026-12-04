import type { ReservationDaySummary, ReservationListItem } from './types'

// 월 캘린더 「내 담당」(P2-E6 #225)의 날짜별 건수. 42에는 담당 필터가 없어(08 42 「요청에 assigneeId는 없다(담당 필터는 15만)」)
// 내 담당이 켜진 월 보기만 15(assigneeId)의 목록을 받아 42 응답과 같은 모양으로 센다. 상태 판정이 아니라 개수 세기다.
// 규칙은 08 42 그대로: total은 취소만 제외(진행중·노쇼 포함), 나머지 다섯 값은 그 날짜의 상태별 건수, 예약이 없는 날은 넣지 않는다.
// 날짜는 reservedAt 문자열의 앞 10자(08 0.1, 시간대 변환 없음). 08 0.4 밖의 상태 값은 total에도 상태별에도 세지 않는다(지어내지 않음, #228 리뷰).

const STATUS_KEY = {
  RESERVED: 'reserved',
  IN_PROGRESS: 'inProgress',
  COMPLETED: 'completed',
  CANCELED: 'canceled',
  NO_SHOW: 'noShow',
} as const

export function countByDate(items: Pick<ReservationListItem, 'reservedAt' | 'status'>[]): Record<string, ReservationDaySummary> {
  const byDate: Record<string, ReservationDaySummary> = {}
  for (const item of items) {
    const key = STATUS_KEY[item.status as keyof typeof STATUS_KEY]
    if (!key) continue
    const date = item.reservedAt.slice(0, 10)
    const day = (byDate[date] ??= { date, total: 0, reserved: 0, inProgress: 0, completed: 0, canceled: 0, noShow: 0 })
    day[key] += 1
    if (item.status !== 'CANCELED') day.total += 1
  }
  return byDate
}
