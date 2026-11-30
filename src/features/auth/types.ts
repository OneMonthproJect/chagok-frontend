// 08 01 POST /api/auth/login · 03 GET /api/me · (P1) 24·52 — 필드 이름·타입은 08 표·JSON 예시와 글자까지 같게 둔다.
// P1 계정 상태 필드(passwordChangeRequired·termsAgreementRequired·termsVersion, 08 03 표)는 chagok-backend#151 머지 전 서버가
// 아직 보내지 않으므로 선택(?)으로 둔다. 없으면 false·null과 같게 본다(단계 판정은 서버 값 그대로, 화면이 계산하지 않음).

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
  passwordChangeRequired?: boolean
  /** (P1) 사장이고 현재 약관 버전 동의 기록이 없으면 true. 정비사는 항상 false */
  termsAgreementRequired?: boolean
  /** (P1) termsAgreementRequired가 true일 때 동의할 버전(표시·52 요청 값). 아니면 null */
  termsVersion?: string | null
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
