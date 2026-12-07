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
