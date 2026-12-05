// S-05 고객·차량 목록의 판단 규칙 (09 S-05·5장, 08 05, 디자인 v3.0 Customer-List-*). 화면 없이 테스트할 수 있게 순수 함수로 둔다.

import type { CustomerSearchItem } from './types'

/** VehiclePicker 선택지 하나 (08 05 고객 줄을 차량 단위로 펼친 것) */
export interface VehicleOption {
  vehicleId: number
  plateNumber: string
  customerId: number
  customerName: string
  phone: string
}

/** 05 결과를 차량 단위로 펼친다. 차량이 없는 고객은 고를 차량이 없으므로 빠진다 */
export function vehicleOptions(items: CustomerSearchItem[]): VehicleOption[] {
  return items.flatMap((customer) =>
    customer.vehicles.map((vehicle) => ({
      vehicleId: vehicle.vehicleId,
      plateNumber: vehicle.plateNumber,
      customerId: customer.customerId,
      customerName: customer.name,
      phone: customer.phone,
    })),
  )
}

/** 빈 상태 문구 (09 5장) */
export const NO_CUSTOMERS_MESSAGE = '등록된 고객이 없습니다.'
export const NO_RESULTS_MESSAGE = '검색 결과가 없습니다.'

/** 조회 실패 (09 5장) */
export const LOAD_FAILED_MESSAGE = '불러오지 못했습니다.'
export const RELOAD_LABEL = '다시 불러오기'

/** VehiclePicker 빈 검색 제목 (M-02, chagok-frontend#252) — 재점검 추천이 있으면 앞, 없거나 실패면 뒤 */
export const FEATURED_TITLE = '재점검 추천 차량'
export const RECENT_TITLE = '최근 등록 차량'

/** 검색어 입력이 멈춘 뒤 검색까지 (디자인 PAGE_API_MAPPING 05: 0.3초) */
export const SEARCH_DELAY_MS = 300

/** 결과가 없을 때 문구: 검색어가 있으면 "검색 결과가 없습니다.", 없으면 "등록된 고객이 없습니다." */
export function emptyMessage(query: string): string {
  return query.trim() ? NO_RESULTS_MESSAGE : NO_CUSTOMERS_MESSAGE
}

/** 빈 상태 설명과 이어지는 버튼 (디자인 v3.0 Customer-List-Empty·NoCustomers). 검색어가 있으면 그 검색어를 M-01에 채운다 */
export function emptyState(query: string): { title: string; description: string; actionLabel: string } {
  const q = query.trim()
  if (q) {
    return {
      title: NO_RESULTS_MESSAGE,
      description: `‘${q}’와 일치하는 고객·차량이 없습니다. 처음 오신 고객이면 새로 등록해 주세요.`,
      actionLabel: `‘${q}’로 신규 등록`,
    }
  }
  return {
    title: NO_CUSTOMERS_MESSAGE,
    description: '첫 고객과 차량을 등록하면 여기에서 찾을 수 있어요.',
    actionLabel: '신규 고객·차량 등록',
  }
}

/**
 * 화면 머리 아래 건수 (디자인 v3.0 S-05). (P2-E5) 검색 중이면 「전체 N명 중 ‘q’ 검색 결과 M명」으로
 * 전체와 검색 결과를 함께 보인다(데이터 없음과 검색 결과 없음 구분, chagok-frontend#224). 05는 totalAll을 항상 주고, 없으면 응답 전이라 검색 건수만.
 */
export function countText(query: string, totalElements: number, totalAll?: number): string {
  const q = query.trim()
  if (q && totalAll !== undefined) return `전체 ${totalAll}명 중 ‘${q}’ 검색 결과 ${totalElements}명`
  return q ? `‘${q}’ 검색 결과 고객 ${totalElements}명` : `등록 고객 ${totalElements}명`
}

/**
 * (P2-E5) S-05 정렬 선택지 — 08 05 sort 값 그대로(chagok-docs#335 규약 3장). 첫 값이 기본(서버 기본과 같은 최근 등록순, URL에서 뺀다).
 * 값이 없는 고객(방문 없음·점검 예정 없음)은 서버가 맨 뒤로 보낸다.
 */
export const CUSTOMER_SORT_OPTIONS = [
  { value: 'createdAt,desc', label: '최근 등록순' },
  { value: 'createdAt,asc', label: '오래된 등록순' },
  { value: 'lastVisitDate,desc', label: '최근 방문순' },
  { value: 'lastVisitDate,asc', label: '방문 오래된 순' },
  { value: 'name,asc', label: '이름순' },
  { value: 'visitCount,desc', label: '방문 많은 순' },
  { value: 'vehicleCount,desc', label: '차량 많은 순' },
  { value: 'nextDueDate,asc', label: '점검 예정일 빠른 순' },
] as const

/**
 * (P2-E5) S-05 「차량」 보기 정렬 선택지 — 차량 목록 sort 값 그대로(chagok-docs#335 규약 3장). 첫 값이 기본(최근 등록순).
 * 값이 없는 차량(방문 없음·연식·주행거리·다음 정비일 없음)은 서버가 맨 뒤로 보낸다.
 */
export const VEHICLE_SORT_OPTIONS = [
  { value: 'createdAt,desc', label: '최근 등록순' },
  { value: 'createdAt,asc', label: '오래된 등록순' },
  { value: 'lastVisitDate,desc', label: '최근 방문순' },
  { value: 'visitCount,desc', label: '정비 많은 순' },
  { value: 'nextDueDate,asc', label: '다음 정비일 빠른 순' },
  { value: 'modelYear,desc', label: '연식 최신순' },
  { value: 'latestMileage,desc', label: '주행거리 많은 순' },
  { value: 'plateNumber,asc', label: '차량번호순' },
] as const

/** (P2-E5) 「차량」 보기 머리 건수 */
export function vehicleCountText(query: string, totalElements: number, totalAll?: number): string {
  const q = query.trim()
  if (q && totalAll !== undefined) return `전체 ${totalAll}대 중 ‘${q}’ 검색 결과 ${totalElements}대`
  return q ? `‘${q}’ 검색 결과 차량 ${totalElements}대` : `등록 차량 ${totalElements}대`
}

/** (P2-E5) 「차량」 보기 빈 상태: 검색어가 있으면 검색 결과 없음, 없으면 등록된 차량 없음 */
export function vehicleEmptyTitle(query: string): string {
  return query.trim() ? NO_RESULTS_MESSAGE : '등록된 차량이 없습니다.'
}
