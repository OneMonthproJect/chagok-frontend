import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseResponse } from '@/shared/api/client'
import { createShop, listShops, resetOwnerPassword, resumeShop, suspendShop } from './api'
import { mockCreateShop, mockListShops, mockResetOwnerPassword, mockResumeShop, mockSuspendShop } from './mocks'
import type { ShopCreateRequest, ShopSummary } from './types'

// 08 31~35 (서비스 관리자, S-10): 실제 fetch 없이 경로·메서드·본문, Mock 판정을 확인한다

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const okResponse = (data: unknown) =>
  new Response(JSON.stringify({ success: true, data, error: null }), { status: 200, headers: { 'Content-Type': 'application/json' } })

const parse = <T>(response: { status: number; body: unknown }): T => parseResponse<T>(response.status, response.body)

/** 08 8.1 32 JSON 예시 (비밀번호는 가린 값 대신 규칙에 맞는 가상 값) */
const CREATE: ShopCreateRequest = {
  name: '새길카센터',
  phone: '02-0000-0003',
  brn: '123-45-67890',
  shopAddress: '서울시 새길구 새길로 1',
  owner: { loginId: 'owner_new01', name: '정사장', temporaryPassword: 'Temp1234!' },
}

describe('API 호출 (08 31~35)', () => {
  it('경로·메서드·본문이 08 그대로, data를 돌려준다', async () => {
    const cases: [() => Promise<unknown>, string, string, unknown, unknown][] = [
      [() => listShops(), 'GET', '/api/admin/shops', undefined, []],
      [() => createShop(CREATE), 'POST', '/api/admin/shops', CREATE, { shopId: 3, ownerStaffId: 5 }],
      [() => suspendShop(3), 'POST', '/api/admin/shops/3/suspend', undefined, { shopId: 3, status: 'SUSPENDED' }],
      [() => resumeShop(3), 'POST', '/api/admin/shops/3/resume', undefined, { shopId: 3, status: 'ACTIVE' }],
      [() => resetOwnerPassword(3, { temporaryPassword: 'Temp1234!' }), 'POST', '/api/admin/shops/3/owner-password-reset', { temporaryPassword: 'Temp1234!' }, null],
    ]
    for (const [call, method, url, body, data] of cases) {
      fetchMock.mockResolvedValueOnce(okResponse(data))
      expect(await call()).toEqual(data)
      const [calledUrl, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1]
      expect(calledUrl).toBe(url)
      expect(init.method).toBe(method)
      expect(init.body === undefined ? undefined : JSON.parse(init.body)).toEqual(body)
    }
  })
})

describe('Mock (08 31~35, 07 7.1 시드)', () => {
  it('31: 08 예시(chagok-docs#288) — 배열, shopId 오름차순, 네 칸만', () => {
    const shops = parse<ShopSummary[]>(mockListShops())
    expect(shops.map((s) => s.shopId)).toEqual([1, 2, 3])
    expect(shops.every((s) => Object.keys(s).join() === 'shopId,name,status,createdAt')).toBe(true)
  })

  it('32: 칸 오류를 모아 400(brn·shopAddress 08 문구), 사장 아이디 중복(대소문자 무시)은 409 CONFLICT, 그 밖은 성공', () => {
    expect(() => parse(mockCreateShop({ ...CREATE, brn: '123', shopAddress: ' ' }))).toThrowError(
      expect.objectContaining({
        code: 'INVALID_INPUT',
        fieldErrors: [
          { field: 'brn', reason: '사업자등록번호는 숫자 10자리로 입력해 주세요.' },
          { field: 'shopAddress', reason: '필수 입력입니다.' },
        ],
      }),
    )
    expect(() => parse(mockCreateShop({ ...CREATE, owner: { ...CREATE.owner, loginId: 'owner_a' } }))).toThrowError(
      expect.objectContaining({ code: 'CONFLICT', status: 409 }),
    )
    expect(parse(mockCreateShop(CREATE))).toEqual({ shopId: 4, ownerStaffId: 5 })
  })

  it('33·34: 같은 상태면 409 INVALID_STATUS_TRANSITION(멱등 아님), 없는 정비소 404', () => {
    expect(parse(mockSuspendShop(1))).toEqual({ shopId: 1, status: 'SUSPENDED' })
    expect(() => parse(mockSuspendShop(3))).toThrowError(expect.objectContaining({ code: 'INVALID_STATUS_TRANSITION' }))
    expect(parse(mockResumeShop(3))).toEqual({ shopId: 3, status: 'ACTIVE' })
    expect(() => parse(mockResumeShop(1))).toThrowError(expect.objectContaining({ code: 'INVALID_STATUS_TRANSITION' }))
    expect(() => parse(mockSuspendShop(99))).toThrowError(expect.objectContaining({ code: 'NOT_FOUND', status: 404 }))
  })

  it('35: 비밀번호 규칙(400 temporaryPassword) → 없는 정비소 404 → data null, 정비소 상태와 관계없음', () => {
    expect(() => parse(mockResetOwnerPassword(1, { temporaryPassword: 'short' }))).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT', fieldErrors: [expect.objectContaining({ field: 'temporaryPassword' })] }),
    )
    expect(() => parse(mockResetOwnerPassword(99, { temporaryPassword: 'Temp1234!' }))).toThrowError(expect.objectContaining({ code: 'NOT_FOUND' }))
    expect(parse(mockResetOwnerPassword(3, { temporaryPassword: 'Temp1234!' }))).toBeNull()
  })
})
