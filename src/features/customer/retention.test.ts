import { afterEach, describe, expect, it } from 'vitest'
import { parseResponse } from '@/shared/api/client'
import { mockAnonymize, mockRetentionDue, resetRetentionMocks } from './mocks/retention'

// 08 8.4 48·49 Mock과 49 실패 안내 추가분 (chagok-frontend#134 34-5-b, 화면 없이)
afterEach(() => resetRetentionMocks())
const parse = (r: { status: number; body: unknown }) => parseResponse(r.status, r.body)

describe('Mock 48 (08 8.4)', () => {
  it('08 예시 가상 고객 2명, baseDate 오름차순, 0.2 목록 모양', () => {
    const data = parse(mockRetentionDue()) as { items: { customerId: number }[]; page: number; size: number; totalElements: number; totalPages: number }
    expect(data.items.map((c) => c.customerId)).toEqual([22, 21])
    expect(data).toMatchObject({ page: 0, size: 20, totalElements: 2, totalPages: 1 })
  })

  it('size는 50까지(0.1), 잘못된 쪽 값은 400 + 서버(PageLimit)와 같은 fieldErrors', () => {
    expect((parse(mockRetentionDue(0, 80)) as { size: number }).size).toBe(50)
    expect(() => parse(mockRetentionDue(-1, 20))).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT', fieldErrors: [{ field: 'page', reason: '0 이상이어야 합니다.' }] }),
    )
    expect(() => parse(mockRetentionDue(0, 0))).toThrowError(
      expect.objectContaining({ fieldErrors: [{ field: 'size', reason: '1 이상이어야 합니다.' }] }),
    )
  })
})

describe('Mock 49 (08 8.4 확인 순서)', () => {
  it('목록 고객은 익명화 → 48에서 빠지고, 다시 보내면 409 INVALID_STATUS_TRANSITION', () => {
    expect(parse(mockAnonymize(22))).toEqual({ customerId: 22, anonymizedAt: '2026-11-24T10:00:00' })
    expect((parse(mockRetentionDue()) as { items: { customerId: number }[] }).items.map((c) => c.customerId)).toEqual([21])
    expect(() => parse(mockAnonymize(22))).toThrowError(expect.objectContaining({ code: 'INVALID_STATUS_TRANSITION', status: 409 }))
  })

  it('시드 고객 7은 409 RETENTION_NOT_REACHED, 없는 고객 404', () => {
    // 문구는 서버 ErrorCode 그대로(화면 본문에 나가므로 Mock과 실서버 화면이 같게)
    expect(() => parse(mockAnonymize(7))).toThrowError(
      expect.objectContaining({ code: 'RETENTION_NOT_REACHED', status: 409, message: '보관 기간 5년이 지나지 않아 익명화할 수 없습니다.' }),
    )
    expect(() => parse(mockAnonymize(999))).toThrowError(expect.objectContaining({ code: 'NOT_FOUND', status: 404 }))
  })
})
