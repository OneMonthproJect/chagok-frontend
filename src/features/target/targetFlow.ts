// S-04 재점검 대상의 표시 규칙 (09 S-04, 08 14, chagok-frontend#27). 화면 없이 테스트하도록 순수 함수.
// 상태·정렬·대상 판정은 서버 값 그대로 — 여기서는 글자로 바꾸기만 한다.

import { dateDotText } from '@/shared/lib/date'
import { itemNoteTag } from '@/shared/lib/noteTag'
import type { ActiveReservation, Target, TargetItem } from './types'

/** 빈 상태 문구 (09 S-04·5장) */
export const NO_TARGETS_MESSAGE = '지금 연락할 고객이 없습니다.'
export const LOAD_FAILED_MESSAGE = '재점검 대상을 불러오지 못했습니다.'

const STATUS_WORD: Record<TargetItem['status'], string> = { DUE: '도래', SOON: '임박' }

/** 줄 요약 꼬리표: 상태별 개수 (디자인 "도래 1"·"임박 1"), 도래 먼저 */
export function statusCounts(items: TargetItem[]): { status: TargetItem['status']; label: string }[] {
  return (['DUE', 'SOON'] as const)
    .map((status) => ({ status, count: items.filter((i) => i.status === status).length }))
    .filter((c) => c.count > 0)
    .map((c) => ({ status: c.status, label: `${STATUS_WORD[c.status]} ${c.count}` }))
}

/**
 * 펼침: ItemStatusList variant target 모양 (다음 정비일·기준 기록일).
 * 꼬리표(지난 방문 거절·지난 점검 주의, 04 F-CYC-02)는 08 14 값 그대로 이름 옆 tag로 — 상태는 바꾸지 않는다.
 */
export function itemRows(items: TargetItem[]) {
  return items.map((i) => ({
    id: i.itemId,
    name: i.name,
    status: i.status,
    tag: itemNoteTag(i),
    details: [
      { label: '다음 정비일', value: dateDotText(i.nextDueDate) },
      { label: '기준 기록일', value: dateDotText(i.baseDate) },
    ],
  }))
}

/** "예약 있음 · 11/26 10:00" */
export function activeReservationText(active: ActiveReservation): string {
  const [, m, d] = active.reservedAt.slice(0, 10).split('-').map(Number)
  return `예약 있음 · ${m}/${d} ${active.reservedAt.slice(11, 16)}`
}

/** 「연락함(날짜)」 꼬리표 (04 F-CON-02, 08 14 contactedAt): "연락함(11/27)". 30일 판정은 서버가 한다(null이면 꼬리표 없음) */
export function contactedText(date: string): string {
  const [, m, d] = date.split('-').map(Number)
  return `연락함(${m}/${d})`
}

/** S-02 패널로 가는 쿼리 (?date=&reservation=) */
export function reservationQuery(active: ActiveReservation): { date: string; reservation: string } {
  return { date: active.reservedAt.slice(0, 10), reservation: String(active.reservationId) }
}

/** M-02 「재점검 추천 차량」 수 (chagok-frontend#252) */
export const RECOMMEND_COUNT = 2

/**
 * M-02 빈 검색의 「재점검 추천 차량」 (chagok-frontend#252, 사용자 결정 2026-12-06): 14 서버 정렬(도래 먼저 → 다음 정비일 이른 순) 그대로
 * 앞에서부터, 유효 예약(activeReservation, D-22 — 목적 무관)이 있는 차량은 뺀다. 무작위가 아니다(D-98 ⑥ 사실 기반). 대상 판정은 서버 값 그대로.
 * 반환 모양은 VehiclePicker 선택지(customer feature)와 같은 칸 + note(대표 항목 글자) — 조립은 pages가 한다.
 */
export function recommendedVehicles(targets: Target[], count = RECOMMEND_COUNT) {
  return targets
    .filter((t) => t.activeReservation === null)
    .slice(0, count)
    .map((t) => ({
      vehicleId: t.vehicleId,
      plateNumber: t.plateNumber,
      customerId: t.customerId,
      customerName: t.customerName,
      phone: t.phone,
      note: recommendNote(t.targetItems),
    }))
}

/**
 * 대표 재점검 항목 글자 「엔진오일 외 1 · 도래 · 다음 정비일 2026.11.20」 — 대표 = 다음 정비일이 가장 이른 항목(같으면 서버 순서).
 * 항목이 많아도 한 줄로 줄인다(모달 높이). 상태·날짜는 14 값 그대로.
 */
export function recommendNote(items: TargetItem[]): string | null {
  if (items.length === 0) return null
  const first = items.reduce((a, b) => (b.nextDueDate < a.nextDueDate ? b : a))
  const more = items.length > 1 ? ` 외 ${items.length - 1}` : ''
  return `${first.name}${more} · ${STATUS_WORD[first.status]} · 다음 정비일 ${dateDotText(first.nextDueDate)}`
}

/** M-02에 채울 차량 */
export function vehicleOf(target: Target) {
  return { vehicleId: target.vehicleId, plateNumber: target.plateNumber, customerName: target.customerName }
}

