// S-09 「항목 기준표」 탭의 입력 판단 (09 S-09, 04 F-ITEM-01, 08 13·27, 07 3.6, chagok-frontend#115). 순수 함수.
// 항목의 켜기·끄기와 개월·km를 바꾸고(27), P1-보완 03-4부터 새 항목을 더한다(56, chagok-docs#316). 상태는 서버가 이 값으로 계산한다 — 화면은 계산하지 않는다.

import type { ItemCreateRequest, ItemUpdateRequest, ServiceItem } from './types'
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

export function cycleFieldError(field: ItemCycleField, draft: Pick<ItemCycleDraft, ItemCycleField>): string | undefined {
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

// ---- 56 새 항목 추가 (P1-보완 03-4, chagok-docs#316, 계약 #317 issuecomment-7343768480) ----

/** 이름 길이·항목 수 상한 — 서버(chagok-backend ItemCreateRequest·ItemService.MAX_ITEMS)와 같다. 막는 것은 서버이고 화면은 미리 알린다 */
export const ITEM_NAME_MAX = 30
export const ITEM_LIMIT = 12
export const NEW_ITEM_TEXT = {
  TITLE: '항목 추가',
  DESC: '정비소에서 쓰는 항목을 더합니다. 추가한 항목은 점검 주기·재점검 대상·기록 입력·예약 목적에 나오고, 약식 도면에는 표시되지 않습니다. 추가한 항목은 지울 수 없고 끌 수만 있습니다.',
  NAME_LABEL: '항목 이름',
  SUBMIT: '추가',
  PENDING: '추가하는 중…',
  DONE: '항목을 추가했습니다.',
  NAME_REQUIRED: '필수 입력입니다.',
  NAME_TOO_LONG: `${ITEM_NAME_MAX}자 이하로 입력해 주세요.`,
  /** 409 CONFLICT — 서버 문구(「이미 사용 중인 값입니다.」) 대신 이름 칸에 */
  DUPLICATE: '이미 있는 항목 이름입니다.',
  LIMIT: `항목은 ${ITEM_LIMIT}개까지 만들 수 있습니다.`,
} as const

export interface NewItemDraft {
  name: string
  cycleMonths: string
  cycleKm: string
}
export type NewItemField = keyof NewItemDraft
export const EMPTY_NEW_ITEM: NewItemDraft = { name: '', cycleMonths: '', cycleKm: '' }

/** 56 개월·km 칸 문구는 서버(ItemCreateRequest)와 같게: 빈 칸 「필수 입력입니다.」, 0 「1 이상이어야 합니다.」, 개월 32767 초과 「32767 이하여야 합니다.」 (계약 #317) */
export const NEW_CYCLE_TEXT = {
  REQUIRED: '필수 입력입니다.',
  MIN: '1 이상이어야 합니다.',
  MONTHS_MAX: '32767 이하여야 합니다.',
} as const

function newCycleError(field: ItemCycleField, value: string): string | undefined {
  const n = parseWholeNumber(value)
  if (n === null) return NEW_CYCLE_TEXT.REQUIRED
  if (Number.isNaN(n) || !Number.isSafeInteger(n)) return CYCLE_VALUE_ERROR // 글자·소수 — 서버는 본문을 읽지 못하는 400이라 문구가 없다
  if (n < 1) return NEW_CYCLE_TEXT.MIN
  if (field === 'cycleMonths' && n > CYCLE_MAX.cycleMonths) return NEW_CYCLE_TEXT.MONTHS_MAX
  return n > CYCLE_MAX[field] ? CYCLE_TOO_LARGE(CYCLE_MAX[field]) : undefined // km INT 초과도 서버 문구 없음
}

export function newItemFieldError(field: NewItemField, draft: NewItemDraft): string | undefined {
  if (field !== 'name') return newCycleError(field, draft[field])
  const name = draft.name.trim()
  if (!name) return NEW_ITEM_TEXT.NAME_REQUIRED
  return name.length > ITEM_NAME_MAX ? NEW_ITEM_TEXT.NAME_TOO_LONG : undefined
}

/** 56 본문(이름은 앞뒤 공백을 지움). 칸이 하나라도 틀리면 null */
export function itemCreateBody(draft: NewItemDraft): ItemCreateRequest | null {
  if ((['name', 'cycleMonths', 'cycleKm'] as const).some((field) => newItemFieldError(field, draft))) return null
  return { name: draft.name.trim(), cycleMonths: cycleValue('cycleMonths', draft.cycleMonths)!, cycleKm: cycleValue('cycleKm', draft.cycleKm)! }
}
