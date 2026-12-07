// features/inventory의 API 타입 — 08 8.13 P2-E4 재고 1단계 75~82 표·JSON 예시와 글자까지 같게 (chagok-docs#352, chagok-frontend#223).
// 정비 사용 이동(MAINTENANCE_*)·lastUsedAt·차량·방문 값은 2단계(83·84)에서 채워진다 — 1단계 응답에서는 늘 null.
// 금액 필드(매입 단가·자산금액·금액 회전율)는 없다(#315 ② 제외, D-98).

/** 부품 분류 — 정해진 목록에서 고른다(사용자 확정 2026-12-04, 목록에서 분류로 골라 보기). 화면 글자는 inventoryRules CATEGORY_LABEL */
export type PartCategory = 'OIL' | 'FILTER' | 'BRAKE' | 'ELECTRIC' | 'IGNITION' | 'TIRE' | 'CONSUMABLE' | 'ETC'

/** 단위: 개수(정수만) · 리터(소수 둘째 자리까지). 단위가 다른 품목의 수량은 합산하지 않는다 */
export type PartUnit = 'EA' | 'L'

/** 서버가 판정한다(화면에서 계산하지 않음). OUT = 0, LOW = 0 < 현재고 ≤ 안전재고(안전재고 0이면 없음), OK = 그 밖 */
export type StockStatus = 'OUT' | 'LOW' | 'OK'

export type MovementType =
  | 'INITIAL'
  | 'PURCHASE_IN'
  | 'RETURN_IN'
  | 'DISPOSE'
  | 'SUPPLIER_RETURN'
  | 'STOCKTAKE'
  | 'MAINTENANCE_OUT'
  | 'MAINTENANCE_CORRECTION'

/** 81로 사장이 직접 남길 수 있는 유형 (INITIAL은 77, MAINTENANCE_*는 12·84가 남긴다) */
export type ManualMovementType = 'PURCHASE_IN' | 'RETURN_IN' | 'DISPOSE' | 'SUPPLIER_RETURN' | 'STOCKTAKE'

// ---- 75·76·77~80 응답 Part ----
export interface Part {
  partId: number
  partNo: string
  name: string
  category: PartCategory
  manufacturer: string | null
  spec: string | null
  unit: PartUnit
  currentQuantity: number
  safetyQuantity: number
  stockStatus: StockStatus
  location: string | null
  supplierName: string | null
  /** 마지막 입고 시각(ISO), 없으면 null */
  lastInAt: string | null
  /** 마지막 정비 사용 시각(ISO), 없으면 null */
  lastUsedAt: string | null
  active: boolean
  version: number
}

// ---- 75 GET /api/parts?q=&category=&stock=&active=&page=&size= ----
export interface PartListParams {
  q?: string
  category?: PartCategory
  stock?: StockStatus
  /** 기본 true(활성만) */
  active?: boolean
  page?: number
  size?: number
}
export interface PartListResponse {
  items: Part[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

// ---- 77 POST /api/parts (사장) ----
export interface PartCreateRequest {
  partNo: string
  name: string
  category: PartCategory
  manufacturer?: string | null
  spec?: string | null
  unit: PartUnit
  initialQuantity: number
  safetyQuantity: number
  location?: string | null
  supplierName?: string | null
}

// ---- 78 PATCH /api/parts/{partId} (사장) — 보낸 칸만, unit·initialQuantity는 없다 ----
// 선택 칸(제조사·규격·보관 위치·공급업체): 보내지 않거나 null = 그대로, "" = 비움 (#335 빈칸 확정 8)
export interface PartUpdateRequest {
  partNo?: string
  name?: string
  category?: PartCategory
  manufacturer?: string | null
  spec?: string | null
  safetyQuantity?: number
  location?: string | null
  supplierName?: string | null
  version: number
}

// ---- 79·80 POST /api/parts/{partId}/deactivate · activate (사장) ----
export interface PartVersionRequest {
  version: number
}

// ---- 81 POST /api/parts/{partId}/movements (사장) ----
export interface MovementCreateRequest {
  type: ManualMovementType
  /** 0보다 큰 값(STOCKTAKE만 0 이상 — 센 수량). 부호는 type이 정한다 */
  quantity: number
  memo?: string | null
  /** 품목의 version */
  version: number
}
export interface MovementCreated {
  part: Part
  movement: Movement
}

// ---- 82 GET /api/parts/{partId}/movements?from=&to=&page=&size= ----
export interface Movement {
  movementId: number
  type: MovementType
  delta: number
  beforeQuantity: number
  afterQuantity: number
  staffName: string
  vehicleId: number | null
  plateNumber: string | null
  visitKey: string | null
  memo: string | null
  createdAt: string
}
export interface MovementListParams {
  from?: string
  to?: string
  page?: number
  size?: number
}
export interface MovementListResponse {
  items: Movement[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

/** 409 INSUFFICIENT_STOCK의 error.details (계약 4장, 확정값 1) */
export interface InsufficientStockDetails {
  partId: number
  available: number
}

// ---- 2단계: 방문 사용 부품 — 12 `parts`·83·84 (chagok-docs#335 issuecomment-7396500191 2·3장, 계획 7398845126, chagok-backend#255) ----
// 08에는 2단계 PR 뒤 일괄로 들어간다(08 8.13 머리, 추적: chagok-docs#371). 필드 이름·순서는 계약 댓글과 BE VisitPartsResponse·UsageInput에 맞췄다.

/** 사용 부품 출처. STOCK(정비소 재고)만 현재고를 줄인다 — EXTERNAL(외부 구매)·CUSTOMER(고객 지참)은 사용 기록만 남긴다 */
export type UsageSource = 'STOCK' | 'EXTERNAL' | 'CUSTOMER'

/** 12 `parts[]`·84 `parts[]` 한 줄. 같은 방문에 같은 partId는 한 번만. quantity는 JSON 숫자, 0보다 크고 EA는 정수 */
export interface UsageInput {
  partId: number
  quantity: number
  source: UsageSource
}

/** 83·84 응답 `parts[]` 한 줄 = UsageInput + partNo·name·unit. partId 오름차순 */
export interface Usage {
  partId: number
  partNo: string
  name: string
  unit: PartUnit
  quantity: number
  source: UsageSource
}

// ---- 84 PUT /api/vehicles/{vehicleId}/visits/{visitKey}/parts — 그 방문의 사용 부품 전체(0~20개, 빈 목록 = 모두 지움) ----
export interface VisitPartsRequest {
  parts: UsageInput[]
}

// ---- 83 GET · 84 PUT 응답 ----
export interface VisitPartsResponse {
  visitKey: string
  parts: Usage[]
}
