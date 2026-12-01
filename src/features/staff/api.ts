// features/staff의 API 호출 (08 25·26·51, F-STF-01, chagok-frontend#115). 요청은 shared/api/client를 거친다.
// Mock은 개발 서버에서 VITE_USE_MOCK=true일 때만, 동적 import()로 불러 운영 번들에 들어가지 않는다 (CONVENTIONS 7장 「Mock」).
// 임시 비밀번호는 요청 본문으로만 보낸다. 로그·브라우저 저장소에 남기지 않는다(08 8.1, D-60 A03).

import { MOCK_ENABLED, request } from '@/shared/api/client'
import type { StaffCreated, StaffCreateRequest, StaffListResponse, StaffPasswordResetRequest } from './types'

const mocks = () => import('./mocks')

/** 08 25. 활성 계정만(사장 포함), staffId 오름차순 */
export function getStaff(): Promise<StaffListResponse> {
  return request<StaffListResponse>('GET', '/api/staff', {
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockGetStaff()) : undefined,
  })
}

/** 08 26. 역할은 MECHANIC 고정(서버가 정함) */
export function createStaff(body: StaffCreateRequest): Promise<StaffCreated> {
  return request<StaffCreated>('POST', '/api/staff', {
    body,
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockCreateStaff(body)) : undefined,
  })
}

/** 08 51. 그 정비소의 정비사만(사장 계정·비활성 정비사는 400, 다른 정비소는 404) */
export function resetStaffPassword(staffId: number, body: StaffPasswordResetRequest): Promise<null> {
  return request<null>('POST', `/api/staff/${staffId}/password-reset`, {
    body,
    mock: MOCK_ENABLED ? () => mocks().then((m) => m.mockResetPassword(staffId, body)) : undefined,
  })
}
