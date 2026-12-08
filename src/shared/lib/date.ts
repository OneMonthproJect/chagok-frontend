// 서울 기준 날짜 (08 0.1: API의 날짜·일시는 Asia/Seoul, 시간대 표기 없음). 순수 함수.
// 브라우저 시간대(UTC·America/Los_Angeles 등)와 관계없이 앱과 서버가 같은 "오늘"을 쓴다.
// 날짜 계산은 화면마다 만들지 않고 여기 한 곳에 둔다(chagok-frontend#23 시간대 확인).
// 날짜 값은 "YYYY-MM-DD" 문자열 그대로 주고받는다 — new Date(...)·toISOString()으로 바꾸지 않는다(하루 어긋남 방지).

const SEOUL = 'Asia/Seoul'

/** 서울 기준 오늘 YYYY-MM-DD */
export function todaySeoul(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: SEOUL, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/** 서울 기준 올해 연도 (연식 상한 등). 브라우저 시간대의 getFullYear()를 쓰지 않는다 */
export function currentYearSeoul(now: Date = new Date()): number {
  return Number(todaySeoul(now).slice(0, 4))
}

/** 서울 기준 지금 시각 HH:MM (24시간). 아침 알림 시각 비교에 쓴다 (F-NTF-01, #115) */
export function nowTimeSeoul(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: SEOUL, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now)
}

/**
 * 08 date "2026-05-20" → 화면 "2026.05.20" (chagok-frontend#133 R14 — maintenance·reservation·customer의 같은 변환을 한 곳으로).
 * 글자만 바꾸고 날짜 계산·시간대 변환은 하지 않는다. null이면 null, 'YYYY-MM-DD' 모양이 아니면 받은 그대로 돌려준다.
 */
export function dateDotText(date: string): string
export function dateDotText(date: string | null): string | null
export function dateDotText(date: string | null): string | null {
  if (date === null) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  return m ? `${m[1]}.${m[2]}.${m[3]}` : date
}

/** 'YYYY-MM-DD' 이고 실제 있는 날짜인지 (2026-02-30 거부) */
/** 기간 조회 쿼리 날짜(15·30·42·58 `from`·`to`)의 DB 범위 — 08 0.1, 백엔드 QueryDateRange(1000-01-01 ~ 9999-12-30, 2차 통합 안정화 D5).
 *  화면은 쓰지 않고 Mock이 서버와 같은 400(그 쿼리 「날짜를 확인해 주세요.」)을 내는 데만 쓴다. YYYY-MM-DD라 문자열 비교로 충분하다 */
export const QUERY_DATE_MIN = '1000-01-01'
export const QUERY_DATE_MAX = '9999-12-30'
export const QUERY_DATE_RANGE_ERROR = '날짜를 확인해 주세요.'
export function isOutsideQueryDateRange(date: string | undefined): boolean {
  return date !== undefined && date !== '' && (date < QUERY_DATE_MIN || date > QUERY_DATE_MAX)
}

export function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

// ---- 달력 계산 (S-02 월 캘린더 #30, 공용 기간 팝업 #225). 날짜 문자열만 다룬다 — 시각(Date)으로 칸을 정하지 않는다(08 0.1) ----

/** 요일 글자 (일요일 시작) */
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/** 날짜에 일수를 더한다 (달·해 넘김 포함, 시간대 영향 없음) */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + days))
  return next.toISOString().slice(0, 10)
}

/** 일요일 0 ~ 토요일 6 */
export function weekdayIndex(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** 달력 한 장의 칸 수: 6주 × 7일 = 42 (08 15·42의 최대 조회 기간과 같다) */
export const MONTH_GRID_DAYS = 42

/** 그 날짜가 속한 달의 1일 "YYYY-MM-01" */
export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`
}

/** 그 날짜가 속한 달에서 months 달 옮긴 달의 1일 (해 넘김 포함) */
export function shiftMonth(date: string, months: number): string {
  const [y, m] = date.split('-').map(Number)
  const index = y * 12 + (m - 1) + months
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`
}

/**
 * 그 날짜가 속한 달의 달력 칸 42개(일요일 시작, 앞뒤 달 날짜 포함)와 조회 기간.
 * from = 첫 칸, to = 마지막 칸 — 15·42의 최대 42일을 넘지 않는다.
 */
export function monthGrid(date: string): { month: string; days: string[]; from: string; to: string } {
  const first = monthStart(date)
  const from = addDays(first, -weekdayIndex(first))
  const days = Array.from({ length: MONTH_GRID_DAYS }, (_, i) => addDays(from, i))
  return { month: date.slice(0, 7), days, from, to: days[days.length - 1] }
}

/** "2026년 11월" */
export function formatMonthLabel(date: string): string {
  return `${Number(date.slice(0, 4))}년 ${Number(date.slice(5, 7))}월`
}
