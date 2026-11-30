// 개발용 Mock (CONVENTIONS 7장 「Mock」). 08 28·29의 사본이며 계약의 기준은 08이다.
// 고객은 07 7.2 시드의 재점검 대상 고객(features/target/mocks와 같은 6명). 다른 feature의 Mock을 import하지 않으므로 여기 따로 적는다.
// 초안 문장은 서버가 정한다(04 F-CON-01 고정 템플릿) — 여기 문장은 화면 확인용 예시일 뿐이고, 끝의 수신거부 안내 한 줄만 08 28 그대로다.
// 실제 개인정보 없음.

import type { MockResponse } from '@/shared/api/client'
import type { ContactCreateRequest, ContactResult } from '../types'

const SHOP = { name: '차곡카센터', phone: '02-0000-0000' }

const CUSTOMERS: Record<number, { name: string; phone: string; plateNumber: string; item: string }> = {
  1: { name: '김민수', phone: '010-0000-0001', plateNumber: '12가0001', item: '엔진오일' },
  2: { name: '이영희', phone: '010-0000-0002', plateNumber: '34나0002', item: '엔진오일' },
  3: { name: '박철수', phone: '010-0000-0003', plateNumber: '56다0003', item: '엔진오일' },
  6: { name: '한가람', phone: '010-0000-0006', plateNumber: '11바0006', item: '엔진오일' },
  8: { name: '윤하늘', phone: '010-0000-0008', plateNumber: '33아0008', item: '엔진오일' },
  10: { name: '오세훈', phone: '010-0000-0010', plateNumber: '55차0010', item: '엔진오일' },
}

const RESULTS: ContactResult[] = ['RESERVED', 'ABSENT', 'ALREADY_DONE', 'CONTACTED', 'WRONG_NUMBER', 'REFUSED']

let nextContactId = 1

const ok = (data: unknown): MockResponse => ({ status: 200, body: { success: true, data, error: null } })
const fail = (status: number, code: string, message: string, fieldErrors: { field: string; reason: string }[] = []): MockResponse => ({
  status,
  body: { success: false, data: null, error: { code, message, fieldErrors, details: null } },
})

/** 08 28 */
export function mockGetMessageDraft(customerId: number): MockResponse {
  const c = CUSTOMERS[customerId]
  if (!c) return fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
  const text =
    `[${SHOP.name}] ${c.name} 고객님, ${c.plateNumber} 차량의 ${c.item} 점검 시기가 되었습니다. ` +
    `편하실 때 방문 예약 부탁드립니다. 문의 ${SHOP.phone}\n` +
    `수신을 원하지 않으시면 ${SHOP.phone}로 알려 주세요`
  return ok({ customerId, phone: c.phone, text })
}

/** 08 29 */
export function mockCreateContact(body: ContactCreateRequest): MockResponse {
  if (!RESULTS.includes(body.result)) {
    return fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'result', reason: '결과 값을 골라 주세요.' }])
  }
  if (!CUSTOMERS[body.customerId]) return fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
  return ok({ contactId: nextContactId++ })
}
