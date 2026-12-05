// 「고객 집계」 카드의 기간 (09 S-02 P1: 이번 달·지난달·직접 선택, F-STAT-01). 순수 함수.
// 날짜는 "YYYY-MM-DD" 문자열 그대로 다룬다(shared/lib/date 규칙 — new Date().toISOString()으로 바꾸지 않음).
// 이번 달·지난달은 그 달 1일~말일 전체다. 숫자의 계산(신규·재방문)은 서버 몫이고, 여기서는 기간만 만든다.

import { addDays } from '@/shared/lib/date'
import { validateRange } from '@/shared/lib/dateRange'
import type { CustomerStatsQuery } from './types'

export type StatsPreset = 'thisMonth' | 'lastMonth' | 'custom'

const pad = (n: number) => String(n).padStart(2, '0')

/** today(서울 YYYY-MM-DD)가 속한 달에서 offset만큼 옮긴 달의 1일~말일 */
export function monthRange(today: string, offset: number): CustomerStatsQuery {
  const [y, m] = today.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 + offset, 1))
  const year = first.getUTCFullYear()
  const month = first.getUTCMonth() + 1
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(lastDay)}` }
}

/** 이번 달·지난달 프리셋의 기간 */
export function presetRange(preset: Exclude<StatsPreset, 'custom'>, today: string): CustomerStatsQuery {
  return monthRange(today, preset === 'thisMonth' ? 0 : -1)
}

/**
 * 오늘까지 최근 n개월: n개월 전 같은 날의 다음 날 ~ 오늘 (예: 12-03의 3개월 → 09-04 ~ 12-03).
 * n개월 전 달에 그 날이 없으면 그 달 말일로 맞춘다(05-31의 3개월 전 → 02-28·29).
 */
export function recentMonths(today: string, n: number): CustomerStatsQuery {
  const [y, m, d] = today.split('-').map(Number)
  const index = y * 12 + (m - 1) - n
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const back = `${year}-${pad(month)}-${pad(Math.min(d, lastDay))}`
  return { from: addDays(back, 1), to: today }
}

/** 기간 팝업 빠른 선택 (P2-E6 #225): 이번 달·지난달(그 달 1일~말일)·최근 3·6개월·1년(오늘까지) */
export function quickRanges(today: string): { key: string; label: string; range: CustomerStatsQuery }[] {
  return [
    { key: 'thisMonth', label: '이번 달', range: monthRange(today, 0) },
    { key: 'lastMonth', label: '지난달', range: monthRange(today, -1) },
    { key: 'months3', label: '최근 3개월', range: recentMonths(today, 3) },
    { key: 'months6', label: '최근 6개월', range: recentMonths(today, 6) },
    { key: 'year1', label: '최근 1년', range: recentMonths(today, 12) },
  ]
}

/** 직접 선택의 시작일·종료일 검사 — 서버 규칙(08 30: 형식, from > to면 from 칸)과 같아 공용 기간 검사를 그대로 쓴다(#225) */
export const validateCustomRange = validateRange

/** 「2026-11-01」 → 「2026. 11. 1.」 (화면 표시용) */
export function formatStatsDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return `${y}. ${m}. ${d}.`
}

/** 「집계 기준」 펼침 글 (04 F-STAT-01, 08 8.2 30 — 정의 그대로) */
export const STATS_BASIS: readonly string[] = [
  '신규 등록 고객: 기간 안에 차곡에 등록한 고객입니다(처음 방문한 날이 아닙니다).',
  '재방문 고객: 기간 안에 방문했고, 기간 시작일 전에도 방문한 적이 있는 고객입니다(처음 온 고객이 기간 안에 두 번 와도 재방문이 아닙니다). 방문은 정비 기록 기준이며, 고객이 말한 외부 정비만 있는 방문은 세지 않습니다.',
  '조회할 때마다 지금 기록으로 다시 셉니다. 정비 기록을 고치거나 늦게 입력하면 지난 기간 숫자도 바뀔 수 있습니다.',
]
