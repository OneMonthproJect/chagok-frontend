// 정비 기록·항목 상태의 표시 규칙·문구 (09 S-07·5장, 04 F-CUS-05·F-CYC-01, 08 10·11). 화면 없이 테스트할 수 있게 순수 함수로 둔다.
// 상태(미확인/여유/임박/도래)·도래 근거·다음 정비일·다음 정비 km는 서버(08 10) 값 그대로 쓴다.
// 여기서 날짜·주행거리로 상태나 다음 정비일을 계산하지 않는다(CONVENTIONS 7장). 바꾸는 것은 글자 모양(날짜 점 표기·천 단위 쉼표)뿐이다.

import { dateDotText } from '@/shared/lib/date'
import { itemNoteTag } from '@/shared/lib/noteTag'
import { CUSTOMER_STATEMENT_LABEL } from '@/shared/lib/recordDisplay'
import type { BaseRecord, ItemStatusItem, RecordType, ServiceItem, Visit, VisitListResponse } from './types'

/** 08 0.4 정비 구분 글자 */
export const RECORD_TYPE_LABELS: Record<RecordType, string> = {
  REPLACE: '교체',
  INSPECT: '점검',
  EXTERNAL: '외부',
  DECLINE: '거절',
}

/**
 * 외부 기록 표시 (09 S-07 「외부는 "고객 진술" 표시」, 08 0.4 출처 CUSTOMER_STATEMENT)·점검 결과 글자(F-MNT-03)·고객 진술 판정.
 * S-02 패널(reservation)과 같이 쓰므로 shared/lib/recordDisplay에 두고 여기서는 다시 내보낸다(이 feature 안의 import는 그대로).
 * 10 baseRecord에는 source가 없어 type EXTERNAL로 정한다(baseRecordText). 정비 이력(08 11)은 isCustomerStatement.
 */
export { CUSTOMER_STATEMENT_LABEL, INSPECT_RESULT_LABELS, isCustomerStatement } from '@/shared/lib/recordDisplay'

/** 빈 상태 (09 5장 S-07 이력 없음) + 이어지는 버튼 */
export const NO_HISTORY_MESSAGE = '정비 이력이 없습니다.'
/** S-07 머리 버튼·이력 없음 버튼 (09 S-07·5장) → S-08 */
export const RECORD_VISIT_LABEL = '방문 기록'

/** S-08 저장 성공 → S-07 이동 때 넘기는 화면 상태 키와 안내 (#110 21절).
 *  12 응답이 성공일 때만 붙인다(실패·응답 미확인은 붙이지 않음). 저장 시각은 08 11에 없어 보이지 않는다(현재 시각으로 대신하지 않음) */
export const VISIT_SAVED_STATE = 'visitSaved'
export const VISIT_SAVED_MESSAGE = '정비 기록을 저장했습니다.'

/** 점검 주기 영역 설명 (04 F-CYC-01 기준 기록, T12·T13) */
export const ITEM_STATUS_NOTE = '마지막 교체·외부 기록이 기준입니다. 점검·거절 기록은 기준이 아닙니다.'

/** 점검 주기 표 열 (09 S-07: 항목 · 상태 · 기준 기록(날짜·km·구분) · 다음 정비일 · 다음 정비 km) */
export const ITEM_STATUS_COLUMNS = {
  BASE: '기준 기록',
  NEXT_DATE: '다음 정비일',
  NEXT_KM: '다음 정비 km',
} as const

/** 도래 근거 표시 (04 F-CUS-05 출력 「근거」, 08 10 dueReason). 근거가 된 칸 값 뒤에 붙인다 */
export const DUE_REASON_SUFFIX = ' (도래 근거)'

export const SHOW_MORE_LABEL = '더 보기'
/** P1-보완(chagok-docs#317 03): S-04에서 연 정비 이력에서 지금 재점검 대상인 항목의 기록 꼬리표 */
export const TARGET_ITEM_LABEL = '재점검 대상'
export const MORE_FAILED_MESSAGE = '이력을 더 불러오지 못했습니다.'

/** P1-보완(chagok-docs#317 03) 공통 「정비 이력」 대화상자 문구. 미입력 문구는 S-06 차량 카드(features/customer detailFlow)와 같게 둔다 */
export const HISTORY_DIALOG_TEXT = {
  TITLE: '정비·점검 이력',
  SUMMARY_LABEL: '차량 요약',
  PAST_NOTE: '방문마다 그때 저장한 기록입니다. 지금의 점검 주기·다음 정비일은 차량 상세의 점검 주기 표에서 확인하세요.',
  MISSING: '미입력',
  MODEL_YEAR_MISSING: '연식 미입력',
  VEHICLE_LOADING: '차량 정보를 불러오는 중',
  VEHICLE_FAILED: '차량 정보를 불러오지 못했습니다.',
  HISTORY_LOADING: '정비 이력을 불러오는 중',
  HISTORY_FAILED: '정비 이력을 불러오지 못했습니다.',
  NOT_FOUND: '차량을 찾을 수 없습니다.',
} as const

