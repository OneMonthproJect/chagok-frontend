// 예약 화면의 운영시간 표시·사전 확인 (P2-E1, chagok-docs#335 issuecomment-7382745373). 운영시간 값은 69 응답을 화면(pages)이 넘긴다 —
// feature끼리 import하지 않으려고 필요한 모양만 여기 둔다. 막는 것은 서버(16·19 400 OUTSIDE_BUSINESS_HOURS)이고, 여기 판정은
// 같은 기준으로 미리 보여 주는 표시용이다 — 화면은 이 판정으로 저장·드롭을 막지 않는다(값이 홈을 연 때 읽은 69라 낡을 수 있음, 08 8.14 「서버가 최종」).
// 운영시간이 아직 없으면(configured false·null) 아무 제한도 표시하지 않는다(서버도 제한 없음).

import { slotStarts } from './slots'

export interface BusinessDay {
  weekday: string
  closed: boolean
  openTime: string | null
  closeTime: string | null
  breakStart: string | null
  breakEnd: string | null
}

export interface BusinessHoursView {
  configured: boolean
  weekdays: BusinessDay[]
  closures: Array<{ date: string; reason: string | null }>
}

export type OffReason = 'CLOSURE' | 'CLOSED_DAY' | 'OUTSIDE_HOURS' | 'BREAK'

export const OFF_LABEL: Record<OffReason, string> = {
  CLOSURE: '임시 휴무', CLOSED_DAY: '정기 휴무', OUTSIDE_HOURS: '영업시간 밖', BREAK: '휴게시간',
}

const WEEKDAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']

function weekdayName(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return WEEKDAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
}

/** 그날 전체가 쉬는 날이면 그 이유(임시 휴무 → 정기 휴무 순), 아니면 null */
export function dayOff(date: string, hours: BusinessHoursView | null | undefined): OffReason | null {
  if (!hours?.configured) return null
  if (hours.closures.some((c) => c.date === date)) return 'CLOSURE'
  const day = hours.weekdays.find((d) => d.weekday === weekdayName(date))
  return day?.closed ? 'CLOSED_DAY' : null
}

/** 그날 그 시각(30분 칸 "HH:mm" 시작)이 예약을 받지 않는 시간이면 이유, 아니면 null — 서버 16·19와 같은 기준 */
export function slotOff(date: string, time: string, hours: BusinessHoursView | null | undefined): OffReason | null {
  const whole = dayOff(date, hours)
  if (whole || !hours?.configured) return whole
  const day = hours.weekdays.find((d) => d.weekday === weekdayName(date))
  if (!day || !day.openTime || !day.closeTime) return null
  if (time < day.openTime || time >= day.closeTime) return 'OUTSIDE_HOURS'
  if (day.breakStart && day.breakEnd && time >= day.breakStart && time < day.breakEnd) return 'BREAK'
  return null
}

/**
 * 예약 일시("YYYY-MM-DDTHH:mm[:ss]")가 받지 않는 시간이면 이유. slotCount(소요 칸, D-21 개정 — slots.ts)가 2 이상이면
 * 차지하는 칸마다 같은 기준으로 보고 처음 걸린 이유를 돌려준다(끝 시각이 영업 끝·휴게에 걸리면 받지 않음)
 */
export function reservationOff(dateTime: string, hours: BusinessHoursView | null | undefined, slotCount = 1): OffReason | null {
  if (!dateTime || dateTime.length < 16) return null
  const date = dateTime.slice(0, 10)
  for (const time of slotStarts(dateTime.slice(11, 16), slotCount)) {
    const off = slotOff(date, time, hours)
    if (off) return off
  }
  return null
}

/** 「설정에서 바꿀 수 있다」는 S-09에 들어갈 수 있는 사장에게만 붙인다(정비사는 사업장정보를 바꿀 수 없다, dyk816 FE#236 리뷰) */
function withOwnerTip(base: string, role?: string | null): string {
  return role === 'OWNER' ? `${base} 운영시간은 정비소 설정 「사업장정보」에서 바꿀 수 있습니다.` : base
}

/**
 * 사전 안내 — 화면이 가진 69 값(홈을 연 때 읽음, 낡을 수 있음)으로 본 것이라 「예약할 수 없다」고 단정하지 않는다.
 * 저장·드롭은 막지 않고 서버 16·19가 판정한다(08 8.14 「서버가 최종」, dyk816 FE#236 사후 리뷰 2번, #275).
 */
export function offHint(reason: OffReason, role?: string | null): string {
  return withOwnerTip(`${OFF_LABEL[reason]}입니다. 예약할 때 운영시간을 다시 확인합니다.`, role)
}

/** 확정 문구 — 서버가 400 OUTSIDE_BUSINESS_HOURS(details.reason)로 거절했을 때만 쓴다 */
export function offMessage(reason: OffReason, role?: string | null): string {
  return withOwnerTip(`${OFF_LABEL[reason]}이라 예약할 수 없습니다.`, role)
}
