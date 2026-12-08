// 08 31~35 서비스 관리자 정비소 관리 (P1, F-ADM-01·02, S-10) — 필드 이름·타입은 08 표·JSON 예시와 글자까지 같게 둔다.
// 31·33·34의 상세·JSON은 chagok-docs#288(08 8.1, PM 확인 대기)을 따른다. 32·35는 08 8.1 그대로.
// 비밀번호 원문은 응답·로그에 두지 않는다(08 8.1). 임시 비밀번호는 요청에만 있고 화면은 저장 후 다시 보여 주지 않는다(D-60 A03).

/** 08 0.4 정비소 상태 (07 3.2 CHECK와 같음) */
export type ShopStatus = 'ACTIVE' | 'SUSPENDED'

/** 08 31 응답 data[] — 쪽 나누기 없는 배열, shopId 오름차순. 연락처·사업자등록번호·주소·정비소 안의 숫자는 없다 */
export interface ShopSummary {
  shopId: number
  name: string
  status: ShopStatus
  /** 08 0.1 일시 "2026-11-24T10:00:00" (Asia/Seoul, 시간대 표기 없음) */
  createdAt: string
}

/** 08 32 요청 owner */
export interface ShopOwnerInput {
  loginId: string
  name: string
  temporaryPassword: string
}

/** 08 32 요청 — brn·shopAddress 필수(D-73). 하이픈 제거 등 정규화는 서버가 한다 */
export interface ShopCreateRequest {
  name: string
  phone: string
  brn: string
  shopAddress: string
  owner: ShopOwnerInput
}

/** 08 32 응답 data */
export interface ShopCreateResponse {
  shopId: number
  ownerStaffId: number
}

/** 08 33·34 응답 data (요청 본문 없음). 33은 SUSPENDED, 34는 ACTIVE */
export interface ShopStatusResponse {
  shopId: number
  status: ShopStatus
}

/**
 * 53 정비소 정보 조회 응답 data · 54 정보 수정 응답 data (chagok-docs#301, D-70 예외 chagok-docs#296).
 * brn은 저장 형식(하이픈 없는 숫자 10자리). V2 이전 정비소는 brn·shopAddress가 "". 상태·생성일은 없다(31에 있음).
 * version은 사업장정보 version(D-104, 67·68과 같은 값) — 54가 그대로 돌려보낸다
 */
export interface ShopInfo {
  shopId: number
  name: string
  phone: string
  brn: string
  shopAddress: string
  version: number
}

/**
 * 54 요청 — 다섯 칸 모두 필수, 네 칸의 검증·문구는 32와 같다. 하이픈 제거 등 정규화는 서버가 한다.
 * version은 53이 준 값(D-104): 다르면 409 CONCURRENT_MODIFICATION, 다른 정비소 사업자등록번호면 409 CONFLICT + fieldErrors brn
 */
export interface ShopInfoUpdateRequest {
  name: string
  phone: string
  brn: string
  shopAddress: string
  version: number
}

/** 08 35 요청. 응답 data는 null */
export interface OwnerPasswordResetRequest {
  temporaryPassword: string
}

// 59·60 외부 공공데이터 조회 (P1-보완 02-2, chagok-docs#317 issuecomment-7362567263). 서버만 외부를 부르고 화면은 차곡 서버만 부른다.

/** 59 status — OK(0건 포함)·UNAVAILABLE(키 없음·장애·시간 초과, 목록 비움) */
export type AddressSearchStatus = 'OK' | 'UNAVAILABLE'

/** 59 items[] */
export interface AddressSearchItem {
  roadAddress: string
  jibunAddress: string
  zipCode: string
}

/** 59 응답 data — 한 쪽 10건 고정, page는 0부터 */
export interface AddressSearchResponse {
  status: AddressSearchStatus
  items: AddressSearchItem[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

/** 60 status 6종 */
export type BusinessStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED' | 'NOT_REGISTERED' | 'UNAVAILABLE' | 'DEMO_EXCEPTION'

/** 60 요청 — 하이픈 허용, 정규화는 서버 */
export interface BusinessStatusRequest {
  brn: string
}

/** 60 응답 data — 저장하지 않는 참고 값. closedDate는 CLOSED이고 폐업일이 있을 때만 */
export interface BusinessStatusResponse {
  brn: string
  status: BusinessStatus
  closedDate: string | null
  /** 서버가 확인한 서울 시각 "2026-12-03T10:15:00" */
  checkedAt: string
}
