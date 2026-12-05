// features/staff의 API 타입 — 08 8장 P1 표 25·26·50·51과 8.1 26·50·51 JSON 예시 그대로 (chagok-frontend#115, 50은 #134 34-5-c, F-STF-01).
// 25는 08에 JSON 예시가 아직 없어(P1 착수 PR에서 채움, 08 8장 머리말) 표의 모양 `[{ staffId, loginId, name, role }]`를 따른다.

export type StaffRole = 'OWNER' | 'MECHANIC'

// ---- 25 GET /api/staff — 정비소 계정 목록 (사장) ----
/** 활성 계정만(사장 포함), staffId 오름차순. `active` 필드는 없다 (08 8장 25) */
export interface StaffAccount {
  staffId: number
  loginId: string
  name: string
  role: StaffRole
}
export type StaffListResponse = StaffAccount[]

// ---- 26 POST /api/staff — 정비사 계정 발급 (사장, 08 8.1 26) ----
export interface StaffCreateRequest {
  loginId: string
  name: string
  temporaryPassword: string
}
export interface StaffCreated {
  staffId: number
}

// ---- 51 POST /api/staff/{staffId}/password-reset — 정비사 임시 비밀번호 재발급 (사장, 08 8.1 51) ----
export interface StaffPasswordResetRequest {
  temporaryPassword: string
}
// 응답 data는 null

// ---- 50 POST /api/staff/{staffId}/deactivate — 정비사 비활성화 (사장, 08 8.1 50, #134 34-5-c) ----
// 요청 본문 없음. 재활성화 API는 없다(F-STF-01)
export interface StaffDeactivated {
  staffId: number
  /** 항상 false */
  active: false
}
/** 409 HAS_ACTIVE_RESERVATION의 error.details — 그 정비사 담당 유효 예약 가운데 가장 이른 것 (08 0.2·8.1 50) */
export interface ActiveReservationDetails {
  reservationId: number
}
