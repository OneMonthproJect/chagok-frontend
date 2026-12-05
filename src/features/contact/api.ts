// features/contact의 API 호출 (08 28·29, F-CON-01·02). 요청은 shared/api/client를 거친다(fetch 직접 호출 없음).
// 오류는 client가 ApiError로 던진다(05 POL-120~129). 자동으로 다시 보내지 않는다(POL-125).
// Mock은 개발 서버에서 VITE_USE_MOCK=true일 때만, 동적 import()로 불러 운영 번들에 들어가지 않는다 (CONVENTIONS 7장 「Mock」).

import { MOCK_ENABLED, request } from '@/shared/api/client'
import type {
  ContactCreateRequest,
  ContactCreateResponse,
  MessageDraft,
  MessageTemplate,
  MessageTemplateList,
  MessageTemplatePreview,
  MessageTemplateSaveRequest,
  MessageTemplateType,
} from './types'

/** 08 28 문자 초안. 14 대상 고객만(미동의·대상 항목 없음·없음·다른 정비소 모두 404, 08 8.3) */
export function getMessageDraft(customerId: number): Promise<MessageDraft> {
  return request<MessageDraft>('GET', `/api/targets/${encodeURIComponent(customerId)}/message-draft`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockGetMessageDraft(customerId)) : undefined,
  })
}

/** 08 29 연락 결과 기록 */
export function createContact(body: ContactCreateRequest): Promise<ContactCreateResponse> {
  return request<ContactCreateResponse>('POST', '/api/contacts', {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockCreateContact(body)) : undefined,
  })
}

// ---- P2-A2 문자 템플릿 62~65 (사장 전용, 정비사는 403 FORBIDDEN). 본문은 로그·콘솔에 남기지 않는다(POL-46). ----

/** 62 템플릿 목록(유형마다 한 줄)과 쓸 수 있는 변수 */
export function getMessageTemplates(): Promise<MessageTemplateList> {
  return request<MessageTemplateList>('GET', '/api/message-templates', {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockGetMessageTemplates()) : undefined,
  })
}

/** 63 저장. 행이 아직 없을 때 첫 저장은 version 0. 409 CONCURRENT_MODIFICATION이면 다시 불러온 뒤 사람이 다시 저장한다(자동 재전송 없음) */
export function saveMessageTemplate(type: MessageTemplateType, body: MessageTemplateSaveRequest): Promise<MessageTemplate> {
  return request<MessageTemplate>('PUT', `/api/message-templates/${encodeURIComponent(type)}`, {
    body,
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockSaveMessageTemplate(type, body)) : undefined,
  })
}

/** 64 기본 문장으로 되돌리기(저장된 행 삭제). 이미 기본이어도 같은 응답 */
export function resetMessageTemplate(type: MessageTemplateType): Promise<MessageTemplate> {
  return request<MessageTemplate>('DELETE', `/api/message-templates/${encodeURIComponent(type)}`, {
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockResetMessageTemplate(type)) : undefined,
  })
}

/** 65 저장하지 않은 본문으로 미리보기. 치환은 서버가 한다(화면에 같은 치환 코드를 만들지 않는다) */
export function previewMessageTemplate(type: MessageTemplateType, body: string): Promise<MessageTemplatePreview> {
  return request<MessageTemplatePreview>('POST', '/api/message-templates/preview', {
    body: { type, body },
    mock: MOCK_ENABLED ? () => import('./mocks').then((m) => m.mockPreviewMessageTemplate({ type, body })) : undefined,
  })
}
