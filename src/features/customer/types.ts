// 08 05~09 고객·차량 — 필드 이름·타입·nullable은 08 표·JSON 예시와 글자까지 같게 둔다.
// P0-핵심 + P0-나머지 22·23 고객·차량 수정과 07·09 version(#32). 목록 phone 마스킹은 서버 값 그대로 보인다(08 0.5).
// P1 고객 지표(lastVisitDate·visitCount·hasUpcomingCheck, F-CUS-09)는 #119. status·active·includeInactive와 43~47(D-56, F-CUS-10)은 #134.
// mocks/의 지표 값은 07 7.2 시드를 08 정의로 센 값(예시 오늘 2026-11-24, 08 0.1)이다.

/** (P1, D-56) 고객 상태 — 05는 ACTIVE·INACTIVE만, 07은 ANONYMIZED까지 (08 05·07) */
export type CustomerStatus = 'ACTIVE' | 'INACTIVE' | 'ANONYMIZED'

/** 08 05 쿼리. q는 고객명·연락처·차량번호 일부(공백·하이픈은 서버가 무시), 비우면 전체(최근 등록순). q는 50자 이하(08 0.1, D-84) */
export interface CustomerSearchParams {
  q?: string
  page?: number
  size?: number
  /** (P1, D-56) true면 비활성 고객도 포함. 기본 false(ACTIVE만). 익명화 고객은 어느 경우에도 안 나온다 */
  includeInactive?: boolean
  /** (P2-E5, chagok-docs#335) `필드,방향`. 없으면 서버 기본(최근 등록순) */
  sort?: string
}

/** 08 05 items[].vehicles[] */
export interface CustomerVehicleRef {
  vehicleId: number
  plateNumber: string
}

/** 08 05 items[] — phone은 서버가 준 값 그대로 보인다(P0-나머지부터 서버가 마스킹, 08 0.5) */
export interface CustomerSearchItem {
  customerId: number
  name: string
  phone: string
  consent: boolean
  vehicles: CustomerVehicleRef[]
  /** (P1, F-CUS-09) 그 고객 차량들의 가장 늦은 방문일. 방문이 없으면 null (08 05 표) */
  lastVisitDate: string | null
  /** (P1) 방문 수(서로 다른 visit_key, 외부 기록만 있는 방문 제외). 없으면 0 */
  visitCount: number
  /** (P1) 어느 차량이든 07 dueCount + soonCount > 0이면 true — 서버 값 그대로, 화면이 다시 계산하지 않는다 */
  hasUpcomingCheck: boolean
  /** (P1, D-56) 고객 상태 ACTIVE·INACTIVE (05에는 ANONYMIZED가 나오지 않음) */
  status: Exclude<CustomerStatus, 'ANONYMIZED'>
}

/** 08 05 응답 data (목록 쪽 나누기, 08 0.2) */
export interface CustomerSearchResponse {
  items: CustomerSearchItem[]
  /** 실제 쪽. (P2-E5) 요청 쪽이 마지막 쪽보다 크면 서버가 마지막 쪽을 준다 */
  page: number
  size: number
  totalElements: number
  totalPages: number
  /** (P2-E5) 검색어 `q` 없이 센 전체 고객 수(`includeInactive`는 요청 그대로, 익명화 제외). `q`가 없으면 `totalElements`와 같다 */
  totalAll: number
}

/**
 * (P2-E5) 차량 목록 `GET /api/vehicles` 요청 — S-05 「차량」 보기 (API 74, chagok-docs#335 규약 3장).
 * q는 차량번호·차종·고객 이름. includeInactive면 비활성 차량·비활성 고객의 차량도. sort 없으면 서버 기본(최근 등록순)
 */
export type VehicleListParams = CustomerSearchParams

