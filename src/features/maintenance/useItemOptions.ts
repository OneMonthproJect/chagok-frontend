// 예약 목적 항목 선택지 (08 13) — S-02·S-04·S-07이 M-02(예약 등록·변경)에 넘긴다 (chagok-frontend#133 R1).
// 예전에는 pages/S02/useServiceItems.js에 있어 다른 화면(S-04·S-07)이 S-02 파일을 import했다(화면끼리 import, CONVENTIONS 7장).
// 항목 조회는 같은 feature의 useServiceItems(08 13) 하나를 쓰고, 여기서는 「쓰는 항목만, 정렬 순서대로 { itemId, name }」로 바꾸기만 한다.
// 불러오는 중·실패면 빈 목록(예약 목적은 선택 입력이라 기타·메모로 등록은 할 수 있다). 자동으로 다시 부르지 않는다(POL-125).

import type { ServiceItem } from './types'
import { useServiceItems } from './useServiceItems'

export interface ItemOption {
  itemId: number
  name: string
}

/** 쓰는 항목만(active), sortOrder 순, { itemId, name } */
export function itemOptions(items: readonly ServiceItem[] | null): ItemOption[] {
  return (items ?? [])
    .filter((item) => item.active)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((item) => ({ itemId: item.itemId, name: item.name }))
}

export function useItemOptions(): ItemOption[] {
  return itemOptions(useServiceItems().data)
}
