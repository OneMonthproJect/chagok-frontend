import { beforeEach, describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/api/client'
import { mockGetPart, mockGetVisitParts, mockListMovements, mockReplaceVisitParts, mockSetPartActive, resetInventoryMocks } from './mocks'
import {
  MAX_USAGE_ROWS,
  NO_USAGE_ERRORS,
  USAGE_MSG,
  clearRowError,
  rowFromPart,
  rowsFromUsages,
  toUsageInputs,
  usageFailure,
  validateUsageRows,
  type UsageRow,
} from './partUsageForm'
import { MSG } from './inventoryRules'
import type { Movement, Part, UsageInput, VisitPartsResponse } from './types'

// P2-E4 2단계 (chagok-docs#335 계약 2·3·5장, 2차 계획 7398845126, chagok-backend#255): 사용 부품 줄 규칙과 83·84 Mock.
// Mock 시험은 서버 동작을 정하는 것이 아니라 Mock이 계약·BE와 어긋나지 않는지 본다(실서버 확인은 BE#255 머지 뒤).

type Body<T> = { success: boolean; data: T; error: { code: string; details: unknown; fieldErrors: Array<{ field: string; reason: string }> } | null }
const body = <T>(r: { body: unknown }) => r.body as Body<T>

const SEED_KEY = '5eed0000-0000-4000-8000-000000000015'
const NEW_KEY = '3f1c2b9e-0000-4000-8000-000000000012'
const part = (partId: number) => body<Part>(mockGetPart(partId)).data
const moves = (partId: number) => body<{ items: Movement[] }>(mockListMovements(partId, { size: 50 })).data.items
const put = (parts: unknown, vehicleId = 10, key = SEED_KEY) => mockReplaceVisitParts(vehicleId, key, { parts } as { parts: UsageInput[] })

beforeEach(() => resetInventoryMocks())

describe('사용 부품 줄 규칙 (partUsageForm)', () => {
  const row = (over: Partial<UsageRow> = {}): UsageRow => ({
    partId: 2, partNo: 'FLT-OIL-01', name: '오일필터', unit: 'EA', quantity: '1', source: 'STOCK', currentQuantity: 13, stockStatus: 'OK', ...over,
  })

  it('75에서 고른 부품 → 정비소 재고 1, 83 줄 → 현재고 모름', () => {
    expect(rowFromPart(part(1))).toMatchObject({ partId: 1, unit: 'L', quantity: '1', source: 'STOCK', currentQuantity: 50.5, stockStatus: 'OK' })
    expect(rowsFromUsages([{ partId: 1, partNo: 'OIL-5W30', name: '엔진오일', unit: 'L', quantity: 4.5, source: 'EXTERNAL' }])).toEqual([
      { partId: 1, partNo: 'OIL-5W30', name: '엔진오일', unit: 'L', quantity: '4.5', source: 'EXTERNAL', currentQuantity: null, stockStatus: null },
    ])
  })

  it('화면 검사: 0보다 큼·EA 정수·L 소수 둘째 자리·상한, 20개 초과는 목록 오류. 본문은 JSON 숫자', () => {
    const errors = validateUsageRows([row({ quantity: '0' }), row({ partId: 3, quantity: '1.5' }), row({ partId: 1, unit: 'L', quantity: '3.25' })])
    expect(errors.rows).toEqual({ 2: { quantity: MSG.POSITIVE }, 3: { quantity: MSG.EA_FORMAT } })
    const many = Array.from({ length: MAX_USAGE_ROWS + 1 }, (_, i) => row({ partId: i + 1 }))
    expect(validateUsageRows(many).list).toBe(USAGE_MSG.TOO_MANY_ROWS)
    expect(validateUsageRows(many.slice(1)).list).toBeNull()
    expect(toUsageInputs([row({ quantity: ' 2 ' }), row({ partId: 1, unit: 'L', quantity: '3.5', source: 'CUSTOMER' })])).toEqual([
      { partId: 2, quantity: 2, source: 'STOCK' },
      { partId: 1, quantity: 3.5, source: 'CUSTOMER' },
    ])
  })

  it('실패 나누기: 409 재고 부족은 details.partId 줄, parts[i].*는 보낸 순서의 줄, parts는 목록, 나머지는 rest', () => {
    const sent = [row({ partId: 1, unit: 'L' }), row({ partId: 2 })]
    const short = usageFailure(new ApiError(409, 'INSUFFICIENT_STOCK', '재고가 부족합니다.', [], { partId: 1, available: 2.5 }), sent)
    expect(short).toEqual({ errors: { rows: { 1: { quantity: '현재고 2.5L보다 많습니다.' } }, list: null }, rest: [], handled: true })

    const bad = usageFailure(
      new ApiError(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [
        { field: 'parts[1].partId', reason: USAGE_MSG.INACTIVE },
        { field: 'parts[0].quantity', reason: MSG.L_FORMAT },
        { field: 'parts', reason: USAGE_MSG.OVER_MAX },
        { field: 'mileage', reason: '범위' },
      ]),
      sent,
    )
    expect(bad.errors).toEqual({ rows: { 2: { partId: USAGE_MSG.INACTIVE }, 1: { quantity: MSG.L_FORMAT } }, list: USAGE_MSG.OVER_MAX })
    expect(bad.rest).toEqual([{ field: 'mileage', reason: '범위' }])
    expect(bad.handled).toBe(true)

    const other = usageFailure(new ApiError(403, 'FORBIDDEN', '권한이 없습니다.'), sent)
    expect(other).toEqual({ errors: NO_USAGE_ERRORS, rest: [], handled: false })
    expect(clearRowError(bad.errors, 2)).toEqual({ rows: { 1: { quantity: MSG.L_FORMAT } }, list: null })
  })
})

describe('Mock 83·84 (계약 2·3장, BE PartUsageService와 같은 순서)', () => {
  it('83: 시드 방문은 partId 오름차순 Usage, 처음 보는 방문은 빈 배열', () => {
    const seed = body<VisitPartsResponse>(mockGetVisitParts(10, SEED_KEY)).data
    expect(seed).toEqual({
      visitKey: SEED_KEY,
      parts: [
        { partId: 1, partNo: 'OIL-5W30', name: '엔진오일 5W-30', unit: 'L', quantity: 4, source: 'STOCK' },
        { partId: 2, partNo: 'FLT-OIL-01', name: '오일필터', unit: 'EA', quantity: 1, source: 'STOCK' },
        { partId: 8, partNo: 'WPR-600', name: '와이퍼 블레이드 600mm', unit: 'EA', quantity: 2, source: 'CUSTOMER' },
      ],
    })
    expect(body<VisitPartsResponse>(mockGetVisitParts(4, NEW_KEY)).data).toEqual({ visitKey: NEW_KEY, parts: [] })
  })

  it('83·84: visitKey 형식 400 → B 정비소 차량 404 → 다른 차량의 방문 404 (격리)', () => {
    expect(body(mockGetVisitParts(10, 'abc')).error).toMatchObject({ code: 'INVALID_INPUT', fieldErrors: [{ field: 'visitKey', reason: USAGE_MSG.VISIT_KEY }] })
    expect(mockGetVisitParts(12, SEED_KEY).status).toBe(404)
    expect(mockGetVisitParts(4, SEED_KEY).status).toBe(404)
    expect(put([], 12).status).toBe(404)
    expect(put([], 4).status).toBe(404)
  })

  it('84: 출처·수량·중복 형식 400이 차량·방문 404보다 먼저 (계약 4장·08 0.1, BE#255 f1369ec)', () => {
    const bad = [{ partId: 1, quantity: 1, source: 'BAD' }]
    expect(body(put(bad, 12)).error).toMatchObject({ code: 'INVALID_INPUT', fieldErrors: [{ field: 'parts[0].source', reason: USAGE_MSG.SOURCE }] })
    expect(put(bad, 4).status).toBe(400)
    // visitKey 형식은 그보다 먼저
    expect(body(put(bad, 12, 'abc')).error?.fieldErrors).toEqual([{ field: 'visitKey', reason: USAGE_MSG.VISIT_KEY }])
  })

  it('84: 이전 목록과 비교해 정비소 재고 차이만 MAINTENANCE_CORRECTION, version은 그대로, 같은 요청 두 번은 차이 0', () => {
    const before1 = part(1)
    const before2 = part(2)
    const sent = [
      { partId: 1, quantity: 5.5, source: 'STOCK' }, // 4 → 5.5: 1.5L 더 씀
      { partId: 2, quantity: 1, source: 'EXTERNAL' }, // 재고 1 → 외부: 1개 되돌림
      { partId: 8, quantity: 2, source: 'CUSTOMER' }, // 그대로(재고 무관)
    ]
    const r = put(sent)
    expect(r.status).toBe(200)
    expect(body<VisitPartsResponse>(r).data.parts.map((u) => [u.partId, u.quantity, u.source])).toEqual([[1, 5.5, 'STOCK'], [2, 1, 'EXTERNAL'], [8, 2, 'CUSTOMER']])
    expect(part(1)).toMatchObject({ currentQuantity: before1.currentQuantity - 1.5, version: before1.version })
    expect(part(2)).toMatchObject({ currentQuantity: before2.currentQuantity + 1, version: before2.version, lastUsedAt: before2.lastUsedAt })
    expect(part(1).lastUsedAt! > before1.lastUsedAt!).toBe(true) // 더 썼으니 마지막 사용이 지금으로(되돌린 부품 2는 그대로)
    const last1 = moves(1)[0]
    expect(last1).toMatchObject({ type: 'MAINTENANCE_CORRECTION', delta: -1.5, vehicleId: 10, plateNumber: '55차0010', visitKey: SEED_KEY })
    expect(moves(2)[0]).toMatchObject({ type: 'MAINTENANCE_CORRECTION', delta: 1 })
    expect(moves(8).some((m) => m.type.startsWith('MAINTENANCE'))).toBe(false)

    const count = moves(1).length
    expect(put(sent).status).toBe(200)
    expect(moves(1)).toHaveLength(count) // 두 번째는 차이 0 — 중복 차감 없음
    expect(body<VisitPartsResponse>(mockGetVisitParts(10, SEED_KEY)).data.parts).toHaveLength(3)
  })

  it('84 빈 목록: 사용 부품을 지우고 정비소 재고분은 모두 되돌린다', () => {
    const q1 = part(1).currentQuantity
    expect(put([]).status).toBe(200)
    expect(part(1).currentQuantity).toBe(q1 + 4)
    expect(body<VisitPartsResponse>(mockGetVisitParts(10, SEED_KEY)).data.parts).toEqual([])
  })

  it('84 재고 부족: 409 INSUFFICIENT_STOCK + details { partId, available }, 아무것도 바뀌지 않는다(전부 아니면 없음)', () => {
    const q1 = part(1).currentQuantity
    // 부품 1은 되돌림(괜찮음), 부품 4(에어컨 필터, 현재고 0)는 부족
    const r = put([{ partId: 1, quantity: 1, source: 'STOCK' }, { partId: 4, quantity: 1, source: 'STOCK' }])
    expect(r.status).toBe(409)
    expect(body(r).error).toMatchObject({ code: 'INSUFFICIENT_STOCK', details: { partId: 4, available: 0 } })
    expect(part(1).currentQuantity).toBe(q1)
    expect(body<VisitPartsResponse>(mockGetVisitParts(10, SEED_KEY)).data.parts).toHaveLength(3)
  })

  it('84 형식: 본문 칸 필수·20개 → 출처·수량·같은 partId(모아서) → 404 → EA 정수 → 사용 안 함', () => {
    expect(body(mockReplaceVisitParts(10, SEED_KEY, {} as never)).error?.fieldErrors).toEqual([{ field: 'parts', reason: USAGE_MSG.REQUIRED }])
    expect(body(put([{ partId: 1 }])).error?.fieldErrors).toEqual([
      { field: 'parts[0].quantity', reason: USAGE_MSG.REQUIRED },
      { field: 'parts[0].source', reason: USAGE_MSG.REQUIRED },
    ])
    expect(body(put(Array.from({ length: 21 }, (_, i) => ({ partId: i + 1, quantity: 1, source: 'STOCK' })))).error?.fieldErrors).toEqual([
      { field: 'parts', reason: USAGE_MSG.TOO_MANY_ROWS },
    ])
    expect(body(put([{ partId: 1, quantity: 0, source: 'BOX' }, { partId: 1, quantity: 1, source: 'STOCK' }])).error?.fieldErrors).toEqual([
      { field: 'parts[0].source', reason: USAGE_MSG.SOURCE },
      { field: 'parts[0].quantity', reason: MSG.POSITIVE },
      { field: 'parts[1].partId', reason: USAGE_MSG.DUPLICATE },
    ])
    expect(put([{ partId: 900, quantity: 1, source: 'STOCK' }]).status).toBe(404)
    expect(body(put([{ partId: 2, quantity: 1.5, source: 'STOCK' }])).error?.fieldErrors).toEqual([{ field: 'parts[0].quantity', reason: MSG.EA_FORMAT }])
    expect(body(put([{ partId: 13, quantity: 1, source: 'EXTERNAL' }])).error?.fieldErrors).toEqual([{ field: 'parts[0].partId', reason: USAGE_MSG.INACTIVE }])
  })

  it('84 사용 안 함 부품: 이미 남은 줄을 그대로 두거나 빼는 것은 통과, 수량을 바꾸면 400', () => {
    const p8 = part(8)
    expect(mockSetPartActive(8, false, { version: p8.version }).status).toBe(200)
    const keep = [{ partId: 1, quantity: 4, source: 'STOCK' }, { partId: 2, quantity: 1, source: 'STOCK' }, { partId: 8, quantity: 2, source: 'CUSTOMER' }]
    expect(put(keep).status).toBe(200)
    expect(put(keep.slice(0, 2)).status).toBe(200) // 뺌
    expect(body(put([...keep.slice(0, 2), { partId: 8, quantity: 3, source: 'CUSTOMER' }])).error?.fieldErrors).toEqual([
      { field: 'parts[2].partId', reason: USAGE_MSG.INACTIVE },
    ])
  })
})
