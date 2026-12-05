// 08 01 POST /api/auth/login · 02 POST /api/admin/auth/login · 03 GET /api/me · (P1) 24·52 — 필드 이름·타입은 08 표·JSON 예시와 글자까지 같게 둔다.
// 계정 상태 필드(P1 passwordChangeRequired·termsAgreementRequired·termsVersion, P2-E1 shopProfileRequired)는 08 03 표대로 필수다.
// 01 응답의 staff도 같은 모양.

/** 08 03 role (사장·정비사). 서비스 관리자(02, "ADMIN")는 이 응답에 오지 않는다 */
export type StaffRole = 'OWNER' | 'MECHANIC'

/** 08 01 요청 */
export interface LoginRequest {
  loginId: string
  password: string
}

/** 08 03 응답 data, 01 응답의 staff */
export interface Me {
  staffId: number
  name: string
  role: StaffRole
  shopId: number
  shopName: string
  /** (P1) true면 비밀번호 변경(24) 단계 */
  passwordChangeRequired: boolean
  /** (P1) 사장이고 현재 약관 버전 동의 기록이 없으면 true. 정비사는 항상 false */
  termsAgreementRequired: boolean
  /** (P1) termsAgreementRequired가 true일 때 동의할 버전(표시·52 요청 값). 아니면 null */
  termsVersion: string | null
  /** (P2-E1) 사장이고 사업장 필수정보가 미완료면 true(08 0.6 5번). 정비사는 항상 false */
  shopProfileRequired: boolean
}

/** 08 24 요청 (P1). 새 비밀번호 확인 칸은 화면에만 있다(서버로 보내지 않음) */
export interface PasswordChangeRequest {
  currentPassword: string
  newPassword: string
}

/** 08 52 요청 (P1). 체크박스 상태는 보내지 않는다 — 요청 자체가 동의 */
export interface TermsAgreementRequest {
  termsVersion: string
}

/** 08 52 응답 data (P1) */
export interface TermsAgreement {
  shopId: number
  termsVersion: string
  acceptedAt: string
}

/** 08 01 응답 data */
export interface LoginResponse {
  accessToken: string
  tokenType: string
  expiresIn: number
  staff: Me
}

/** 08 02 응답 data의 admin. role은 항상 "ADMIN" (토큰에 shop_id 없음) */
export interface AdminAccount {
  adminId: number
  name: string
  role: 'ADMIN'
}

/** 08 02 응답 data (요청은 01과 같은 LoginRequest) */
export interface AdminLoginResponse {
  accessToken: string
  tokenType: string
  expiresIn: number
  admin: AdminAccount
}
