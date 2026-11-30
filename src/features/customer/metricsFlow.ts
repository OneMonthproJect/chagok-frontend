// 고객 지표 표시 문구 (F-CUS-09, 09 S-05·S-06 P1, 08 05·07). 화면 없이 테스트할 수 있게 순수 함수로 둔다.
// 값은 서버가 준 그대로 쓴다: 방문·점검 예정 여부를 화면이 다시 계산하지 않는다(CONVENTIONS 7장, 상태 판정은 서버 cycle).

/** 「점검 예정」 꼬리표 문구 (09 S-05·S-06). hasUpcomingCheck가 true일 때만 보인다 */
export const UPCOMING_CHECK_LABEL = '점검 예정'

/** 방문이 없을 때(lastVisitDate null) 화면 표시 — S-05 칸·S-06 요약 같게. 「—」 유지 (PM 확정, chagok-frontend#147 리뷰) */
export const NO_VISIT_TEXT = '—'

/** 「—」와 함께 두는 화면 읽기용 숨김 문구 (PM 확정, chagok-frontend#147 리뷰). 「—」 자체는 읽지 않게 숨긴다 */
export const NO_VISIT_SR_TEXT = '방문 기록 없음'

/** 08 date "2026-05-20" → 화면 "2026.05.20". 글자만 바꾸고 날짜 계산은 하지 않는다. null이면 null */
export function visitDateText(date: string | null): string | null {
  if (date === null) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  return m ? `${m[1]}.${m[2]}.${m[3]}` : date
}

/** 방문 수 → "3회" (0 포함) */
export function visitCountText(count: number): string {
  return `${count}회`
}
