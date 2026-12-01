// features/contact의 API 호출 (08 28·29, F-CON-01·02). 요청은 shared/api/client를 거친다(fetch 직접 호출 없음).
// 오류는 client가 ApiError로 던진다(05 POL-120~129). 자동으로 다시 보내지 않는다(POL-125).
// Mock은 개발 서버에서 VITE_USE_MOCK=true일 때만, 동적 import()로 불러 운영 번들에 들어가지 않는다 (CONVENTIONS 7장 「Mock」).

import { MOCK_ENABLED, request } from '@/shared/api/client'
import type { ContactCreateRequest, ContactCreateResponse, MessageDraft } from './types'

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
