// features/inventory의 API 호출 — P2-E4 재고 1단계 계약 75~82 (chagok-docs#335 issuecomment-7396500191, chagok-frontend#223).
// 요청은 shared/api/client를 거친다. Mock은 개발 서버에서 VITE_USE_MOCK=true일 때만 동적 import()로 부른다(CONVENTIONS 7장 「Mock」).
// 권한: 75·76·82는 사장·정비사, 77~81은 사장(서버가 403). 다른 정비소 partId는 404(격리).
// 83·84(방문 사용 부품)와 12 `parts`는 2번째 PR(S-08·S-11)에서 붙인다.

import { MOCK_ENABLED, request } from '@/shared/api/client'
import type {
  MovementCreateRequest,
  MovementCreated,
  MovementListParams,
  MovementListResponse,
  Part,
  PartCreateRequest,
  PartListParams,
  PartListResponse,
  PartUpdateRequest,
  PartVersionRequest,
} from './types'

const mocks = () => import('./mocks')

/** 75 쿼리 문자열. 기본값(빈 검색어·전체 분류·전체 재고 상태·활성만·0쪽)은 빼서 서버 기본값을 쓴다 */
export function partListQuery(params: PartListParams): string {
  const query = new URLSearchParams()
  const q = params.q?.trim()
  if (q) query.set('q', q)
  if (params.category) query.set('category', params.category)
  if (params.stock) query.set('stock', params.stock)
  if (params.active === false) query.set('active', 'false')
  // 0쪽만 뺀다. 음수는 그대로 보내 서버가 400(08 0.1)으로 답하게 한다(Mock과 같게)
  if (params.page !== undefined && params.page !== 0) query.set('page', String(params.page))
  if (params.size !== undefined) query.set('size', String(params.size))
  const text = query.toString()
  return text ? `?${text}` : ''
}

/** 75 부품 목록 (사장·정비사). 이름 오름차순 → partId */
export function getParts(params: PartListParams = {}): Promise<PartListResponse> {
  return request<PartListResponse>('GET', `/api/parts${partListQuery(params)}`, {
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockListParts(params)) : undefined,
  })
}

/** 76 부품 상세 (사장·정비사) */
export function getPart(partId: number): Promise<Part> {
  return request<Part>('GET', `/api/parts/${partId}`, {
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockGetPart(partId)) : undefined,
  })
}

/** 77 부품 등록 (사장). 409 CONFLICT = 품번 중복 */
export function createPart(body: PartCreateRequest): Promise<Part> {
  return request<Part>('POST', '/api/parts', {
    body,
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockCreatePart(body)) : undefined,
  })
}

/** 78 부품 수정 (사장). 보낸 칸만. 409 CONCURRENT_MODIFICATION = version 다름(입력값 유지, POL-124) */
export function updatePart(partId: number, body: PartUpdateRequest): Promise<Part> {
  return request<Part>('PATCH', `/api/parts/${partId}`, {
    body,
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockUpdatePart(partId, body)) : undefined,
  })
}

/** 79 비활성화 · 80 다시 쓰기 (사장). 삭제 API는 없다 */
export function setPartActive(partId: number, active: boolean, body: PartVersionRequest): Promise<Part> {
  return request<Part>('POST', `/api/parts/${partId}/${active ? 'activate' : 'deactivate'}`, {
    body,
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockSetPartActive(partId, active, body)) : undefined,
  })
}

/** 81 입출고 (사장). 409 INSUFFICIENT_STOCK = 현재고보다 많이 뺌(details.available) */
export function createMovement(partId: number, body: MovementCreateRequest): Promise<MovementCreated> {
  return request<MovementCreated>('POST', `/api/parts/${partId}/movements`, {
    body,
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockCreateMovement(partId, body)) : undefined,
  })
}

/** 82 이동 이력 (사장·정비사). 최신순 */
export function getMovements(partId: number, params: MovementListParams = {}): Promise<MovementListResponse> {
  const query = new URLSearchParams()
  if (params.from) query.set('from', params.from)
  if (params.to) query.set('to', params.to)
  if (params.page !== undefined && params.page !== 0) query.set('page', String(params.page))
  if (params.size !== undefined) query.set('size', String(params.size))
  const text = query.toString()
  return request<MovementListResponse>('GET', `/api/parts/${partId}/movements${text ? `?${text}` : ''}`, {
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockListMovements(partId, params)) : undefined,
  })
}
