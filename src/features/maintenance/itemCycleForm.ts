// S-09 「항목 기준표」 탭의 입력 판단 (09 S-09, 04 F-ITEM-01, 08 13·27, 07 3.6, chagok-frontend#115). 순수 함수.
// 6개 항목의 켜기·끄기와 개월·km만 바꾼다(새 항목 추가는 P2, D-59). 상태는 서버가 이 값으로 계산한다 — 화면은 계산하지 않는다.

import type { ItemUpdateRequest, ServiceItem } from './types'
import { parseWholeNumber } from './visitRecordFlow'

/** 개월·km 오류 💡 — 07 3.6 「0보다 큼」, 정수. 09에 문구가 없다 ❓ */
export const CYCLE_VALUE_ERROR = '1 이상의 정수로 입력해 주세요.'

export interface ItemCycleDraft {
  active: boolean
  cycleMonths: string
  cycleKm: string
}
export type ItemCycleField = 'cycleMonths' | 'cycleKm'

export function draftOf(item: ServiceItem): ItemCycleDraft {
  return { active: item.active, cycleMonths: String(item.cycleMonths), cycleKm: String(item.cycleKm) }
}

/**
 * 입력 칸 문자열 → 양의 정수, 아니면 null. 쉼표·정수 판정은 같은 feature의 parseWholeNumber를 쓴다(10,000 허용).
 * LIMIT: 상한이 08 27에 아직 없다 ❓(07 3.6 cycle_months SMALLINT·cycle_km INT) — 서버 검증이 정해지면 여기·문구에 반영한다.
 */
export function parseCycle(value: string): number | null {
  const n = parseWholeNumber(value)
  return n !== null && Number.isSafeInteger(n) && n > 0 ? n : null
}

export function cycleFieldError(field: ItemCycleField, draft: ItemCycleDraft): string | undefined {
  return parseCycle(draft[field]) === null ? CYCLE_VALUE_ERROR : undefined
}

/** 서버 값과 다른 필드만 담은 27 본문. 바뀐 게 없거나 칸이 틀리면 null(저장 버튼 비활성) */
export function itemUpdateBody(item: ServiceItem, draft: ItemCycleDraft): ItemUpdateRequest | null {
  const months = parseCycle(draft.cycleMonths)
  const km = parseCycle(draft.cycleKm)
  if (months === null || km === null) return null
  const body: ItemUpdateRequest = {}
  if (draft.active !== item.active) body.active = draft.active
  if (months !== item.cycleMonths) body.cycleMonths = months
  if (km !== item.cycleKm) body.cycleKm = km
  return Object.keys(body).length > 0 ? body : null
}
