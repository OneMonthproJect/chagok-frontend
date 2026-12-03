// 목록 쪽 나누기 공통 계산 (P1-보완, chagok-docs#317 — 10개가 넘는 목록은 한 쪽 10개 + 쪽 번호, S-04 재점검 대상은 제외).
// - page는 0부터(08 0.1), 화면 숫자는 1부터.
// - 서버 쪽 나누기 API(05·11·48)는 size=PAGE_SIZE로 부르고 응답의 page·totalPages·totalElements를 그대로 쓴다(08 계약 안: 기본 20·최대 50).
// - 서버가 전부 주는 목록(25 직원·31 정비소)은 slicePage로 화면에서 나눈다. 08 계약은 바꾸지 않는다.
//   검색·필터·정렬이 생기면 그것을 먼저 전체에 적용한 결과를 slicePage에 넘긴다(받은 쪽만 거르지 않음).

/** 한 쪽에 보이는 줄 수 */
export const PAGE_SIZE = 10

export interface PageSlice<T> {
  items: T[]
  /** 범위 안으로 맞춘 쪽(0부터). 마지막 쪽의 마지막 줄이 사라지면 앞 쪽으로 */
  page: number
  totalPages: number
  total: number
}

/** 전체 목록 → 한 쪽. 쪽이 범위를 벗어나면 마지막 쪽(비었으면 0쪽)으로 맞춘다 */
export function slicePage<T>(all: readonly T[], page: number, size: number = PAGE_SIZE): PageSlice<T> {
  const total = all.length
  const totalPages = Math.ceil(total / size)
  const safe = Math.min(Math.max(0, Number.isInteger(page) ? page : 0), Math.max(totalPages - 1, 0))
  return { items: all.slice(safe * size, safe * size + size), page: safe, totalPages, total }
}

/**
 * 「47건 중 1–10」. 결과가 없으면 null.
 * noun을 주면 앞에 붙인다(「이력 12건 중 1–10」). count는 이 쪽에 실제로 받은 줄 수.
 */
export function pageRangeText(
  { page, size, total, count }: { page: number; size: number; total: number; count: number },
  unit = '건',
  noun = '',
): string | null {
  if (total <= 0 || count <= 0) return null
  const from = page * size + 1
  const to = from + count - 1
  return `${noun ? `${noun} ` : ''}${total}${unit} 중 ${from}–${to}`
}

/** 그릴 쪽 번호. 7쪽 이하면 전부, 넘으면 처음·끝·지금 앞뒤 1쪽과 생략('gap'). 생략이 한 쪽만 가리면 그 번호를 그린다 */
export function pageWindow(page: number, totalPages: number): Array<number | 'gap'> {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i)
  const keep = new Set([0, totalPages - 1, page - 1, page, page + 1].filter((p) => p >= 0 && p < totalPages))
  // 처음·끝 근처에서는 한쪽으로 몰아 늘 같은 개수(5쪽 + 생략)를 보인다
  if (page <= 2) [1, 2, 3].forEach((p) => keep.add(p))
  if (page >= totalPages - 3) [totalPages - 4, totalPages - 3, totalPages - 2].forEach((p) => keep.add(p))
  const sorted = [...keep].sort((a, b) => a - b)
  const out: Array<number | 'gap'> = []
  sorted.forEach((p, i) => {
    const gap = i > 0 ? p - sorted[i - 1] - 1 : 0
    // 가려지는 쪽이 하나뿐이면 「…」 대신 그 번호(칸 수는 같다)
    if (gap === 1) out.push(p - 1)
    else if (gap > 1) out.push('gap')
    out.push(p)
  })
  return out
}