/** 공통 「정비 이력」을 여는 버튼 문구 (03 지시: S-07 · S-06 · S-04). 목록 안 버튼은 차량번호를 붙인 이름을 쓴다(historyOpenName) */
export const HISTORY_OPEN_LABELS = {
  VEHICLE: '전체 이력 상세보기',
  CUSTOMER: '점검 이력 상세보기',
  TARGET: '점검 이력',
} as const

/** 같은 버튼이 여러 개인 목록(S-06 차량 카드·S-04 줄)에서 스크린리더가 어느 차량인지 알게: "12가0001 점검 이력 상세보기".
 *  보이는 문구를 그대로 포함한다(접근 이름에 보이는 글자 포함, WCAG 2.5.3) */
export function historyOpenName(plateNumber: string, label: string): string {
  return `${plateNumber} ${label}`
}

/** 차종·연식 한 줄: "아반떼 · 2019년식", 연식이 비었으면 "아반떼 · 연식 미입력" */
export function modelLineText(model: string, modelYear: number | null): string {
  return `${model} · ${modelYear == null ? HISTORY_DIALOG_TEXT.MODEL_YEAR_MISSING : `${modelYear}년식`}`
}

/** P1-보완 03-2(chagok-docs#317) 정비 이력 필터 문구. 시작일>종료일 문구는 서버(08 11 400 from)와 같다 */
export const HISTORY_FILTER_TEXT = {
  LABEL: '정비 이력 필터',
  ITEM: '항목',
  ALL_ITEMS: '전체 항목',
  INACTIVE_SUFFIX: ' (사용 안 함)',
  FROM: '시작일',
  TO: '종료일',
  APPLY: '조회',
  RESET: '필터 초기화',
  FROM_AFTER_TO: '시작일은 종료일보다 늦을 수 없습니다.',
  NO_MATCH: '조건에 맞는 이력이 없습니다.',
} as const

export interface HistoryFilterDraft {
  itemId: string
  from: string
  to: string
}

export interface HistoryFilterValue {
  itemId?: number
  from?: string
  to?: string
}

/** 필터 항목 선택지: 08 13 전체를 sortOrder 순으로, 끈 항목은 「(사용 안 함)」 — 지난 이력에는 남아 있으므로 빼지 않는다 */
export function historyFilterItems(items: readonly ServiceItem[] | null): { itemId: number; label: string }[] {
  return (items ?? [])
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((item) => ({ itemId: item.itemId, label: item.active ? item.name : `${item.name}${HISTORY_FILTER_TEXT.INACTIVE_SUFFIX}` }))
}

/** 시작일 > 종료일이면 시작일 칸 오류(요청하지 않음). 날짜 형식은 input type=date가 맞춘다 */
export function validateHistoryFilter(draft: HistoryFilterDraft): Partial<Record<keyof HistoryFilterDraft, string>> {
  if (draft.from && draft.to && draft.from > draft.to) return { from: HISTORY_FILTER_TEXT.FROM_AFTER_TO }
  return {}
}

export function isHistoryFilterEmpty(filter: HistoryFilterValue): boolean {
  return filter.itemId === undefined && !filter.from && !filter.to
}

/** 결과 건수 한 줄 — 방문과 기록 건수를 나눠 보인다(08 11 totalElements·recordCount, 서버 값 그대로) */
export function historyResultText(filtered: boolean, totalElements: number, recordCount: number): string {
  return filtered ? `조건에 맞는 방문 ${totalElements}건 · 기록 ${recordCount}건` : `전체 기록 ${recordCount}건`
}

/** 대화상자 요약의 방문 횟수 "3회" (08 11 visitCount, 외부 기록만 있는 방문 제외) */
export function visitCountShortText(visitCount: number): string {
  return `${visitCount}회`
}

/** 45000 → "45,000 km", 비었으면 null */
export function kmText(mileage: number | null): string | null {
  return mileage == null ? null : `${mileage.toLocaleString('ko-KR')} km`
}

/** 기준 기록 "2026.09.24 · 45,000 km · 교체" (km가 없으면 빼고, 외부는 "외부(고객 진술)"). 없으면 null(미확인) */
export function baseRecordText(baseRecord: BaseRecord | null): string | null {
  if (!baseRecord) return null
  const type = baseRecord.type === 'EXTERNAL' ? `${RECORD_TYPE_LABELS.EXTERNAL}(${CUSTOMER_STATEMENT_LABEL})` : RECORD_TYPE_LABELS[baseRecord.type]
  return [dateDotText(baseRecord.date), kmText(baseRecord.mileage), type].filter(Boolean).join(' · ')
}

