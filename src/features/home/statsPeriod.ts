// 「고객 집계」 카드의 기간 (09 S-02 P1: 이번 달·지난달·직접 선택, F-STAT-01). 순수 함수.
// 날짜는 "YYYY-MM-DD" 문자열 그대로 다룬다(shared/lib/date 규칙 — new Date().toISOString()으로 바꾸지 않음).
// 이번 달·지난달은 그 달 1일~말일 전체다. 숫자의 계산(신규·재방문)은 서버 몫이고, 여기서는 기간만 만든다.

import { isValidDate } from '@/shared/lib/date'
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

/** 직접 선택의 시작일·종료일 검사. 서버 규칙(08 30: 형식, from > to면 from 칸)과 같은 칸에 오류를 둔다 */
export function validateCustomRange(from: string, to: string): { from?: string; to?: string } {
  const errors: { from?: string; to?: string } = {}
  // 빈 칸·없는 날짜는 다른 화면의 필수 칸과 같은 문구(09 S-10·registerFlow REQUIRED). date 칸은 형식이 틀린 값을 빈 값으로 넘긴다
  if (!isValidDate(from)) errors.from = '필수 입력입니다.'
  if (!isValidDate(to)) errors.to = '필수 입력입니다.'
  if (!errors.from && !errors.to && from > to) errors.from = '시작일은 종료일보다 늦을 수 없습니다.'
  return errors
}

/** 「2026-11-01」 → 「2026. 11. 1.」 (화면 표시용) */
export function formatStatsDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return `${y}. ${m}. ${d}.`
}
