// 개발용 Mock (CONVENTIONS 7장 「Mock」). 08 8.3 28·29의 사본이며 계약의 기준은 08이다.
// 고객은 07 7.2 시드의 재점검 대상 고객(features/target/mocks와 같은 6명). 다른 feature의 Mock을 import하지 않으므로 여기 따로 적는다.
// 초안 문장은 서버가 정한다(04 F-CON-01 고정 템플릿) — 여기 문장은 화면 확인용 예시일 뿐이고, 끝의 수신거부 안내 한 줄만 08 28 그대로다.
// 실제 개인정보 없음.

import type { MockResponse } from '@/shared/api/client'
import { validateBody } from '../templateFlow'
import type {
  ContactCreateRequest,
  ContactResult,
  MessageTemplate,
  MessageTemplatePreviewRequest,
  MessageTemplateSaveRequest,
  TemplateVariable,
} from '../types'

const SHOP = { name: '차곡카센터', phone: '02-0000-0001' } // 07 7.1 A 정비소

// 문장 확인용 값(상태·마지막 기록일은 예시 고정값 — Mock은 주기를 계산하지 않는다)
const CUSTOMERS: Record<number, { name: string; phone: string; plateNumber: string; item: string; status: string; lastDate: string }> = {
  1: { name: '김민수', phone: '010-0000-0001', plateNumber: '12가0001', item: '엔진오일', status: '도래', lastDate: '2026-05-17' },
  2: { name: '이영희', phone: '010-0000-0002', plateNumber: '34나0002', item: '엔진오일', status: '도래', lastDate: '2026-05-14' },
  3: { name: '박철수', phone: '010-0000-0003', plateNumber: '56다0003', item: '브레이크패드', status: '임박', lastDate: '2025-12-01' },
  6: { name: '한가람', phone: '010-0000-0006', plateNumber: '11바0006', item: '엔진오일', status: '도래', lastDate: '2026-03-30' },
  8: { name: '윤하늘', phone: '010-0000-0008', plateNumber: '33아0008', item: '타이어 상태 점검', status: '임박', lastDate: '2025-12-30' },
  10: { name: '오세훈', phone: '010-0000-0010', plateNumber: '55차0010', item: '배터리', status: '임박', lastDate: '2024-01-05' },
}

const RESULTS: ContactResult[] = ['RESERVED', 'ABSENT', 'ALREADY_DONE', 'CONTACTED', 'WRONG_NUMBER', 'REFUSED']

let nextContactId = 1

const ok = (data: unknown): MockResponse => ({ status: 200, body: { success: true, data, error: null } })
const fail = (status: number, code: string, message: string, fieldErrors: { field: string; reason: string }[] = []): MockResponse => ({
  status,
  body: { success: false, data: null, error: { code, message, fieldErrors, details: null } },
})

/** 08 8.3 28 — 14 대상 고객만, 그 밖은 404 */
export function mockGetMessageDraft(customerId: number): MockResponse {
  const c = CUSTOMERS[customerId]
  if (!c) return fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
  const text =
    `[${SHOP.name}] ${c.name} 고객님, ${c.plateNumber} 차량의 ${c.item}(${c.status}, 마지막 기록 ${c.lastDate}) 정비 시기가 되었습니다. ` +
    `방문 예약은 ${SHOP.phone}로 연락 주세요.\n` +
    `수신을 원하지 않으시면 ${SHOP.phone}로 알려 주세요`
  return ok({ customerId, phone: c.phone, text })
}

/** 08 8.3 29 — 확인 순서: 본문 읽기(6개 밖 값은 fieldErrors 빈 배열, 0.2) → 필수 누락·memo 길이(그 필드) → 고객 소유 404 */
export function mockCreateContact(body: ContactCreateRequest): MockResponse {
  if (body.result != null && !RESULTS.includes(body.result)) return fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.')
  const fieldErrors: { field: string; reason: string }[] = []
  if (body.customerId == null) fieldErrors.push({ field: 'customerId', reason: '필수 입력입니다.' })
  if (body.result == null) fieldErrors.push({ field: 'result', reason: '필수 입력입니다.' })
  if (body.memo != null && body.memo.length > 200) fieldErrors.push({ field: 'memo', reason: '200자 이하로 입력해 주세요.' })
  if (fieldErrors.length > 0) return fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)
  if (!CUSTOMERS[body.customerId]) return fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
  return ok({ contactId: nextContactId++ })
}

