// 예약 화면의 날짜 계산·표시 (S-02 날짜 이동). 오늘은 항상 서울 날짜(08 0.1, 앱과 서버가 같은 기준). 순수 함수.

import { WEEKDAYS, addDays, weekdayIndex } from '@/shared/lib/date'

const SEOUL = 'Asia/Seoul'
/** 서울 기준 오늘 YYYY-MM-DD · 날짜 형식 검사 — 한 곳(shared/lib/date)의 것을 그대로 내보낸다(#23). 기존 호출부는 고치지 않는다 */
export { isValidDate, todaySeoul } from '@/shared/lib/date'

/** 달력 계산(요일·날짜 더하기·월 격자)은 공용 기간 팝업(shared/ui/DateRangePopover, #225)도 쓰므로 shared/lib/date로 옮겼다. 기존 호출부는 고치지 않는다 */
export { MONTH_GRID_DAYS, WEEKDAYS, addDays, formatMonthLabel, monthGrid, monthStart, shiftMonth, weekdayIndex } from '@/shared/lib/date'

/** 서울 기준 지금 "YYYY-MM-DDTHH:mm:ss" (오프셋 없는 08 일시와 비교용) */
export function nowSeoul(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SEOUL, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}`
}

function weekday(date: string): string {
  return WEEKDAYS[weekdayIndex(date)]
}

/** "11월 24일 (화)" */
export function formatDayLabel(date: string): string {
  const [, m, d] = date.split('-').map(Number)
  return `${m}월 ${d}일 (${weekday(date)})`
}

/** "2026년 11월 24일 (화)" */
export function formatFullDate(date: string): string {
  return `${Number(date.slice(0, 4))}년 ${formatDayLabel(date)}`
}

/** "2026-11-24T10:00:00" → "10:00" (일시 문자열을 바꾸지 않고 자른다, 08 0.1) */
export function formatTime(dateTime: string): string {
  return dateTime.slice(11, 16)
}

// ---- 주 캘린더 (F-RSV-05, #36). 월요일 시작(#36 결정, 디자인 Home-Week). 날짜 문자열만 다룬다 ----

/** 주 한 장의 날짜 수 */
export const WEEK_DAYS = 7

/** 그 날짜가 속한 주(월요일 시작)의 7일과 조회 기간(08 15 from·to) */
export function weekRange(date: string): { days: string[]; from: string; to: string } {
  const from = addDays(date, -((weekdayIndex(date) + 6) % 7))
  const days = Array.from({ length: WEEK_DAYS }, (_, i) => addDays(from, i))
  return { days, from, to: days[WEEK_DAYS - 1] }
}

/** "2026년 11월 23일 ~ 29일" · 달 넘김 "2026년 11월 30일 ~ 12월 6일" · 해 넘김 "2026년 12월 28일 ~ 2027년 1월 3일" */
export function formatWeekLabel(from: string, to: string): string {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  const end = fy !== ty ? `${ty}년 ${tm}월 ${td}일` : fm !== tm ? `${tm}월 ${td}일` : `${td}일`
  return `${fy}년 ${fm}월 ${fd}일 ~ ${end}`
}