/** (P2-E5) 차량 목록 items[] — phone은 서버가 가린 값(목록, D-40) */
export interface VehicleListItem {
  vehicleId: number
  plateNumber: string
  /** 08 74 — 서버 검증으로 필수(D-58)라 값이 있다(09와 같은 값). DB는 NULL 허용(07 3.5)이라 화면은 dash()로 빈 값을 '-'로 보인다 */
  model: string
  modelYear: number | null
  latestMileage: number | null
  /** 차량 자신의 활성 여부(08 07·09 active와 같은 뜻) */
  active: boolean
  customerId: number
  customerName: string
  /** 고객 상태. INACTIVE면 화면은 차량도 비활성으로 보인다(04 F-CUS-10, 08 07 vehicles[].active) */
  customerStatus: Exclude<CustomerStatus, 'ANONYMIZED'>
  phone: string
  /** 방문이 없으면 null (05 lastVisitDate와 같은 판정) */
  lastVisitDate: string | null
  /** 그 차량의 방문 수 (05 visitCount와 같은 판정을 차량 하나로) */
  visitCount: number
  /** 사용 항목 중 가장 이른 다음 정비일(서버 계산, API 10과 같음). 없으면 null */
  nextDueDate: string | null
}

/** (P2-E5) 차량 목록 응답 — 쪽 나누기 다섯 필드 + totalAll (05와 같은 뜻) */
export interface VehicleListResponse {
  items: VehicleListItem[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  totalAll: number
}

/** 08 06 요청 vehicle, 08 08 요청 본문. modelYear·mileage는 선택(비우면 null) */
export interface VehicleInput {
  plateNumber: string
  model: string
  modelYear: number | null
  mileage: number | null
}

/** 08 06 요청 */
export interface CustomerCreateRequest {
  name: string
  phone: string
  consent: boolean
  vehicle: VehicleInput
}

/** 08 06 응답 data */
export interface CustomerCreateResponse {
  customerId: number
  vehicleId: number
}

/** 08 07 vehicles[] — dueCount·soonCount는 서버가 계산한 값 그대로(화면이 상태를 계산하지 않음) */
export interface CustomerDetailVehicle {
  vehicleId: number
  plateNumber: string
  model: string
  modelYear: number | null
  latestMileage: number | null
  dueCount: number
  soonCount: number
  /** (P1, D-56) 그 차량 자신의 값. 고객이 INACTIVE여도 바뀌지 않는다 — 화면은 고객이 INACTIVE면 차량도 비활성으로 보인다(08 07) */
  active: boolean
}

/** 08 07 응답 data — phone 전체(D-40). version은 고객 수정(22) 요청에 그대로 보낸다(vehicles[]에는 없음) */
export interface CustomerDetail {
  customerId: number
  name: string
  phone: string
  consent: boolean
  version: number
  /** (P1, F-CUS-09) 지표 — 정의는 05 항목과 같다(08 07 표). 서버 값 그대로 */
  lastVisitDate: string | null
  visitCount: number
  hasUpcomingCheck: boolean
  /** (P2-B2a) 최근 12개월 노쇼 횟수(그 고객 모든 차량 합). 서버는 항상 값을 주지만 이전 서버 응답에는 없을 수 있어 화면은 없으면 0으로 본다 */
  noShowCount: number
  /** (P1, D-56) 고객 상태 */
  status: CustomerStatus
  vehicles: CustomerDetailVehicle[]
}

/** 08 08 요청 (06의 vehicle과 같음) */
export type VehicleAddRequest = VehicleInput

/** 08 08 응답 data */
export interface VehicleAddResponse {
  customerId: number
  vehicleId: number
}

/** 08 09 customer — phone 전체(D-40) */
export interface VehicleCustomer {
  customerId: number
  name: string
  phone: string
  consent: boolean
}

/** 08 09 응답 data. version은 차량 수정(23) 요청에 그대로 보낸다(고객의 version과 별개) */
export interface VehicleDetail {
  vehicleId: number
  plateNumber: string
  model: string
  modelYear: number | null
  latestMileage: number | null
  version: number
  /** (P1, D-56) 그 차량 자신의 값. 고객 상태는 09 응답에 없다(고객이 비활성이면 46·47이 409) */
  active: boolean
  customer: VehicleCustomer
}

/** 08 22 요청 — version 필수, 나머지는 보낸 것만 바꾼다(보내지 않으면 그대로) */
export interface CustomerUpdateRequest {
  version: number
  name?: string
  phone?: string
  consent?: boolean
}

/** 08 22 응답 data — 바뀐 뒤의 값과 바뀐 version */
export interface CustomerUpdateResponse {
  customerId: number
  name: string
  phone: string
  consent: boolean
  version: number
}

/** 08 23 요청 — version 필수, 나머지는 보낸 것만 바꾼다. 고객은 바꾸지 않는다 */
export interface VehicleUpdateRequest {
  version: number
  plateNumber?: string
  model?: string
  modelYear?: number
  latestMileage?: number
}

/** 08 23 응답 data — 바뀐 뒤의 값과 바뀐 version */
export interface VehicleUpdateResponse {
  vehicleId: number
  plateNumber: string
  model: string
  modelYear: number | null
  latestMileage: number | null
  version: number
}

/** 08 8.4 48 items[].vehicles[] — 05 목록의 vehicles[]와 같은 모양, 마스킹 없음 (P1, F-CUS-11) */
export interface RetentionDueVehicle {
  vehicleId: number
  plateNumber: string
}

/** 08 8.4 48 items[] — baseDate는 lastVisitDate, 그것이 null이면 등록일(항상 값 있음). 정렬은 서버(baseDate 오름차순) */
export interface RetentionDueItem {
  customerId: number
  name: string
  lastVisitDate: string | null
  baseDate: string
  vehicles: RetentionDueVehicle[]
}

/** (P2-E5) 48 선정 기준 — 화면 설명은 이 값으로(날짜를 화면에서 다시 계산하지 않는다) */
export interface RetentionCriteria {
  retentionYears: number
  /** LAST_VISIT_OR_REGISTERED = 마지막 방문일, 방문이 없으면 등록일 */
  basis: string
}

/** (P2-E5) 48 요청 — q: 이름·연락처 일부, sort: `필드,방향` */
export interface RetentionDueQuery {
  q?: string
  sort?: string
}

/** 08 8.4 48 응답 data (0.2 목록 응답) */
export interface RetentionDuePage {
  items: RetentionDueItem[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  /** (P2-E5) 검색어 `q` 없이 센 보관 기간 경과 고객 전체 수. `q`가 없으면 `totalElements`와 같다 */
  totalAll: number
  /** (P2-E5) 선정 기준 */
  criteria: RetentionCriteria
}

/**
 * 08 49 익명화 응답 data (F-CUS-11, P1). 요청 본문은 없다.
 * anonymizedAt은 08 0.1 일시 문자열("2026-11-24T10:00:00") 그대로.
 */
export interface CustomerAnonymizeResponse {
  customerId: number
  anonymizedAt: string
}

/** 08 8.5 43·44 응답 data (요청 본문 없음). 43은 INACTIVE, 44는 ACTIVE */
export interface CustomerStatusResponse {
  customerId: number
  status: Exclude<CustomerStatus, 'ANONYMIZED'>
}

/** 08 8.5 46·47 응답 data (요청 본문 없음). 46은 false, 47은 true. 45 삭제는 data null */
export interface VehicleActiveResponse {
  vehicleId: number
  active: boolean
}

/** 08 61 우리 정비소 등록 차종 한 묶음 (P1-보완 02-2 A, chagok-docs#317 issuecomment-7364602686). 이 세 키만 온다 */
export interface VehicleModelItem {
  /** 묶음의 표시 글자(가장 최근 등록 차량의 값, 1~50자) */
  model: string
  /** 그 묶음으로 등록된 차량 수 */
  vehicleCount: number
  /** 묶음의 가장 최근 등록 일시 (08 0.1 일시) */
  lastRegisteredAt: string
}

/** 08 61 응답 data: items는 lastRegisteredAt 내림차순 최대 300개, totalModels는 전체 묶음 수 */
export interface VehicleModelListResponse {
  items: VehicleModelItem[]
  totalModels: number
}

/** (P2-B5) 동의 이력의 계기 — 06 등록 · 22 수정 · 49 익명화 (chagok-docs#323 계약, API 66) */
export type ConsentSource = 'REGISTER' | 'UPDATE' | 'ANONYMIZE'

/** (P2-B5) API 66 data[] — 최신순, 바뀐 뒤의 동의 값. 직원 이름은 비활성 직원도 나온다. 이력이 없으면 data는 빈 배열 */
export interface ConsentHistoryEntry {
  consent: boolean
  /** 변경 시각 (08 0.1 일시) */
  changedAt: string
  source: ConsentSource
  changedByStaffId: number
  changedByName: string
}
