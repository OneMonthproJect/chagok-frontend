// 주 캘린더 칸 배치 (04 F-RSV-05 「주 보기」, 09 S-02, D-63 B08, chagok-frontend#36). 순수 함수.
// - 30분 칸, 기본 표시 08:00~20:00(시작 칸 08:00~19:30).
// - 08:00 전에 시작하는 예약은 맨 앞 열(before), 20:00 이후에 시작하는 예약은 맨 뒤 열(after)에 날짜별로 둔다(빠뜨리지 않음).
//   화면은 날짜가 세로(행)·시간이 가로(열)인 타임라인이다(#83).
// - 칸은 예약 일시 문자열(08 0.1, 오프셋 없음)의 날짜·시각으로만 정한다. 시간대 변환 없음.
// - 같은 칸의 예약 여러 건은 15 응답 순서(시각 순) 그대로 쌓는다.
// - 소요 칸(D-21 개정, slots.ts)이 2칸 이상이면 카드는 시작 칸에만 두고, 이어지는 30분 칸(08:00~19:30 안)에는 continued로 둔다.
//   표 칸을 합치지(rowSpan) 않는다 — 같은 칸에 여러 예약이 쌓일 수 있어 합치면 표가 깨진다.
//   대신 화면이 이어지는 칸을 시작 칸 카드와 붙은 한 덩어리로 그린다(WeekCalendar, chagok-frontend#220 후속).
// - 레인(lanes): 그날 시간이 겹치는 예약 묶음에 2칸 이상 예약이 있으면, 묶음 안 예약을 좌우 레인으로 나눈다(겹치지 않게 가장 앞 빈 레인).
//   한 예약은 시작 칸부터 끝 칸까지 같은 레인이라 덩어리가 옆으로 끊기지 않는다. 1칸 예약만 있는 묶음은 레인 없이 지금처럼 쌓는다.

import { formatTime } from './dates'
import { slotCountOf, slotStarts } from './slots'
import type { ReservationListItem } from './types'

/** 첫 칸 시각 · 표 아래 영역이 시작하는 시각 (D-63 B08) */
export const WEEK_START_TIME = '08:00'
export const WEEK_END_TIME = '20:00'

/** 시작 칸 "08:00" ~ "19:30" (24칸) */
export const WEEK_SLOTS: string[] = Array.from({ length: 24 }, (_, i) => {
  const minutes = 8 * 60 + i * 30
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${minutes % 60 === 0 ? '00' : '30'}`
})

export type ItemsByDate = Record<string, ReservationListItem[]>

export interface WeekPlacement {
  before: ItemsByDate // 08:00 전 시작 (맨 앞 열)
  slots: Record<string, ItemsByDate> // 칸 시각 → 날짜 → 예약
  after: ItemsByDate // 20:00 이후 시작 (맨 뒤 열)
  /** 칸 시각 → 날짜 → 앞 칸에서 이어지는 예약 (소요 칸 2칸 이상) */
  continued: Record<string, ItemsByDate>
  /** 예약 id → 레인 (2칸 이상 예약이 낀 겹침 묶음에만. 없으면 레인 없이 칸 전체 폭) */
  lanes: Record<number, Lane>
}

/** lane: 0부터, lanes: 그 묶음의 레인 수(폭 = 1/lanes) */
export interface Lane {
  lane: number
  lanes: number
}

function minutesOf(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

/** 하루 예약(시각 순)을 겹침 묶음으로 나눠, 2칸 이상 예약이 있는 묶음만 레인을 정한다 */
function assignLanes(dayItems: ReservationListItem[], out: Record<number, Lane>) {
  const spans = dayItems
    .map((item) => {
      const start = minutesOf(formatTime(item.reservedAt))
      return { item, start, end: start + slotCountOf(item) * 30 }
    })
    .sort((a, b) => a.start - b.start)
  let group: typeof spans = []
  let groupEnd = -1
  const flush = () => {
    if (group.some((s) => slotCountOf(s.item) > 1)) {
      const laneEnds: number[] = [] // 레인마다 마지막 예약의 끝
      const picked = group.map((s) => {
        let lane = laneEnds.findIndex((end) => end <= s.start)
        if (lane === -1) lane = laneEnds.length
        laneEnds[lane] = s.end
        return { id: s.item.reservationId, lane }
      })
      for (const p of picked) out[p.id] = { lane: p.lane, lanes: laneEnds.length }
    }
    group = []
    groupEnd = -1
  }
  for (const s of spans) {
    if (group.length > 0 && s.start >= groupEnd) flush()
    group.push(s)
    groupEnd = Math.max(groupEnd, s.end)
  }
  flush()
}

/** "HH:mm" → 그 시각이 들어가는 30분 칸 (예약은 :00·:30이지만 다른 분이 와도 칸을 잃지 않게 내림) */
function slotOf(time: string): string {
  return `${time.slice(0, 2)}:${Number(time.slice(3, 5)) < 30 ? '00' : '30'}`
}

function push(target: ItemsByDate, date: string, item: ReservationListItem) {
  ;(target[date] ??= []).push(item)
}

/** 주의 예약을 맨 앞 열·30분 칸·맨 뒤 열로 나눈다. 주(days) 밖 날짜의 예약은 버린다 */
export function placeWeek(items: ReservationListItem[], days: string[]): WeekPlacement {
  const inWeek = new Set(days)
  const placement: WeekPlacement = { before: {}, slots: {}, after: {}, continued: {}, lanes: {} }
  const byDay: ItemsByDate = {}
  for (const item of items) {
    const date = item.reservedAt.slice(0, 10)
    if (!inWeek.has(date)) continue
    push(byDay, date, item)
    const time = formatTime(item.reservedAt)
    if (time < WEEK_START_TIME) push(placement.before, date, item)
    else if (time >= WEEK_END_TIME) push(placement.after, date, item)
    else push((placement.slots[slotOf(time)] ??= {}), date, item)
    for (const next of slotStarts(time, slotCountOf(item)).slice(1)) {
      if (next >= WEEK_START_TIME && next < WEEK_END_TIME) push((placement.continued[slotOf(next)] ??= {}), date, item)
    }
  }
  for (const dayItems of Object.values(byDay)) assignLanes(dayItems, placement.lanes)
  return placement
}

/** 맨 앞·맨 뒤 열에 예약이 하나라도 있는지 (없으면 그 열을 그리지 않는다) */
export function hasItems(byDate: ItemsByDate): boolean {
  return Object.values(byDate).some((list) => list.length > 0)
}

/**
 * 현재 시각선 위치. now = 서울 "YYYY-MM-DDTHH:mm:ss"(dates.nowSeoul). 08:00~20:00 안이면 날짜·칸·칸 안 위치(0~1), 밖이면 null.
 * LIMIT: 렌더할 때 한 번만 계산한다(타이머 없음) — 다시 그려질 때(이동·새로고침) 갱신된다. 08:00 전·20:00 이후에는 선을 그리지 않는다.
 */
export function nowMarker(now: string): { date: string; slot: string; offset: number } | null {
  const time = formatTime(now)
  if (time < WEEK_START_TIME || time >= WEEK_END_TIME) return null
  return { date: now.slice(0, 10), slot: slotOf(time), offset: (Number(time.slice(3, 5)) % 30) / 30 }
}
