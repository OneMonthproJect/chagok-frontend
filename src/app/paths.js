// 경로·쿼리 상수 (09 화면 ID와 1:1, STARTER 07 1.1, 디자인 FRONTEND_STRUCTURE 2장·11-1).
// 화면 이슈는 여기 있는 상수만 쓴다. 이 파일은 앱 골격(#17)이 P0-핵심 URL을 한 번에 정의했다.
export const PATHS = {
  LOGIN: '/login', // S-01
  HOME: '/', // S-02
  TARGETS: '/targets', // S-04
  CUSTOMERS: '/customers', // S-05
  CUSTOMER_DETAIL: '/customers/:customerId', // S-06
  VEHICLE_DETAIL: '/vehicles/:vehicleId', // S-07
  VISIT_NEW: '/visits/new', // S-08 (?vehicleId ?reservationId)
  SETTINGS: '/settings', // S-09 (P1, 사장. 09에 주소가 없어 #115에서 정함 ❓)
  ADMIN: '/admin', // S-10 (P1, 서비스 관리자. 09에 주소가 없어 FRONTEND_STRUCTURE Q12 제안대로, #128) — 정비소 목록
  ADMIN_SHOP_NEW: '/admin/shops/new', // S-10 정비소 개설 화면 (목록과 나눔, chagok-frontend#187 2026-12-04 사용자 결정)
  // S-11 방문 상세 (P1-보완 03-3, chagok-docs#317·#314). 방문 식별자가 P2-B1에서 바뀌면 이 줄과 visitPath만 고친다
  VISIT_DETAIL: '/vehicles/:vehicleId/visits/:visitKey',
  // 운영 분석 (P1-보완 04, 사장 전용, chagok-docs#317). 09 화면 ID는 문서 일괄 때 부여(❓, 가안 S-12)
  INSIGHTS: '/insights',
  // 오늘 운영 브리핑 (P1-보완 04, 사장 전용 — 사용자 결정 2026-12-03: 예약 현황에서 빼고 정비소 관리 메뉴로). 09 화면 ID 가안 S-13(❓)
  BRIEFING: '/briefing',
  // S-14 재고관리 (P2-E4 1단계, 사장 전용 — 계약 chagok-docs#335 issuecomment-7396500191 확정값 2). 09 반영은 #335 문서 일괄(❓)
  INVENTORY: '/inventory',
}

/** 쿼리 키 (FRONTEND_STRUCTURE 2장). 기본값이면 URL에서 뺀다 */
export const QUERY = {
  TAB: 'tab', // S-09 설정 탭 (#115, 첫 탭이면 URL에서 뺀다)
  RESERVATION: 'reservation',
  LIST: 'list', // S-02 우측 패널의 목록 보기 (값 'today' = 오늘 예약, #110)
  DATE: 'date',
  VIEW: 'view',
  MINE: 'mine',
  FILTER: 'filter',
  SORT: 'sort',
  Q: 'q',
  PAGE: 'page',
  SIZE: 'size', // (P2-E5) 목록 표시 개수 10·20·50 (기본 10은 URL에서 뺀다)
  VEHICLE: 'vehicle',
  VEHICLE_ID: 'vehicleId',
  RESERVATION_ID: 'reservationId',
  INCLUDE_INACTIVE: 'includeInactive', // S-05 「비활성 포함」(P1, 08 05와 같은 이름, 값 'true')
  CATEGORY: 'category', // S-14 부품 분류 필터(75와 같은 이름, 값 OIL·FILTER 등 — 정해진 목록)
  STOCK: 'stock', // S-14 재고 상태 필터(75와 같은 이름, 값 OUT·LOW·OK)
  INACTIVE: 'inactive', // S-14 「사용 안 함 부품 보기」(값 'true' → 75 active=false)
  PART: 'part', // S-14 열어 둔 부품 상세(partId)
  ITEM: 'item', // S-04 정비 항목 필터(14 targetItems[].itemId, chagok-frontend#257)
  DAYS: 'days', // S-12 기간 버튼 7·90·365(기본 30은 URL에서 뺀다, chagok-frontend#221)
}

/** 화면 사이에 넘기는 location.state 키 (URL에 남기지 않는 일회성 요청) */
export const NAV_STATE = {
  OPEN_CREATE: 'openCreate', // 사이드바·위쪽 줄 [+ 예약 등록] → S-02가 M-02를 연다(#144 후속)
}

export const customerPath = (customerId) => `/customers/${customerId}`
export const vehiclePath = (vehicleId) => `/vehicles/${vehicleId}`
export const visitPath = (vehicleId, visitKey) => `/vehicles/${vehicleId}/visits/${encodeURIComponent(visitKey)}`