/** shared/ui/ItemStatusList의 한 줄 모양 (API 타입을 모르는 공통 UI에 넘긴다) */
export interface ItemStatusRow {
  id: number
  name: string
  status: ItemStatusItem['status']
  tag?: string
  details: { label: string; value: string | null }[]
}

/** 08 10 items[] → ItemStatusList variant="table"·"preview" 줄. 순서는 받은 순서(sortOrder) 그대로 */
export function itemStatusTableRows(items: ItemStatusItem[]): ItemStatusRow[] {
  return items.map((item) => {
    const nextDate = item.nextDueDate == null ? null : dateDotText(item.nextDueDate)
    const nextKm = kmText(item.nextDueMileage)
    return {
      id: item.itemId,
      name: item.name,
      status: item.status,
      tag: itemNoteTag(item),
      details: [
        { label: ITEM_STATUS_COLUMNS.BASE, value: baseRecordText(item.baseRecord) },
        { label: ITEM_STATUS_COLUMNS.NEXT_DATE, value: nextDate && item.dueReason === 'DATE' ? nextDate + DUE_REASON_SUFFIX : nextDate },
        { label: ITEM_STATUS_COLUMNS.NEXT_KM, value: nextKm && item.dueReason === 'KM' ? nextKm + DUE_REASON_SUFFIX : nextKm },
      ],
    }
  })
}

/** 정비 이력 머리 아래 (디자인 v3.0 S-07). 방문 수는 서버 08 11 visitCount(외부 기록만 있는 방문 제외, POL-45) 그대로 — totalElements(묶음 수)를 쓰지 않는다(chagok-docs#317 ⑳) */
export function visitCountText(visitCount: number): string {
  return `방문 단위 · 최신순 · 방문 ${visitCount}회`
}

/** 방문 줄 보조 글: "45,000 km · 김정비" (주행거리가 비었으면 "—") */
export function visitMetaText(visit: Pick<Visit, 'mileage' | 'staffName'>): string {
  return `${kmText(visit.mileage) ?? '—'} · ${visit.staffName}`
}

/** 마지막으로 받은 쪽 뒤에 더 있는지 (서버 totalPages 기준) */
export function hasMoreVisits(last: Pick<VisitListResponse, 'page' | 'totalPages'> | null): boolean {
  return last != null && last.page + 1 < last.totalPages
}

/**
 * 더 보기로 받은 쪽을 앞 목록 뒤에 붙인다. 그사이 새 방문이 저장돼 쪽 경계가 밀리면 같은 visitKey가 다시 올 수 있어 한 번만 둔다.
 * LIMIT: 밀려서 빠지는 방문은 없다(최신순이라 새 방문은 맨 앞에 생기고 뒤로만 밀린다) / 다시 불러오기 하면 처음부터 다시 받는다.
 */
export function appendVisits(current: Visit[], next: Visit[]): Visit[] {
  const seen = new Set(current.map((visit) => visit.visitKey))
  return [...current, ...next.filter((visit) => !seen.has(visit.visitKey))]
}

/**
 * S-08 저장 전 미리보기 문구 (09 S-08 3번, 04 F-VIS-01, 05 POL-04, 디자인 v3.0 S-08 미리보기 카드).
 * "확인이 필요한 항목"으로 쓰고 진단 표현을 쓰지 않는다.
 */
export const PREVIEW_MESSAGES = {
  CHIP: '저장 전 미리보기 — 기록되지 않음',
  TITLE: '확인이 필요한 항목',
  STATE_LOADING: '불러오는 중',
  STATE_FAILED: '불러오지 못함',
  STATE_READY: '최신',
  FAILED: '미리보기를 불러오지 못했습니다.',
  NO_EFFECT: '기록 저장에는 영향이 없습니다.',
} as const

/**
 * 미리보기 판정 기준 한 줄 (디자인 v3.0). 기준일·주행거리는 서버 응답(08 10 asOf·inputMileage) 그대로 보인다.
 * "판정 기준일 오늘(2026.11.24) · 날짜 + 입력한 주행거리 55,000 km 기준. 방문일은 미리보기 기준을 바꾸지 않습니다."
 */
export function previewBasisText(data: { asOf: string; inputMileage: number | null }): string {
  const basis =
    data.inputMileage == null ? '날짜 기준만 — 주행거리를 넣으면 거리 기준도 봅니다' : `날짜 + 입력한 주행거리 ${kmText(data.inputMileage)} 기준`
  return `판정 기준일 오늘(${dateDotText(data.asOf)}) · ${basis}. 방문일은 미리보기 기준을 바꾸지 않습니다.`
}
