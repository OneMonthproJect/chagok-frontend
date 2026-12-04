// 목록 정렬·표시 개수 (P2-E5 공통 목록 규약, chagok-docs#335 · chagok-frontend#224). URL 쿼리 값과 08 요청 값을 오간다.
// 정렬은 `필드,방향` 한 개(08 sort), 표시 개수는 10·20·50(기본 10 = shared/lib/paging PAGE_SIZE). 기본값은 URL에서 뺀다.

import { PAGE_SIZE } from './paging'

export const PAGE_SIZE_OPTIONS = [10, 20, 50] as const

export interface SortOption {
  /** 08 sort 값 그대로 (`필드,방향`) */
  value: string
  label: string
}

/** URL 값 → 정렬 값. 선택지에 없으면 기본값(첫 선택지) */
export function sortFromUrl(value: string | null, options: readonly SortOption[]): string {
  return options.some((o) => o.value === value) ? (value as string) : options[0].value
}

/** URL 값 → 표시 개수. 선택지에 없으면 기본 10 */
export function sizeFromUrl(value: string | null): number {
  const n = Number(value)
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(n) ? n : PAGE_SIZE
}
