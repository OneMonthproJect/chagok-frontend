// 08 8.3 28·29 — 문자 초안·연락 결과 기록 (F-CON-01·02, P1, chagok-docs#263·#278). 필드 이름·타입은 08 표·JSON 예시와 글자까지 같게 둔다.

/** 08 28 GET /api/targets/{customerId}/message-draft 응답 data. phone은 전체 번호(발송용, D-40) */
export interface MessageDraft {
  customerId: number
  phone: string
  /** 끝에 수신거부 안내 한 줄이 서버에서 붙어 온다(D-81, 05 POL-115) — 화면이 따로 만들지 않는다 */
  text: string
}

/** 08 29 result — 04 F-CON-02의 6개 값 (D-59) */
export type ContactResult = 'RESERVED' | 'ABSENT' | 'ALREADY_DONE' | 'CONTACTED' | 'WRONG_NUMBER' | 'REFUSED'

/** 08 29 POST /api/contacts 요청 */
export interface ContactCreateRequest {
  customerId: number
  result: ContactResult
  /** 선택, 200자 이하. 빈 값·공백만은 서버가 null로 저장 (08 8.3) */
  memo?: string | null
}

/** 08 29 응답 data */
export interface ContactCreateResponse {
  contactId: number
}
