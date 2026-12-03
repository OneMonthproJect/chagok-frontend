import { isValidDate } from './date'

// 기간 선택 팝업(shared/ui/DateRangePopover, P2-E6 #225)의 기본 검사. 08의 기간 규칙(15·30·42: 형식, from > to면 from 칸)과 같은 칸·문구.
// 빈 칸·없는 날짜는 다른 화면의 필수 칸과 같은 문구(09 S-10·registerFlow REQUIRED). 쓰는 화면이 validate로 바꿀 수 있다.

export const RANGE_TEXT = {
  REQUIRED: '필수 입력입니다.',
  START_AFTER_END: '시작일은 종료일보다 늦을 수 없습니다.',
} as const

/** 둘 다 있는 날짜, 시작일 ≤ 종료일 (어긋나면 시작일 칸 — 08과 같음) */
export function validateRange(from: string, to: string): { from?: string; to?: string } {
  const errors: { from?: string; to?: string } = {}
  if (!isValidDate(from)) errors.from = RANGE_TEXT.REQUIRED
  if (!isValidDate(to)) errors.to = RANGE_TEXT.REQUIRED
  if (!errors.from && !errors.to && from > to) errors.from = RANGE_TEXT.START_AFTER_END
  return errors
}
