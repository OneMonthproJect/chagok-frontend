// 개발용 Mock (CONVENTIONS 7장 「Mock」) — 08 8.4 48·49 (P1, F-CUS-11, chagok-frontend#134 34-5-b). 계약의 기준은 08이다.
// 07 시드에는 보관 기간이 지난 고객이 없다(08 8.4). 개발 서버에서 S-09 탭을 볼 수 있게 08 48 JSON 예시의 가상 고객 21·22만 둔다(Mock 전용, 07 시드에 없음).
// 49로 익명화한 고객은 메모리에만 기억해 48에서 빼고, 다시 보내면 409 INVALID_STATUS_TRANSITION이다(새로 고치면 처음으로).
// 시드 고객(07 7.2 A 정비소 1~10)은 5년이 지나지 않아 49가 409 RETENTION_NOT_REACHED(08 8.4 「시드 고객 7에게 보내면 409」).
// LIMIT: 유효 예약(409 HAS_ACTIVE_RESERVATION)·동시 수정(409 CONCURRENT_MODIFICATION)은 흉내 내지 않는다 — 실서버 통합 때 확인한다.
// api.ts만 동적 import()로 부른다.

import type { MockResponse } from '@/shared/api/client'
import type { RetentionDueItem, RetentionDueQuery } from '../types'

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

/** (P2-E5) 48 sort 필드 → 내림차순 기본 여부 */
const SORTS: Record<string, boolean> = { baseDate: false, lastVisitDate: true, createdAt: true, name: false }
/** Mock 가상 고객의 연락처·등록일(48 응답에는 싣지 않는다 — q 검색·createdAt 정렬에만) */
const EXTRA: Record<number, { phone: string; registered: string }> = {
  21: { phone: '010-2100-0021', registered: '2019-05-01' },
  22: { phone: '010-2200-0022', registered: '2020-11-30' },
}

/**
 * 08 8.4 48 — 기본 baseDate 오름차순, 같은 값은 customerId 오름차순. 쪽 나누기 오류는 서버(PageLimit)·05 Mock과 같은 fieldErrors.
 * (P2-E5) q는 이름·연락처 일부(공백·하이픈 무시), sort는 baseDate·lastVisitDate·createdAt·name, 범위 밖 쪽은 마지막 쪽, totalAll·criteria.
 */
export function mockRetentionDue(page = 0, size = 20, params: RetentionDueQuery = {}): MockResponse {
  const invalid = (field: string, reason: string) => error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field, reason }])
  if (!Number.isInteger(page)) return invalid('page', '형식이 올바르지 않습니다.')
  if (!Number.isInteger(size)) return invalid('size', '형식이 올바르지 않습니다.')
  if (page < 0) return invalid('page', '0 이상이어야 합니다.')
  if (size <= 0) return invalid('size', '1 이상이어야 합니다.')
  const [field, dir, extra] = (params.sort ?? 'baseDate').split(',')
  if (extra !== undefined || !(field in SORTS) || (dir !== undefined && dir !== 'asc' && dir !== 'desc')) {
    return invalid('sort', '허용하지 않는 정렬입니다.')
  }
  const desc = dir === undefined ? SORTS[field] : dir === 'desc'
  const pageSize = Math.min(size, 50)
  const key = (c: RetentionDueItem): string | null =>
    field === 'createdAt' ? EXTRA[c.customerId]?.registered ?? null : field === 'name' ? c.name : field === 'lastVisitDate' ? c.lastVisitDate : c.baseDate
  const normalize = (text: string) => text.replace(/[\s-]+/g, '')
  const keyword = normalize(params.q ?? '')
  const due = DUE.filter((c) => !anonymized.has(c.customerId))
  const all = due
    .filter((c) => !keyword || normalize(c.name).includes(keyword) || normalize(EXTRA[c.customerId]?.phone ?? '').includes(keyword))
    .sort((a, b) => {
      const ka = key(a)
      const kb = key(b)
      if (ka === null || kb === null) return ka === kb ? a.customerId - b.customerId : ka === null ? 1 : -1
      const c = ka < kb ? -1 : ka > kb ? 1 : 0 // 서버(String.compareTo)·05 Mock과 같은 코드 단위 비교
      return (desc ? -c : c) || a.customerId - b.customerId
    })
  const totalPages = Math.ceil(all.length / pageSize)
  const shown = Math.min(page, Math.max(totalPages - 1, 0))
  const items = all.slice(shown * pageSize, (shown + 1) * pageSize)
  const data = {
    items, page: shown, size: pageSize, totalElements: all.length, totalPages, totalAll: due.length,
    criteria: { retentionYears: 5, basis: 'LAST_VISIT_OR_REGISTERED' },
  }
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