// ---- P2-A2 문자 템플릿 62~65 (chagok-docs#323 계약의 사본, 기준은 계약·서버) ----
// 62·63·64는 이 탭을 연 동안의 메모리 상태를 가진다(행이 없으면 기본 문장, 63 첫 저장은 version 0, 64는 행 삭제). 실제 개인정보 없음.

const TEMPLATE_VARIABLES: TemplateVariable[] = [
  { key: '{정비소명}', label: '정비소명' },
  { key: '{고객명}', label: '고객명' },
  { key: '{정비소연락처}', label: '정비소 연락처' },
  { key: '{차량목록}', label: '차량 목록(차량번호·항목·상태·마지막 기록일)' },
]
const DEFAULT_TEMPLATE_BODY =
  '[{정비소명}] {고객명}님, 안녕하세요.\n차량 정비 시기를 안내드립니다.\n{차량목록}\n문의: {정비소연락처}'

let storedTemplate: { body: string; version: number; updatedAt: string } | null = null

const templateItem = (): MessageTemplate =>
  storedTemplate
    ? { type: 'CYCLE', body: storedTemplate.body, isDefault: false, version: storedTemplate.version, updatedAt: storedTemplate.updatedAt }
    : { type: 'CYCLE', body: DEFAULT_TEMPLATE_BODY, isDefault: true, version: 0, updatedAt: null }

/** 서버 형식의 한국 시각 문자열(2026-12-03T11:00:00). toISOString은 UTC라 9시간 어긋난다 */
function localDateTime(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

const invalidType = (): MockResponse => fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'type', reason: '지원하지 않는 유형입니다.' }])

/** 시험·개발 화면에서 처음 상태(행 없음)로 되돌린다 */
export function resetMockMessageTemplate(): void {
  storedTemplate = null
}

/** 62 */
export function mockGetMessageTemplates(): MockResponse {
  return ok({ variables: TEMPLATE_VARIABLES, items: [templateItem()] })
}

/** 63 — 확인 순서: type(400) → body(400) → version(409) */
export function mockSaveMessageTemplate(type: string, body: MessageTemplateSaveRequest): MockResponse {
  if (type !== 'CYCLE') return invalidType()
  const reason = validateBody(body.body ?? '', TEMPLATE_VARIABLES)
  if (reason) return fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'body', reason }])
  if (body.version !== (storedTemplate?.version ?? 0)) return fail(409, 'CONCURRENT_MODIFICATION', '다른 직원이 먼저 수정했습니다. 최신 내용을 다시 불러와 주세요.')
  const trimmed = body.body.trim()
  // 서버와 같이: 본문이 지금과 같으면 아무것도 바뀌지 않아 번호도 시각도 그대로다
  if (storedTemplate && storedTemplate.body === trimmed) return ok(templateItem())
  storedTemplate = { body: trimmed, version: (storedTemplate?.version ?? -1) + 1, updatedAt: localDateTime() }
  return ok(templateItem())
}

/** 64 */
export function mockResetMessageTemplate(type: string): MockResponse {
  if (type !== 'CYCLE') return invalidType()
  storedTemplate = null
  return ok(templateItem())
}

/** 65 — 정비소명·연락처는 A 정비소 값, 고객·차량은 고정 예시. 끝의 수신거부 줄은 서버가 붙인다 */
export function mockPreviewMessageTemplate(body: MessageTemplatePreviewRequest): MockResponse {
  if (body.type !== 'CYCLE') return invalidType()
  const reason = validateBody(body.body ?? '', TEMPLATE_VARIABLES)
  if (reason) return fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'body', reason }])
  const vehicles = '\n12가3456\n- 엔진오일: 정비 시기가 되었습니다 (마지막 기록일 2026-01-15)\n- 타이어: 정비 시기가 다가오고 있습니다 (마지막 기록일 2026-01-15)\n'
  const text = body.body
    .trim()
    .replace(/\{[^{}]*\}/g, (token) => {
      switch (token) {
        case '{정비소명}': return SHOP.name
        case '{고객명}': return '홍길동'
        case '{정비소연락처}': return SHOP.phone
        case '{차량목록}': return vehicles
        default: return token
      }
    })
  const optOut = `수신을 원하지 않으시면 ${SHOP.phone}로 알려 주세요`
  // 서버와 같이 「맨 끝」이 기준: 본문이 이 줄로 끝날 때만 다시 붙이지 않는다(중간에 있으면 맨 끝에 한 번 더)
  const trimmed = text.trimEnd()
  return ok({ text: trimmed.endsWith(optOut) ? trimmed : `${text}\n\n${optOut}` })
}
