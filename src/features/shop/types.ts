// P2-E1 사업장정보·운영시간 — 08 8.14(API 67~73, chagok-docs#353). 필드 이름·타입은 08 표·JSON 예시와 글자까지 같게 둔다.

export type Weekday = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY'

/** 67 today — 서버가 오늘(서울) 요일·임시 휴무로 판정한 값(화면 계산 없음). 운영시간 미설정이면 ShopProfile.today = null */
export interface ShopToday {
  date: string
  closed: boolean
  /** 휴무 종류 — REGULAR(정기 휴무, 사유 null) · CLOSURE(임시 휴무, 사유 있거나 null) · 영업일이면 null. 임시 휴무가 정기 휴무보다 우선(BE#249 a8f7917) */
  closedType: 'REGULAR' | 'CLOSURE' | null
  closedReason: string | null
  openTime: string | null
  closeTime: string | null
  breakStart: string | null
  breakEnd: string | null
}

/** 68 응답의 사업자 상태조회 결과(08 0.4). UNCHECKED = 조회하지 못했지만 저장함(❓2 결정 issuecomment-7399583991) */
export interface BrnCheck {
  status: 'ACTIVE' | 'UNCHECKED'
  checkedAt: string | null
}

/** 필수 칸 이름(67 missingFields) */
export type ProfileField = 'ownerName' | 'ownerPhone' | 'brn' | 'shopAddress' | 'businessHours'

/** 67 응답(68 응답의 앞부분). 정비사에게는 ownerName·ownerPhone·brn·shopAddress·missingFields가 null */
export interface ShopProfile {
  shopId: number
  name: string
  phone: string
  ownerName: string | null
  ownerPhone: string | null
  brn: string | null
  shopAddress: string | null
  profileCompleted: boolean
  missingFields: ProfileField[] | null
  version: number
  today: ShopToday | null
}

/** 68 응답 — ShopProfile + brnCheck(늘 있음. BRN을 바꾸지 않았으면 null) */
export interface SavedShopProfile extends ShopProfile {
  brnCheck: BrnCheck | null
}

/** 68 요청 — 여섯 칸 모두 필수, 앞뒤 공백 제거·BRN 하이픈 제거는 서버 */
export interface ShopProfileRequest {
  name: string
  phone: string
  ownerName: string
  ownerPhone: string
  brn: string
  shopAddress: string
  version: number
}

/** 시각 "HH:mm"(30분 단위). closed면 모두 null, 휴게 없음이면 breakStart·breakEnd null */
export interface WeekdayHours {
  weekday: Weekday
  closed: boolean
  openTime: string | null
  closeTime: string | null
  breakStart: string | null
  breakEnd: string | null
}

export interface Closure {
  date: string
  reason: string | null
}

export type ConflictReason = 'OUTSIDE_HOURS' | 'CLOSED_DAY' | 'BREAK' | 'CLOSURE'

/** 08 8.14 conflicts[] — 운영시간·임시 휴무 저장 뒤 새 기준에 걸린 지금 이후 「예약」 상태 예약. 자동 취소·변경 없음(안내만) */
export interface HoursConflict {
  reservationId: number
  reservedAt: string
  vehicleId: number
  /** 차량을 찾지 못하면 null */
  plateNumber: string | null
  customerName: string | null
  /** 담당이 없으면 null */
  assigneeName: string | null
  reason: ConflictReason
}

/** 69 응답(70 응답의 앞부분) */
export interface BusinessHours {
  configured: boolean
  weekdays: WeekdayHours[]
  closures: Closure[]
  version: number
  effectiveFrom: string | null
}

/** 70 응답 — BusinessHours + 걸린 예약(앞 50건, 전체 수는 conflictCount) */
export interface SavedBusinessHours extends BusinessHours {
  conflicts: HoursConflict[]
  conflictCount: number
}

/** 70 요청 — 7개 요일 모두 */
export interface BusinessHoursRequest {
  weekdays: WeekdayHours[]
  version: number
}

/** 71 요청 */
export interface ClosureRequest {
  date: string
  reason?: string
}

/** 71 응답 */
export interface ClosureResponse {
  date: string
  reason: string | null
  conflicts: HoursConflict[]
  conflictCount: number
}

/** 73 주소 검색 (59와 같은 모양 — items의 세 값은 문자열, 없으면 빈 문자열) */
export interface AddressSearchResponse {
  status: 'OK' | 'UNAVAILABLE'
  items: Array<{ roadAddress: string; jibunAddress: string; zipCode: string }>
  page: number
  size: number
  totalElements: number
  totalPages: number
}
