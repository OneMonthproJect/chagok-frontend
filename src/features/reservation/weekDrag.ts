// 주 보기 드래그 이동 판정 (P2-B2b, chagok-frontend#198, 08 19 「변경」). 순수 함수 — 화면 없이 테스트한다.
// - 끌 수 있는 카드: 상태 「예약」(RESERVED)만. 진행중·끝난 예약은 19가 409 INVALID_STATUS_TRANSITION이라 끌지 않게 한다(08 19, R9·R21).
//   상태는 서버 값(15 응답) 그대로 본다 — 화면에서 계산하지 않는다.
// - 놓을 수 있는 칸: 30분 칸(WEEK_SLOTS)만. 맨 앞·맨 뒤 열(08:00 전·20:00 이후)은 칸 시각이 정해지지 않아 놓지 않는다.
//   오늘 이전 날짜(19 날짜 ≥ 오늘, R7), 오늘의 지난 칸(D-23 「지난 시각은 고를 수 없다」, TimeSlotPicker와 같은 규칙),
//   지금과 같은 칸(바뀌는 것이 없어 400 R14)은 막는다. 최종 판정은 서버가 한다(400·409는 화면이 안내).
// - 새 일시는 칸의 날짜·시각 문자열로만 만든다(08 0.1, 시간대 변환 없음).

import type { ReservationListItem } from './types'

/** 끌어서 옮길 수 있는 예약인지 (상태 「예약」만) */
export function canDragReservation(item: Pick<ReservationListItem, 'status'>): boolean {
  return item.status === 'RESERVED'
}

/** 칸(날짜 + "HH:mm") → 08 0.1 일시 "YYYY-MM-DDTHH:mm:00" */
export function slotDateTime(date: string, slot: string): string {
  return `${date}T${slot}:00`
}

/**
 * 그 칸에 놓을 수 있는지. now = 서울 지금 "YYYY-MM-DDTHH:mm:ss"(dates.nowSeoul).
 * 오늘이면 지금 시각보다 늦게 시작하는 칸만(지금이 10:10이면 10:30부터). 원래 자리와 같은 일시는 놓지 않는다.
 */
export function canDropAt(item: Pick<ReservationListItem, 'reservedAt'>, date: string, slot: string, now: string): boolean {
  const target = slotDateTime(date, slot)
  const today = now.slice(0, 10)
  if (date < today) return false
  if (date === today && target.slice(0, 16) <= now.slice(0, 16)) return false
  return target.slice(0, 16) !== item.reservedAt.slice(0, 16)
}
