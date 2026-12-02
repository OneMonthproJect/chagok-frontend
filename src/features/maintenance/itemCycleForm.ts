// S-09 「항목 기준표」 탭의 입력 판단 (09 S-09, 04 F-ITEM-01, 08 13·27, 07 3.6, chagok-frontend#115). 순수 함수.
// 6개 항목의 켜기·끄기와 개월·km만 바꾼다(새 항목 추가는 P2, D-59). 상태는 서버가 이 값으로 계산한다 — 화면은 계산하지 않는다.

import type { ItemUpdateRequest, ServiceItem } from './types'
import { parseWholeNumber } from './visitRecordFlow'

/** 개월·km 오류 💡 — 07 3.6 「0보다 큼」, 정수. 09에 문구가 없다 ❓ */
export const CYCLE_VALUE_ERROR = '1 이상의 정수로 입력해 주세요.'
/** 상한 — 백엔드 27(chagok-backend#174 ItemUpdateRequest)과 같다: 개월은 SMALLINT(32767), km는 INT(07 3.6). 08 27에는 아직 없다 ❓ */
export const CYCLE_MAX = { cycleMonths: 32767, cycleKm: 2147483647 } as const
export const CYCLE_TOO_LARGE = (max: number) => `${max.toLocaleString('ko-KR')} 이하로 입력해 주세요.`

export interface ItemCycleDraft {
  active: boolean
  cycleMonths: string
  cycleKm: string
}
export type ItemCycleField = 'cycleMonths' | 'cycleKm'

export function draftOf(item: ServiceItem): ItemCycleDraft {
  return { active: item.active, cycleMonths: String(item.cycleMonths), cycleKm: String(item.cycleKm) }
}

/** 입력 칸 문자열 → 양의 정수, 아니면 null. 쉼표·정수 판정은 같은 feature의 parseWholeNumber를 쓴다(10,000 허용) */
export function parseCycle(value: string): number | null {
  const n = parseWholeNumber(value)
  return n !== null && Number.isSafeInteger(n) && n > 0 ? n : null
}

/** 칸 값이 저장할 수 있는 범위(1 ~ 상한)면 그 수, 아니면 null */
function cycleValue(field: ItemCycleField, value: string): number | null {
  const n = parseCycle(value)
  return n !== null && n <= CYCLE_MAX[field] ? n : null
}

export function cycleFieldError(field: ItemCycleField, draft: ItemCycleDraft): string | undefined {
  const n = parseCycle(draft[field])
  if (n === null) return CYCLE_VALUE_ERROR
  return n > CYCLE_MAX[field] ? CYCLE_TOO_LARGE(CYCLE_MAX[field]) : undefined
}

/** 서버 값과 다른 필드만 담은 27 본문. 바뀐 게 없거나 칸이 틀리면 null(저장 버튼 비활성) */
export function itemUpdateBody(item: ServiceItem, draft: ItemCycleDraft): ItemUpdateRequest | null {
  const months = cycleValue('cycleMonths', draft.cycleMonths)
  const km = cycleValue('cycleKm', draft.cycleKm)
  if (months === null || km === null) return null
  const body: ItemUpdateRequest = {}
  if (draft.active !== item.active) body.active = draft.active
  if (months !== item.cycleMonths) body.cycleMonths = months
  if (km !== item.cycleKm) body.cycleKm = km
  return Object.keys(body).length > 0 ? body : null
}