// ---- S-04 목록 도구: 검색·필터 2개·정렬 (chagok-frontend#257, 사용자 요청 2026-12-07) ----
// 14는 전체를 한 번에 주므로 화면에서 거르고 정렬한 뒤 쪽을 자른다(shared/lib/paging slicePage — 받은 쪽만 거르지 않음).
// 상태(도래·임박)는 14 status 값 그대로 비교만 한다 — 화면에서 판정하지 않는다.

/** 상태 필터 값: '' = 전체 */
export type TargetStatusFilter = '' | TargetItem['status']

export const STATUS_FILTER_OPTIONS: { value: TargetStatusFilter; label: string }[] = [
  { value: '', label: '전체 상태' },
  { value: 'DUE', label: '도래' },
  { value: 'SOON', label: '임박' },
]

/** 정렬 값. 기본은 14 서버 순서(도래 먼저 → 다음 정비일 이른 순) */
export const TARGET_SORT_OPTIONS = [
  { value: 'server', label: '기본(도래 먼저)' },
  { value: 'nextDue', label: '다음 정비일 이른 순' },
  { value: 'customer', label: '고객 이름순' },
  { value: 'plate', label: '차량번호순' },
] as const

export interface TargetListOptions {
  q: string
  status: TargetStatusFilter
  itemId: number | null
  sort: string
}

/** URL 값 → 상태 필터. 모르는 값이면 전체 */
export function statusFilterFromUrl(value: string | null): TargetStatusFilter {
  return value === 'DUE' || value === 'SOON' ? value : ''
}

/** URL 값 → 항목 id. 숫자가 아니면 전체(null) */
export function itemFilterFromUrl(value: string | null): number | null {
  const n = Number(value)
  return value !== null && value !== '' && Number.isInteger(n) && n > 0 ? n : null
}

/** 검색 비교용: 띄어쓰기·하이픈을 빼고 소문자로(S-05 검색 안내와 같은 규칙) */
const normalize = (text: string) => text.replace(/[\s-]/g, '').toLowerCase()

/** 한국어 정렬 비교기 — 비교마다 localeCompare(..., 'ko')로 만들지 않고 모듈에서 한 번만(chagok-frontend#289 m10). 결과는 같다 */
const koCollator = new Intl.Collator('ko')

/** 정비 항목 필터 선택지: 지금 목록에 나온 항목(14 targetItems[]), 이름순 */
export function itemFilterOptions(targets: Target[]): { itemId: number; name: string }[] {
  const byId = new Map<number, string>()
  targets.forEach((t) => t.targetItems.forEach((i) => { if (!byId.has(i.itemId)) byId.set(i.itemId, i.name) }))
  return [...byId].map(([itemId, name]) => ({ itemId, name })).sort((a, b) => koCollator.compare(a.name, b.name))
}

/** 차량의 가장 이른 다음 정비일(14 값 그대로) */
const earliestDue = (t: Target) => t.targetItems.reduce((min, i) => (i.nextDueDate < min ? i.nextDueDate : min), '9999-12-31')

const COMPARE: Record<string, ((a: Target, b: Target) => number) | undefined> = {
  nextDue: (a, b) => earliestDue(a).localeCompare(earliestDue(b)),
  customer: (a, b) => koCollator.compare(a.customerName, b.customerName),
  plate: (a, b) => koCollator.compare(a.plateNumber, b.plateNumber),
}

/**
 * 검색(고객 이름·연락처(14 마스킹 값 그대로)·차량번호) → 상태 필터(그 상태 항목이 하나라도) → 항목 필터(그 항목이 대상에) → 정렬.
 * 정렬이 같으면 서버 순서를 지킨다(안정 정렬). 원본 배열은 바꾸지 않는다.
 */
export function applyTargetListOptions(targets: Target[], { q, status, itemId, sort }: TargetListOptions): Target[] {
  const query = normalize(q)
  const filtered = targets.filter((t) =>
    (!query || [t.customerName, t.phone, t.plateNumber].some((v) => normalize(v).includes(query)))
    && (!status || t.targetItems.some((i) => i.status === status))
    && (itemId === null || t.targetItems.some((i) => i.itemId === itemId)))
  const compare = COMPARE[sort]
  return compare ? [...filtered].sort(compare) : filtered
}

/** 검색·필터가 하나라도 걸려 있는지(머리 「검색 결과 n대」용). 검색어는 실제 비교와 같은 규칙(띄어쓰기·하이픈 무시)으로 본다 */
export function hasTargetFilter({ q, status, itemId }: TargetListOptions): boolean {
  return normalize(q) !== '' || status !== '' || itemId !== null
}

/**
 * 주소의 항목 id가 지금 선택지에 없으면(직접 입력·연락 뒤 그 항목 차량이 빠짐) 필터를 걸지 않는다 —
 * 선택창은 「전체 항목」인데 목록만 0건이 되는 어긋남을 막는다
 */
export function effectiveItemFilter(itemId: number | null, options: { itemId: number }[]): number | null {
  return itemId !== null && options.some((o) => o.itemId === itemId) ? itemId : null
}

/** 도래 항목이 하나라도 있는 차량 수(14 status 그대로 세기만) — 이름·차량번호로 정렬해 도래 차량이 뒤쪽으로 가도 머리에서 알 수 있게 */
export function dueVehicleCount(targets: Target[]): number {
  return targets.filter((t) => t.targetItems.some((i) => i.status === 'DUE')).length
}

export const NO_MATCH_MESSAGE = '조건에 맞는 대상 차량이 없습니다.'
