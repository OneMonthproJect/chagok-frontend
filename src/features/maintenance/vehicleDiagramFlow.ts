// S-07 약식 도면 (P1, 04 F-CUS-08, D-33, 09 S-07 「약식 도면」, chagok-frontend#113).
// - 도면 그림(VehicleTopDrawing)은 데이터가 없는 정적 SVG이고, 이 파일은 「항목 code → 그림 위 위치」와 「08 10 응답 → 표시 줄」만 정한다.
// - 상태는 08 10 items[].status 그대로(StatusBadge). 날짜·km로 다시 계산하지 않는다(CONVENTIONS 7장).
// - 10에 없는 항목(정비소가 끈 항목)은 표시하지 않는다. 08 13을 따로 부르지 않고 새 문구(관리 제외 등)도 만들지 않는다(#113 2026-12-02 제안).
// - 타이어·브레이크패드는 08에서 차량당 한 항목이다. 바퀴마다 따로 상태를 만들지 않고 위치 하나에만 표시한다.
// - 위치는 API가 아니라 화면 상수다(design/references/PAGE_API_MAPPING 10 「DIAGRAM_POS」). 좌표는 GENERIC_TOP.viewBox 기준.
//   차체 유형별 그림을 더하게 되면 같은 모양(viewBox·spots)의 상수를 하나 더 두고 그림과 짝지어 넘긴다(지금은 일반 승용 1종).

import type { BaseItemCode, ItemCode, ItemStatus, ItemStatusItem } from './types'

/** 영역 머리 설명 (디자인 v3.0 S-07 「약식 도면」) */
export const DIAGRAM_TITLE = '약식 도면'
export const DIAGRAM_NOTE = '항목 위치에 점검 주기 상태를 표시합니다. 누르거나 입력하지 않습니다.'
/** 그림 아래 안내 — 실제 차종 도면으로 오해하지 않게, 바퀴 4개를 한 항목으로 본다는 것 */
export const DIAGRAM_CAPTION = '일반 승용차 그림이라 실제 차종의 부품 위치·크기와 다를 수 있습니다. 타이어·브레이크패드는 네 바퀴를 한 항목으로 봅니다.'
export const DIAGRAM_LIST_LABEL = '항목별 점검 주기 상태'
export const DIAGRAM_IMAGE_LABEL = '일반 승용차를 위에서 본 약식 도면'

/**
 * 보기 전환 (chagok-docs#306). 화면 안 전환만이고 저장하지 않는다 — 차량 상세를 열 때마다(다른 차량으로 바뀔 때도) 기본점검.
 * 함께 보기는 넓으면 좌우, 좁으면 위아래(글자 축소 없음).
 */
export const DIAGRAM_VIEWS = [
  { key: 'basic', label: '기본점검' },
  { key: 'detail', label: '상세도면' },
  { key: 'both', label: '함께 보기' },
] as const
export type DiagramView = (typeof DIAGRAM_VIEWS)[number]['key']
export const DEFAULT_DIAGRAM_VIEW: DiagramView = 'basic'
export const DIAGRAM_VIEWS_LABEL = '도면 보기'

export type CalloutRow = 'top' | 'bottom'

export interface DiagramSpot {
  /** 부품 위치(그림 좌표) — 표시 점이 놓이는 곳 */
  anchor: { x: number; y: number }
  /** 설명이 놓이는 줄(그림 위·아래)과 그 줄 안의 가로 위치(그림 좌표 x) */
  row: CalloutRow
  slotX: number
}

export interface DiagramLayout {
  viewBox: { width: number; height: number }
  /** 기본 6개 code만 위치가 있다. 정비소가 추가한 CUSTOM_n은 도면에 그리지 않는다(chagok-docs#316 ⑥) */
  spots: Record<BaseItemCode, DiagramSpot>
}

/**
 * 일반 승용차(앞이 왼쪽, 위가 조수석 쪽) 위에서 본 그림의 항목 위치.
 * 엔진오일 = 엔진 위 주입구, 에어클리너 = 엔진룸 조수석 쪽 흡기 상자, 배터리 = 엔진룸 운전석 쪽,
 * 에어컨필터 = 조수석 대시보드(글로브박스) 안, 브레이크패드 = 운전석 쪽 앞바퀴 캘리퍼, 타이어 = 운전석 쪽 뒷바퀴.
 */
export const GENERIC_TOP: DiagramLayout = {
  viewBox: { width: 1000, height: 480 },
  spots: {
    AIR_CLEANER: { anchor: { x: 166, y: 125 }, row: 'top', slotX: 130 },
    ENGINE_OIL: { anchor: { x: 196, y: 186 }, row: 'top', slotX: 380 },
    AC_FILTER: { anchor: { x: 356, y: 164 }, row: 'top', slotX: 630 },
    BATTERY: { anchor: { x: 145, y: 346 }, row: 'bottom', slotX: 130 },
    BRAKE_PAD: { anchor: { x: 248, y: 396 }, row: 'bottom', slotX: 380 },
    TIRE: { anchor: { x: 700, y: 412 }, row: 'bottom', slotX: 700 },
  },
}

export interface DiagramCallout {
  code: ItemCode
  name: string
  status: ItemStatus
  /** 표시 점과 설명을 잇는 번호(받은 순서 1부터) */
  number: number
  spot: DiagramSpot
}

/**
 * 08 10 items[] → 도면 표시 줄. 받은 순서(sortOrder) 그대로 번호를 붙인다.
 * 위치가 없는 code(08 0.4 밖 값)는 건너뛴다 — 지어낸 위치에 그리지 않는다.
 */
export function diagramCallouts(items: ItemStatusItem[], layout: DiagramLayout = GENERIC_TOP): DiagramCallout[] {
  const callouts: DiagramCallout[] = []
  for (const item of items) {
    const spot = spotOf(layout, item.code)
    if (!spot) continue
    callouts.push({ code: item.code, name: item.name, status: item.status, number: callouts.length + 1, spot })
  }
  return callouts
}

/** 그 code의 도면 위치. 기본 6개 밖(CUSTOM_n·08 0.4 밖 값)이면 undefined — 지어낸 위치에 그리지 않는다 */
export function spotOf(layout: DiagramLayout, code: ItemCode): DiagramSpot | undefined {
  return Object.prototype.hasOwnProperty.call(layout.spots, code) ? layout.spots[code as BaseItemCode] : undefined
}

/** 그림 좌표 → 그림 상자 안 백분율(표시 점·설명을 HTML로 얹을 때) */
export function percentOf(value: number, total: number): string {
  return `${Math.round((value / total) * 10000) / 100}%`
}
