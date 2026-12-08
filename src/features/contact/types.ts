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

// P2-A2 문자 템플릿 (chagok-docs#323 계약, API 62~65 — 08 8.15 `docs/08_api/08-05_재점검_연락_문자템플릿.md`). 사장 전용. 필드 이름은 계약 그대로.

/** 템플릿 유형. 지금은 주기 안내 하나(A1 제외). 이 밖의 값은 서버가 400 INVALID_INPUT */
export type MessageTemplateType = 'CYCLE'

/** 62 variables[] — key는 본문에 쓰는 글자 그대로({고객명}), label은 화면에 보여 주는 이름 */
export interface TemplateVariable {
  key: string
  label: string
}

/** 62·63·64 한 줄. 행이 없으면 기본 문장·isDefault=true·version=0·updatedAt=null */
export interface MessageTemplate {
  type: MessageTemplateType
  body: string
  isDefault: boolean
  /** 63에 그대로 돌려보낸다(동시 수정 확인). 행이 아직 없으면 0 */
  version: number
  updatedAt: string | null
}

/** 62 응답 data */
export interface MessageTemplateList {
  variables: TemplateVariable[]
  items: MessageTemplate[]
}

/** 63 PUT /api/message-templates/{type} 요청 */
export interface MessageTemplateSaveRequest {
  body: string
  version: number
}

/** 65 POST /api/message-templates/preview 요청·응답 */
export interface MessageTemplatePreviewRequest {
  type: MessageTemplateType
  body: string
}
export interface MessageTemplatePreview {
  /** 정비소명·연락처는 실제 값, 고객·차량은 서버의 고정 예시. 끝의 수신거부 줄은 서버가 붙인 것이다 */
  text: string
}
