import { isValidDate } from './date'

// 기간 선택 팝업(shared/ui/DateRangePopover, P2-E6 #225)의 기본 검사. 08의 기간 규칙(15·30·42: 형식, from > to면 from 칸)과 같은 칸·문구.
// 빈 칸·없는 날짜는 다른 화면의 필수 칸과 같은 문구(09 S-10·registerFlow REQUIRED). 쓰는 화면이 validate로 바꿀 수 있다.
// 날짜 범위는 08 0.1(서버 QueryDateRange): 1000-01-01 ~ 9999-12-30. 밖이면 서버와 같은 칸·문구로 팝업에서 막는다
// (막지 않으면 팝업이 닫힌 뒤 400이 와서 입력값이 사라진다 — 05 POL-120~129). 순서도 서버와 같다: 범위 → from > to.

export const RANGE_TEXT = {
  REQUIRED: '필수 입력입니다.',
  OUT_OF_RANGE: '날짜를 확인해 주세요.',
  START_AFTER_END: '시작일은 종료일보다 늦을 수 없습니다.',
} as const

/** 08 0.1 기간 날짜 범위 (YYYY-MM-DD 문자열 비교) */
export const RANGE_MIN = '1000-01-01'
export const RANGE_MAX = '9999-12-30'

function check(value: string): string | undefined {
  if (!isValidDate(value)) return RANGE_TEXT.REQUIRED
  if (value < RANGE_MIN || value > RANGE_MAX) return RANGE_TEXT.OUT_OF_RANGE
  return undefined
}

/** 둘 다 있는 날짜, 08 0.1 범위 안, 시작일 ≤ 종료일 (어긋나면 시작일 칸 — 08과 같음) */
export function validateRange(from: string, to: string): { from?: string; to?: string } {
  const errors: { from?: string; to?: string } = {}
  const fromError = check(from)
  const toError = check(to)
  if (fromError) errors.from = fromError
  if (toError) errors.to = toError
  if (!errors.from && !errors.to && from > to) errors.from = RANGE_TEXT.START_AFTER_END
  return errors
}
