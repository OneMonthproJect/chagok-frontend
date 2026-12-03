// S-11 방문 상세 (P1-보완 03-3, chagok-docs#317·#314, 08 55·11·13). 화면 문구와 「받은 값 → 표시 줄」만 정한다.
// - 방문·기록은 08 55 응답 그대로(11 items[] 한 건과 같은 모양). 날짜·km로 다시 계산하지 않는다.
// - 도면 재활용(#314 ②): 약식 도면 위 6개 항목 위치에 「이 방문에서 기록한 항목」을 표시한다. 점검 주기 상태 색은 쓰지 않는다 —
//   지금의 주기 상태로 오해하지 않게, 기록한 항목은 상세도면의 「정기 관리」와 같은 차콜 번호 + 구분 글자, 안 한 항목은 실버 번호 + 「기록 없음」.
//   구분은 색이 아니라 글자로 알린다. 항목 code는 08 13(itemId → code)으로 찾는다(11·55에는 code가 없다).
// - 항목별 지난 기록(#314 ③): 이미 받은 11 목록(첫 쪽 한 번)에서 이 방문보다 뒤(오래된) 방문의 같은 항목 기록을 최대 3건. 새 조회 없음.
//   이 방문이 첫 쪽 밖이면(isOutsideRecent) 지난 기록 대신 차량 상세의 정비 이력으로 안내한다. 55에 지난 기록을 넣는 계약 변경은 PM 결정(chagok-docs#317).

import { dateDotText } from '@/shared/lib/date'
import { RECORD_TYPE_LABELS, isCustomerStatement } from './maintenanceFlow'
import { GENERIC_TOP, spotOf, type DiagramLayout, type DiagramSpot } from './vehicleDiagramFlow'
import type { InspectResult, ItemCode, RecordType, ServiceItem, Visit } from './types'

export const VISIT_DETAIL_TEXT = {
  TITLE: '방문 상세',
  BACK: '차량 상세',
  LINK: '상세보기',
  SUMMARY_TITLE: '방문 요약',
  RECORDS_TITLE: '이 방문의 기록',
  PREVIOUS_TITLE: '이 항목의 지난 기록',
  NO_PREVIOUS: '이전 방문의 같은 항목 기록이 없습니다.',
  NO_PREVIOUS_RECENT: '최근 방문 기록 안에는 같은 항목 기록이 없습니다.',
  OUTSIDE_RECENT: '최근 방문 기록보다 오래된 방문이라 여기서는 지난 기록을 보여 주지 않습니다. 차량 상세의 정비 이력에서 확인하세요.',
  PREVIOUS_FAILED: '지난 기록을 불러오지 못했습니다.',
  PREVIOUS_MORE: '더 오래된 기록은 차량 상세의 정비 이력에서 볼 수 있습니다.',
  DIAGRAM_TITLE: '이 방문에서 한 항목',
  DIAGRAM_NOTE: '약식 도면 위에 이 방문에서 기록한 항목을 표시합니다. 지금의 점검 주기 상태는 차량 상세에서 확인하세요.',
  DIAGRAM_LIST_LABEL: '항목별 이 방문 기록',
  NOT_DONE: '기록 없음',
  ITEMS_FAILED: '도면에 쓸 항목 정보를 불러오지 못했습니다.',
} as const

/** S-07 방문 줄 「상세보기 →」의 접근 이름(#314 ① 접근성): 「2026.10.27 방문 상세보기」 */
export function visitLinkLabel(visitDate: string): string {
  return `${dateDotText(visitDate)} 방문 ${VISIT_DETAIL_TEXT.LINK}`
}

/** 주소의 visitKey가 08 55 형식(UUID 36자, 07 3.7)인지 — 아니면 부르지 않고 찾을 수 없음으로 둔다 */
export const VISIT_KEY_PATTERN = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
export function parseVisitKey(raw: string | undefined): string | null {
  return raw != null && VISIT_KEY_PATTERN.test(raw) ? raw : null
}

/** 방문 요약 줄의 기록 건수·고객 진술 포함 여부 (#314 ②ⓐ) */
export function visitSummary(visit: Visit): { recordCount: number; hasCustomerStatement: boolean } {
  return { recordCount: visit.records.length, hasCustomerStatement: visit.records.some(isCustomerStatement) }
}

export interface PreviousRecord {
  recordId: number
  date: string
  type: RecordType
  inspectResult: InspectResult | null
}

export const PREVIOUS_LIMIT = 3

/**
 * 이 방문보다 오래된 방문들의 같은 항목 기록, 최신순 최대 3건.
 * history는 11 순서 그대로(최신순). 이 방문이 목록에 있으면 그 뒤 방문만, 없으면(첫 쪽 밖) 방문일이 더 이른 방문만 본다.
 */
export function previousRecords(history: readonly Visit[], visit: Visit, itemId: number, limit = PREVIOUS_LIMIT): PreviousRecord[] {
  const index = history.findIndex((v) => v.visitKey === visit.visitKey)
  const older = index >= 0 ? history.slice(index + 1) : history.filter((v) => v.visitDate < visit.visitDate)
  return older
    .flatMap((v) => v.records.filter((r) => r.itemId === itemId))
    .slice(0, limit)
    .map((r) => ({ recordId: r.recordId, date: r.date, type: r.type, inspectResult: r.inspectResult }))
}

/**
 * 이 방문이 받은 11 첫 쪽 밖인가 — 쪽이 더 있는데 첫 쪽에 이 방문이 없으면, 더 오래된 방문은 모두 다음 쪽에 있어 지난 기록을 알 수 없다.
 * 그때는 「없다」고 하지 않고 차량 상세의 정비 이력으로 안내한다(chagok-frontend#192 PM 사후 리뷰 major 2). 쪽이 하나뿐이면 다 받았으므로 false.
 */
export function isOutsideRecent(history: readonly Visit[], visit: Visit, totalPages: number): boolean {
  return totalPages > 1 && !history.some((v) => v.visitKey === visit.visitKey)
}

export interface VisitDiagramCallout {
  code: ItemCode
  name: string
  /** 이 방문에서 기록한 구분. 기록이 없으면 null */
  type: RecordType | null
  number: number
  spot: DiagramSpot
}

/**
 * 08 13 항목(sortOrder 순) → 도면 표시 줄. 도면 위치가 있는 code만, 쓰지 않는 항목은 이 방문에 기록이 있을 때만 그린다.
 * 한 방문에 같은 항목은 한 번만 기록된다(08 12·37 중복 금지) — 그 기록의 구분을 쓴다.
 */
export function visitDiagramCallouts(
  items: readonly ServiceItem[],
  visit: Visit,
  layout: DiagramLayout = GENERIC_TOP,
): VisitDiagramCallout[] {
  const callouts: VisitDiagramCallout[] = []
  for (const item of [...items].sort((a, b) => a.sortOrder - b.sortOrder)) {
    const spot = spotOf(layout, item.code)
    if (!spot) continue
    const record = visit.records.find((r) => r.itemId === item.itemId)
    if (!record && !item.active) continue
    callouts.push({ code: item.code, name: item.name, type: record?.type ?? null, number: callouts.length + 1, spot })
  }
  return callouts
}

/** 도면 설명 줄의 구분 글자: 기록했으면 구분(교체·점검·외부·거절), 아니면 「기록 없음」 */
export function diagramTypeText(type: RecordType | null): string {
  return type ? RECORD_TYPE_LABELS[type] : VISIT_DETAIL_TEXT.NOT_DONE
}
