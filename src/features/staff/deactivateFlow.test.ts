import { afterEach, describe, expect, it } from 'vitest'
import { ApiError, parseResponse } from '@/shared/api/client'
import { NEW_PASSWORD_ERROR } from '@/shared/lib/accountRules'
import {
  DEACTIVATE_ALREADY_MESSAGE, DEACTIVATE_HAS_RESERVATION_MESSAGE, DEACTIVATE_NOT_FOUND_MESSAGE, deactivateFailure,
} from './deactivateFlow'
import { mockDeactivateStaff, mockGetStaff, mockResetPassword, resetStaffMocks } from './mocks'

// 정비사 비활성화 (08 8.1 50, chagok-frontend#134 34-5-c): 실패 안내 판정과 Mock (화면 없이)

afterEach(() => resetStaffMocks())

const parse = (r: { status: number; body: unknown }) => parseResponse(r.status, r.body)

describe('deactivateFailure', () => {
  it('409 HAS_ACTIVE_RESERVATION: 안내 + details.reservationId, 목록은 다시 읽지 않음', () => {
    const e = new ApiError(409, 'HAS_ACTIVE_RESERVATION', '서버 문구', [], { reservationId: 3 })
    expect(deactivateFailure(e)).toEqual({ message: DEACTIVATE_HAS_RESERVATION_MESSAGE, reservationId: 3, reload: false })
  })

  it('details가 없거나 이상하면 예약 링크 없이 안내만', () => {
    expect(deactivateFailure(new ApiError(409, 'HAS_ACTIVE_RESERVATION', 'x')).reservationId).toBeNull()
    expect(deactivateFailure(new ApiError(409, 'HAS_ACTIVE_RESERVATION', 'x', [], { reservationId: '3' })).reservationId).toBeNull()
    expect(deactivateFailure(new ApiError(409, 'HAS_ACTIVE_RESERVATION', 'x', [], { reservationId: 0 })).reservationId).toBeNull()
  })

  it('이미 비활성(409)·없음(404)은 안내 + 목록 다시 읽기, 그 밖은 공통 문구(message null)', () => {
    expect(deactivateFailure(new ApiError(409, 'INVALID_STATUS_TRANSITION', 'x'))).toEqual({ message: DEACTIVATE_ALREADY_MESSAGE, reservationId: null, reload: true })
    expect(deactivateFailure(new ApiError(404, 'NOT_FOUND', 'x'))).toEqual({ message: DEACTIVATE_NOT_FOUND_MESSAGE, reservationId: null, reload: true })
    expect(deactivateFailure(new ApiError(0, 'NETWORK_ERROR', 'x'))).toEqual({ message: null, reservationId: null, reload: false })
    expect(deactivateFailure(new ApiError(403, 'FORBIDDEN', 'x')).message).toBeNull()
  })
})

describe('Mock 50 (08 8.1 50 확인 순서)', () => {
  it('시드 mech_a(2)는 유효 예약 담당이라 409 HAS_ACTIVE_RESERVATION, details는 가장 이른 예약 5', () => {
    expect(() => parse(mockDeactivateStaff(2))).toThrowError(expect.objectContaining({ code: 'HAS_ACTIVE_RESERVATION', status: 409, details: { reservationId: 5 } }))
  })

  it('사장 계정 400 fieldErrors[staffId], 없는 계정 404', () => {
    expect(() => parse(mockDeactivateStaff(1))).toThrowError(expect.objectContaining({ code: 'INVALID_INPUT', fieldErrors: [expect.objectContaining({ field: 'staffId' })] }))
    expect(() => parse(mockDeactivateStaff(999))).toThrowError(expect.objectContaining({ code: 'NOT_FOUND', status: 404 }))
  })

  it('예약 없는 정비사는 { staffId, active: false } → 25에서 빠지고, 다시 보내면 409 INVALID_STATUS_TRANSITION, 51은 400', async () => {
    const { mockCreateStaff } = await import('./mocks')
    const created = parse(mockCreateStaff({ loginId: 'mech_new01', name: '새정비', temporaryPassword: 'Temp#2026a' })) as { staffId: number }

    expect(parse(mockDeactivateStaff(created.staffId))).toEqual({ staffId: created.staffId, active: false })
    expect((parse(mockGetStaff()) as { staffId: number }[]).map((a) => a.staffId)).toEqual([1, 2])
    expect(() => parse(mockDeactivateStaff(created.staffId))).toThrowError(expect.objectContaining({ code: 'INVALID_STATUS_TRANSITION', status: 409 }))
    expect(() => parse(mockResetPassword(created.staffId, { temporaryPassword: 'Temp#2026a' })))
      .toThrowError(expect.objectContaining({ code: 'INVALID_INPUT', fieldErrors: [expect.objectContaining({ field: 'staffId' })] }))
  })
})

describe('Mock 26·51 비밀번호 400 문구 (08 8.1 공통 입력 규칙, chagok-docs#288)', () => {
  it('규칙에 맞지 않는 임시 비밀번호는 서버(PasswordRule)·auth·admin Mock과 같은 NEW_PASSWORD_ERROR', async () => {
    const { mockCreateStaff } = await import('./mocks')
    const passwordError = [{ field: 'temporaryPassword', reason: NEW_PASSWORD_ERROR }]
    expect(() => parse(mockCreateStaff({ loginId: 'mech_new01', name: '새정비', temporaryPassword: 'short' })))
      .toThrowError(expect.objectContaining({ code: 'INVALID_INPUT', fieldErrors: passwordError }))
    expect(() => parse(mockResetPassword(2, { temporaryPassword: 'short' })))
      .toThrowError(expect.objectContaining({ code: 'INVALID_INPUT', fieldErrors: passwordError }))
  })

  it('26 loginId 형식 오류 문구는 백엔드 LoginIdRule 그대로', async () => {
    const { mockCreateStaff } = await import('./mocks')
    expect(() => parse(mockCreateStaff({ loginId: 'Bad-Id', name: '새정비', temporaryPassword: 'Temp#2026a' })))
      .toThrowError(expect.objectContaining({ fieldErrors: [{ field: 'loginId', reason: '6~20자, 영문 소문자로 시작하고 소문자·숫자·밑줄만 쓸 수 있습니다.' }] }))
  })

  it('26 name: 앞뒤 공백을 뺀 뒤 비었으면 「필수 입력입니다.」, 51자면 「1~50자로 입력해 주세요.」 (백엔드 StaffCreateRequest와 같음)', async () => {
    const { mockCreateStaff } = await import('./mocks')
    for (const name of ['', '   ']) {
      expect(() => parse(mockCreateStaff({ loginId: 'mech_new01', name, temporaryPassword: 'Temp#2026a' })))
        .toThrowError(expect.objectContaining({ fieldErrors: [{ field: 'name', reason: '필수 입력입니다.' }] }))
    }
    expect(() => parse(mockCreateStaff({ loginId: 'mech_new01', name: '가'.repeat(51), temporaryPassword: 'Temp#2026a' })))
      .toThrowError(expect.objectContaining({ fieldErrors: [{ field: 'name', reason: '1~50자로 입력해 주세요.' }] }))
  })
})
