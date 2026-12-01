// 개발용 Mock (CONVENTIONS 7장 「Mock」) — 08 8.4 48·49 (P1, F-CUS-11, chagok-frontend#134 34-5-b). 계약의 기준은 08이다.
// 07 시드에는 보관 기간이 지난 고객이 없다(08 8.4). 개발 서버에서 S-09 탭을 볼 수 있게 08 48 JSON 예시의 가상 고객 21·22만 둔다(Mock 전용, 07 시드에 없음).
// 49로 익명화한 고객은 메모리에만 기억해 48에서 빼고, 다시 보내면 409 INVALID_STATUS_TRANSITION이다(새로 고치면 처음으로).
// 시드 고객(07 7.2 A 정비소 1~10)은 5년이 지나지 않아 49가 409 RETENTION_NOT_REACHED(08 8.4 「시드 고객 7에게 보내면 409」).
// LIMIT: 유효 예약(409 HAS_ACTIVE_RESERVATION)·동시 수정(409 CONCURRENT_MODIFICATION)은 흉내 내지 않는다 — 실서버 통합 때 확인한다.
// api.ts만 동적 import()로 부른다.

import type { MockResponse } from '@/shared/api/client'
import type { RetentionDueItem } from '../types'

const DUE: RetentionDueItem[] = [
  { customerId: 22, name: '최예시', lastVisitDate: null, baseDate: '2020-11-30', vehicles: [] },
  { customerId: 21, name: '정예시', lastVisitDate: '2021-03-02', baseDate: '2021-03-02', vehicles: [{ vehicleId: 31, plateNumber: '77타0031' }] },
]
const SEED_CUSTOMER_IDS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
/** 08 49 예시의 익명화 일시 모양(0.1). Mock은 시각을 계산하지 않는다 */
const ANONYMIZED_AT = '2026-11-24T10:00:00'

let anonymized = new Set<number>()

export function resetRetentionMocks(): void {
  anonymized = new Set()
}

function error(status: number, code: string, message: string, fieldErrors: unknown[] = []): MockResponse {
  return { status, body: { success: false, data: null, error: { code, message, fieldErrors, details: null } } }
}

/** 08 8.4 48 — baseDate 오름차순, 같으면 customerId 오름차순. 쪽 나누기 오류는 서버(PageLimit)·05 Mock과 같은 fieldErrors */
export function mockRetentionDue(page = 0, size = 20): MockResponse {
  const invalid = (field: string, reason: string) => error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field, reason }])
  if (!Number.isInteger(page)) return invalid('page', '형식이 올바르지 않습니다.')
  if (!Number.isInteger(size)) return invalid('size', '형식이 올바르지 않습니다.')
  if (page < 0) return invalid('page', '0 이상이어야 합니다.')
  if (size <= 0) return invalid('size', '1 이상이어야 합니다.')
  const pageSize = Math.min(size, 50)
  const all = DUE.filter((c) => !anonymized.has(c.customerId))
    .sort((a, b) => a.baseDate.localeCompare(b.baseDate) || a.customerId - b.customerId)
  const items = all.slice(page * pageSize, (page + 1) * pageSize)
  const data = { items, page, size: pageSize, totalElements: all.length, totalPages: Math.ceil(all.length / pageSize) }
  return { status: 200, body: { success: true, data, error: null } }
}

/** 08 8.4 49 — 확인 순서: 소유(404) → 이미 익명화 409 → 5년 미경과 409 → 저장 */
export function mockAnonymize(customerId: number): MockResponse {
  const due = DUE.some((c) => c.customerId === customerId)
  if (!due && !SEED_CUSTOMER_IDS.has(customerId)) return error(404, 'NOT_FOUND', '찾을 수 없습니다.')
  if (anonymized.has(customerId)) return error(409, 'INVALID_STATUS_TRANSITION', '지금 상태에서는 할 수 없는 변경입니다.')
  if (!due) return error(409, 'RETENTION_NOT_REACHED', '보관 기간 5년이 지나지 않아 익명화할 수 없습니다.') // 서버 ErrorCode 문구 그대로(화면 본문에 나감)
  anonymized = new Set(anonymized).add(customerId)
  return { status: 200, body: { success: true, data: { customerId, anonymizedAt: ANONYMIZED_AT }, error: null } }
}
