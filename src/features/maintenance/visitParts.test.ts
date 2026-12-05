import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, parseResponse } from '@/shared/api/client'
import { mockSaveVisit } from './mocks'
import { EDIT_DISABLED_REASON, visitPartsPermission } from './recordEditFlow'
import type { VisitRecord, VisitSaveRequest } from './types'

// P2-E4 2단계 (chagok-docs#335 계약 2·3장, chagok-backend#255): 12 `parts` Mock 검사와 S-11 「사용 부품 고치기」(84) 버튼 규칙.

function parseError(response: { status: number; body: unknown }): ApiError {
  try {
    parseResponse(response.status, response.body)
  } catch (e) {
    return e as ApiError
  }
  throw new Error('should have failed')
}

const SAVE = (parts: unknown): VisitSaveRequest =>
  ({ visitDate: '2026-11-24', mileage: 55000, records: [{ itemId: 1, type: 'REPLACE', memo: null }], parts }) as VisitSaveRequest

describe('Mock 12 parts (서버 VisitSaveRequest·PartUsageService와 같은 순서)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-24T03:00:00Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('정상: 출처별로 받고 응답 모양은 그대로(사용 부품은 응답에 없음)', () => {
    const r = mockSaveVisit(4, SAVE([{ partId: 1, quantity: 4.5, source: 'STOCK' }, { partId: 8, quantity: 2, source: 'CUSTOMER' }]))
    expect(r.status).toBe(200)
    expect(parseResponse(r.status, r.body)).toEqual({ vehicleId: 4, visitKey: '3f1c2b9e-0000-4000-8000-000000000012', savedCount: 1 })
  })

  it('@Valid 형식은 기록 형식과 함께 모아 404보다 먼저: 줄 필수 칸·20개', () => {
    const e = parseError(mockSaveVisit(12, { visitDate: '', records: [], parts: [{ partId: 1 }, null] } as unknown as VisitSaveRequest))
    expect(e.fieldErrors.map((f) => f.field)).toEqual(['visitDate', 'records', 'parts[0].quantity', 'parts[0].source', 'parts[1]'])
    const many = Array.from({ length: 21 }, (_, i) => ({ partId: i + 1, quantity: 1, source: 'STOCK' }))
    expect(parseError(mockSaveVisit(4, SAVE(many))).fieldErrors).toEqual([{ field: 'parts', reason: '20개 이하로 넣어 주세요.' }])
  })

  it('기록 검사를 통과한 뒤: 출처·수량·같은 부품(모아서) → 404 → EA 정수 → 사용 안 함 → 재고 부족 409', () => {
    expect(parseError(mockSaveVisit(4, SAVE([{ partId: 1, quantity: 0, source: 'X' }, { partId: 1, quantity: 1, source: 'STOCK' }]))).fieldErrors).toEqual([
      { field: 'parts[0].source', reason: '출처를 골라 주세요.' },
      { field: 'parts[0].quantity', reason: '0보다 큰 수량을 입력해 주세요.' },
      { field: 'parts[1].partId', reason: '같은 부품을 두 번 넣을 수 없습니다.' },
    ])
    expect(parseError(mockSaveVisit(4, SAVE([{ partId: 900, quantity: 1, source: 'STOCK' }]))).status).toBe(404)
    expect(parseError(mockSaveVisit(4, SAVE([{ partId: 2, quantity: 1.5, source: 'STOCK' }]))).fieldErrors).toEqual([
      { field: 'parts[0].quantity', reason: '0 이상의 정수로 입력해 주세요.' },
    ])
    expect(parseError(mockSaveVisit(4, SAVE([{ partId: 13, quantity: 1, source: 'EXTERNAL' }]))).fieldErrors).toEqual([
      { field: 'parts[0].partId', reason: '사용 안 함 부품은 새로 쓸 수 없습니다.' },
    ])
    const short = parseError(mockSaveVisit(4, SAVE([{ partId: 9, quantity: 3, source: 'STOCK' }, { partId: 4, quantity: 1, source: 'STOCK' }])))
    expect([short.status, short.code, short.details]).toEqual([409, 'INSUFFICIENT_STOCK', { partId: 4, available: 0 }]) // partId 오름차순 첫 부족
    // 외부 구매·고객 지참은 재고와 무관
    expect(mockSaveVisit(4, SAVE([{ partId: 4, quantity: 5, source: 'EXTERNAL' }])).status).toBe(200)
  })

  it('기록 쪽 400이 먼저다(사용 부품 재고 부족이어도 방문일 미래면 방문일)', () => {
    const e = parseError(mockSaveVisit(4, { ...SAVE([{ partId: 4, quantity: 1, source: 'STOCK' }]), visitDate: '2026-12-31' }))
    expect(e.fieldErrors.map((f) => f.field)).toEqual(['visitDate'])
  })
})

describe('visitPartsPermission (84 버튼 — 37 규칙을 방문 단위로)', () => {
  const rec = (over: Partial<VisitRecord> = {}) =>
    ({ type: 'REPLACE', date: '2026-11-24', staff: { staffId: 2, name: '김정비' }, ...over }) as Pick<VisitRecord, 'type' | 'date' | 'staff'>
  const OWNER = { staffId: 1, role: 'OWNER' }
  const MECH = { staffId: 2, role: 'MECHANIC' }

  it('계정을 모르면 비활성, 사장은 늘', () => {
    expect(visitPartsPermission({ records: [rec()] }, null, '2026-11-24')).toEqual({ enabled: false, reason: EDIT_DISABLED_REASON.LOADING })
    expect(visitPartsPermission({ records: [rec()] }, null, '2026-11-24', true).reason).toBe(EDIT_DISABLED_REASON.ME_FAILED)
    expect(visitPartsPermission({ records: [rec({ date: '2020-01-01', staff: { staffId: 9, name: 'x' } })] }, OWNER, '2026-11-24').enabled).toBe(true)
  })

  it('정비사: 기록 중 하나라도 본인 담당 + 가장 늦은 기록일 + 3일까지', () => {
    const mixed = { records: [rec({ date: '2026-11-10' }), rec({ date: '2026-11-21', staff: { staffId: 9, name: '다른' } })] }
    expect(visitPartsPermission(mixed, MECH, '2026-11-24').enabled).toBe(true) // 11-21 + 3 = 11-24
    expect(visitPartsPermission(mixed, MECH, '2026-11-25')).toEqual({ enabled: false, reason: EDIT_DISABLED_REASON.PERIOD_EXPIRED })
    expect(visitPartsPermission({ records: [rec({ staff: { staffId: 9, name: '다른' } })] }, MECH, '2026-11-24')).toEqual({
      enabled: false,
      reason: EDIT_DISABLED_REASON.NOT_ASSIGNEE,
    })
    // 외부 기록은 저장일 기준이라 화면이 기간으로 막지 않는다(서버 403이 최종)
    expect(visitPartsPermission({ records: [rec({ type: 'EXTERNAL', date: '2026-01-01' })] }, MECH, '2026-11-24').enabled).toBe(true)
  })
})
