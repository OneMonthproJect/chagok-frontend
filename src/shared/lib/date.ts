// 서울 기준 날짜 (08 0.1: API의 날짜·일시는 Asia/Seoul, 시간대 표기 없음). 순수 함수.
// 브라우저 시간대(UTC·America/Los_Angeles 등)와 관계없이 앱과 서버가 같은 "오늘"을 쓴다.
// 날짜 계산은 화면마다 만들지 않고 여기 한 곳에 둔다(chagok-frontend#23 시간대 확인).
// 날짜 값은 "YYYY-MM-DD" 문자열 그대로 주고받는다 — new Date(...)·toISOString()으로 바꾸지 않는다(하루 어긋남 방지).

const SEOUL = 'Asia/Seoul'

/** 서울 기준 오늘 YYYY-MM-DD */
export function todaySeoul(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: SEOUL, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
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
