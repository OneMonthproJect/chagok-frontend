import { beforeEach, describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/api/client'
import { partListQuery } from './api'
import { MSG, formatDelta, formatQuantity, inventoryFailure, latestPart, parseQuantity, textError } from './inventoryRules'
import {
  mockCreateMovement,
  mockCreatePart,
  mockGetPart,
  mockListMovements,
  mockListParts,
  mockSetPartActive,
  mockUpdatePart,
  resetInventoryMocks,
} from './mocks'
import { initialValues, partCreateBody, partFieldError, partUpdateBody } from './partForm'
import type { Movement, Part, PartListResponse } from './types'

// P2-E4 재고 1단계 (계약 chagok-docs#335 issuecomment-7396500191). 칸 규칙·표시·폼 본문, Mock이 계약대로 움직이는지.
// Mock 시험은 서버 동작을 정하는 것이 아니라 Mock이 계약과 어긋나지 않는지 본다(실서버 확인은 BE#235 뒤).

type Body<T> = { success: boolean; data: T; error: { code: string; details: unknown; fieldErrors: Array<{ field: string; reason: string }> } | null }
const body = <T>(r: { body: unknown }) => r.body as Body<T>

beforeEach(() => resetInventoryMocks())

describe('칸 규칙·표시', () => {
  it('EA는 정수만, L은 소수 둘째 자리까지, 0 ~ 99,999.99', () => {
    expect(parseQuantity('12', 'EA')).toEqual({ value: 12 })
    expect(parseQuantity('1.5', 'EA').error).toBe(MSG.EA_FORMAT)
    expect(parseQuantity('3.25', 'L')).toEqual({ value: 3.25 })
    expect(parseQuantity('3.255', 'L').error).toBe(MSG.L_FORMAT)
    expect(parseQuantity('-1', 'EA').error).toBe(MSG.EA_FORMAT)
    expect(parseQuantity('100000', 'EA').error).toBe(MSG.TOO_MANY)
    expect(parseQuantity('', 'L').error).toBe(MSG.REQUIRED)
    expect(parseQuantity('0', 'EA', { positive: true }).error).toBe(MSG.POSITIVE)
    expect(parseQuantity('0', 'EA')).toEqual({ value: 0 })
  })

  it('수량은 늘 단위와 함께, 증감은 부호와 함께', () => {
    expect(formatQuantity(1200, 'EA')).toBe('1,200개')
    expect(formatQuantity(3.5, 'L')).toBe('3.5L')
    expect(formatDelta(-2.5, 'L')).toBe('−2.5L')
    expect(formatDelta(5, 'EA')).toBe('+5개')
  })

  it('품번·이름은 필수, 길이 상한', () => {
    expect(textError('partNo', '  ')).toBe(MSG.REQUIRED)
    expect(textError('manufacturer', '')).toBeUndefined()
    expect(textError('name', 'a'.repeat(51))).toBe(MSG.tooLong(50))
    expect(textError('spec', 'a'.repeat(100))).toBeUndefined()
  })

  it('실패 나누기: 품번 중복 → 품번 칸, 재고 부족 → 수량 칸(현재고), 칸 오류 → 그 칸, 동시 수정 → 공통 안내', () => {
    expect(inventoryFailure(new ApiError(409, 'CONFLICT', 'x'), ['partNo']).fieldErrors).toEqual({ partNo: MSG.PART_NO_TAKEN })
    const short = new ApiError(409, 'INSUFFICIENT_STOCK', '현재고가 부족합니다.', [], { partId: 1, available: 3 })
    expect(inventoryFailure(short, ['quantity'], 'EA').fieldErrors).toEqual({ quantity: '현재고 3개보다 많습니다.' })
    const bad = new ApiError(400, 'INVALID_INPUT', 'x', [{ field: 'name', reason: '이름 오류' }])
    expect(inventoryFailure(bad, ['name']).fieldErrors).toEqual({ name: '이름 오류' })
    const stale = new ApiError(409, 'CONCURRENT_MODIFICATION', '먼저 바뀜')
    expect(inventoryFailure(stale, ['name'])).toEqual({ fieldErrors: {}, notice: stale })
  })

  it('75 쿼리: 기본값은 빼고, 검색어는 앞뒤 공백을 자른다', () => {
    expect(partListQuery({})).toBe('')
    expect(partListQuery({ q: '  필터 ', stock: 'LOW', active: true, page: 0, size: 10 })).toBe('?q=%ED%95%84%ED%84%B0&stock=LOW&size=10')
    expect(partListQuery({ active: false, page: 2 })).toBe('?active=false&page=2')
    expect(partListQuery({ category: 'FILTER', stock: 'OUT' })).toBe('?category=FILTER&stock=OUT')
    // 음수 쪽은 빼지 않고 보내 서버가 400으로 답한다(08 0.1, Mock과 같은 동작)
    expect(partListQuery({ page: -1 })).toBe('?page=-1')
  })
})

describe('부품 폼 본문', () => {
  const part = (): Part => body<Part>(mockGetPart(1)).data

  it('등록 본문: 빈 선택 칸은 null, 수량은 숫자', () => {
    const values = { ...initialValues(null), partNo: ' P-1 ', name: '오일필터', unit: 'EA' as const, initialQuantity: '5', safetyQuantity: '2', spec: '  ' }
    expect(partCreateBody(values)).toEqual({
      partNo: 'P-1', name: '오일필터', category: 'ETC', manufacturer: null, spec: null, unit: 'EA',
      initialQuantity: 5, safetyQuantity: 2, location: null, supplierName: null,
    })
  })

  it('수정 본문: 바뀐 칸만 + version, 바뀐 것이 없으면 null. 수정 때는 최초 재고 칸을 검사하지 않는다', () => {
    const p = part()
    const values = initialValues(p)
    expect(partUpdateBody(p, values)).toBeNull()
    expect(partUpdateBody(p, { ...values, location: 'Z-9', safetyQuantity: '25' })).toEqual({ location: 'Z-9', safetyQuantity: 25, version: p.version })
    expect(partUpdateBody(p, { ...values, spec: '' })).toEqual({ spec: '', version: p.version }) // "" = 비움, null = 그대로 (확정 8)
    expect(partUpdateBody(p, { ...values, category: 'ETC' })).toEqual({ category: 'ETC', version: p.version })
    expect(partFieldError('initialQuantity', values, true)).toBeUndefined()
  })
})

describe('Mock 75~82 (계약대로)', () => {
  it('75: 활성만 이름순, 쪽 나누기, 다른 정비소 부품은 나오지 않는다', () => {
    const page0 = body<PartListResponse>(mockListParts({ size: 10 })).data
    expect(page0.totalElements).toBe(12)
    expect(page0.totalPages).toBe(2)
    expect(page0.items).toHaveLength(10)
    const names = page0.items.map((p) => p.name)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'ko')))
    expect(page0.items.some((p) => p.partId === 900)).toBe(false)
    const inactive = body<PartListResponse>(mockListParts({ active: false })).data
    expect(inactive.items.map((p) => p.partNo)).toEqual(['FLT-AIR-OLD'])
  })

  it('75: 재고 상태 필터·검색(품번·이름·제조사, 대소문자 무시)', () => {
    const out = body<PartListResponse>(mockListParts({ stock: 'OUT' })).data.items
    expect(out.map((p) => p.name)).toEqual(['에어컨 필터'])
    expect(out.every((p) => p.stockStatus === 'OUT' && p.currentQuantity === 0)).toBe(true)
    const low = body<PartListResponse>(mockListParts({ stock: 'LOW' })).data.items
    expect(low.every((p) => p.currentQuantity > 0 && p.currentQuantity <= p.safetyQuantity)).toBe(true)
    expect(body<PartListResponse>(mockListParts({ q: 'ngk' })).data.items.map((p) => p.partNo)).toEqual(['SPK-IR'])
    expect(body<PartListResponse>(mockListParts({ q: 'brk-pad' })).data.totalElements).toBe(2)
  })

  it('75: 분류(정해진 목록) 필터 — 그 분류만, 다른 조건과 함께 걸린다', () => {
    const filters = body<PartListResponse>(mockListParts({ category: 'FILTER' })).data.items
    expect(filters.map((p) => p.partNo).sort()).toEqual(['FLT-AIR-01', 'FLT-CAB-01', 'FLT-OIL-01'])
    expect(body<PartListResponse>(mockListParts({ category: 'FILTER', stock: 'OUT' })).data.items.map((p) => p.partNo)).toEqual(['FLT-CAB-01'])
    expect(body<PartListResponse>(mockListParts({ category: 'TIRE' })).data.totalElements).toBe(0)
  })

  it('77·78: 목록 밖 분류는 400 그 칸, 분류를 바꿀 수 있다', () => {
    const bad = mockCreatePart({ partNo: 'C-1', name: 'x', category: '필터' as never, unit: 'EA', initialQuantity: 1, safetyQuantity: 0 })
    expect(body(bad).error?.fieldErrors).toEqual([{ field: 'category', reason: '분류를 골라 주세요.' }])
    expect(mockUpdatePart(1, { category: 'oil' as never, version: 0 }).status).toBe(400)
    expect(body<Part>(mockUpdatePart(1, { category: 'ETC', version: 0 })).data.category).toBe('ETC')
  })

  it('현재고는 이력의 마지막 후 수량과 같고, 이력마다 후 = 전 + 증감', () => {
    for (const part of body<PartListResponse>(mockListParts({ size: 50 })).data.items) {
      const moves = body<{ items: Movement[] }>(mockListMovements(part.partId, { size: 50 })).data.items
      expect(moves[0].afterQuantity).toBe(part.currentQuantity)
      for (const m of moves) expect(Math.round((m.beforeQuantity + m.delta) * 100) / 100).toBe(m.afterQuantity)
    }
  })

  it('격리: 다른 정비소 partId(900)는 76·78·79·81·82 모두 404', () => {
    expect(mockGetPart(900).status).toBe(404)
    expect(mockUpdatePart(900, { name: 'x', version: 0 }).status).toBe(404)
    expect(mockSetPartActive(900, false, { version: 0 }).status).toBe(404)
    expect(mockCreateMovement(900, { type: 'PURCHASE_IN', quantity: 1, version: 0 }).status).toBe(404)
    expect(mockListMovements(900).status).toBe(404)
  })

  it('08 0.1 순서: 형식(400)이 소유(404)보다 먼저 — version이 숫자가 아니거나, 단위와 무관한 수량 오류(음수·상한)면 없는 partId여도 400', () => {
    const noVersion = { version: 'x' } as never
    expect(mockSetPartActive(900, false, noVersion).status).toBe(400)
    expect(mockSetPartActive(1, false, noVersion).status).toBe(400)
    expect(body(mockSetPartActive(1, false, noVersion)).error?.fieldErrors).toEqual([])
    expect(mockUpdatePart(900, { name: 'x', version: 'x' } as never).status).toBe(400)
    expect(mockCreateMovement(900, { type: 'PURCHASE_IN', quantity: 1, version: 'x' } as never).status).toBe(400)
    expect(mockUpdatePart(900, { safetyQuantity: -1, version: 0 }).status).toBe(400)
    expect(mockCreateMovement(900, { type: 'PURCHASE_IN', quantity: 100_000, version: 0 }).status).toBe(400)
    // 정수 여부는 단위를 알아야 하므로 없는 부품이면 404
    expect(mockCreateMovement(900, { type: 'PURCHASE_IN', quantity: 1.5, version: 0 }).status).toBe(404)
  })

  it('77: 품번 중복(대소문자 무시) 409 CONFLICT, 성공하면 최초 재고 이력 하나', () => {
    const dup = mockCreatePart({ partNo: 'oil-5w30', name: 'x', category: 'OIL', unit: 'L', initialQuantity: 1, safetyQuantity: 0 })
    expect(dup.status).toBe(409)
    expect(body(dup).error?.code).toBe('CONFLICT')
    const created = body<Part>(mockCreatePart({ partNo: 'NEW-1', name: '새 부품', category: 'ETC', unit: 'EA', initialQuantity: 3, safetyQuantity: 5 })).data
    expect(created.stockStatus).toBe('LOW')
    const moves = body<{ items: Movement[] }>(mockListMovements(created.partId)).data.items
    expect(moves.map((m) => [m.type, m.beforeQuantity, m.afterQuantity])).toEqual([['INITIAL', 0, 3]])
  })

  it('77: EA 소수·L 셋째 자리는 400 그 칸', () => {
    const r = mockCreatePart({ partNo: 'X', name: 'x', category: 'ETC', unit: 'EA', initialQuantity: 1.5, safetyQuantity: 0 })
    expect(r.status).toBe(400)
    expect(body(r).error?.fieldErrors).toEqual([{ field: 'initialQuantity', reason: MSG.EA_FORMAT }])
  })

  it('(2단계) 시드의 정비 사용 이동은 방문 한 건(55차0010)의 정비소 재고분뿐 — 그 밖 이동은 차량·방문 값이 null, lastUsedAt은 그 부품만', () => {
    const parts = body<PartListResponse>(mockListParts({ size: 50 })).data.items
    expect(parts.filter((p) => p.lastUsedAt !== null).map((p) => p.partNo).sort()).toEqual(['FLT-OIL-01', 'OIL-5W30'])
    for (const p of parts) {
      const moves = body<{ items: Movement[] }>(mockListMovements(p.partId, {})).data.items
      for (const m of moves) {
        if (m.type.startsWith('MAINTENANCE')) {
          expect([m.vehicleId, m.plateNumber, m.visitKey]).toEqual([10, '55차0010', '5eed0000-0000-4000-8000-000000000015'])
        } else {
          expect([m.vehicleId, m.plateNumber, m.visitKey]).toEqual([null, null, null])
        }
      }
    }
  })

  it('77: 단위가 틀려도 수량 칸은 서버처럼 단위와 무관한 규칙으로 함께 검사한다(칸 오류를 모아 한 번에)', () => {
    const r = mockCreatePart({ partNo: 'X', name: 'x', category: 'ETC', unit: 'BOX' as never, initialQuantity: -1, safetyQuantity: 0 })
    expect(body(r).error?.fieldErrors.map((e) => e.field)).toEqual(['unit', 'initialQuantity'])
  })

  it('78: 단위·최초 재고는 다른 칸 오류와 함께 모아 400, null은 보내지 않은 것', () => {
    const r = mockUpdatePart(1, { version: 0, unit: 'EA', initialQuantity: 3, name: ' ' } as never)
    expect(body(r).error?.fieldErrors.map((e) => e.field)).toEqual(['unit', 'initialQuantity', 'name'])
    const nulls = mockUpdatePart(1, { version: 0, unit: null, initialQuantity: null, name: '새 이름' } as never)
    expect(body<Part>(nulls).data.name).toBe('새 이름')
  })

  it('78: 바꿀 칸이 없으면(version만) 400 body, 같은 값이면 200이고 version이 오르지 않는다 (chagok-docs#352 ❓1)', () => {
    const before = body<Part>(mockGetPart(1)).data
    const empty = mockUpdatePart(1, { version: before.version })
    expect(empty.status).toBe(400)
    expect(body(empty).error?.fieldErrors).toEqual([{ field: 'body', reason: '바꿀 값을 하나 이상 보내야 합니다.' }])
    expect(body(mockUpdatePart(1, { name: null, version: before.version } as never)).error?.fieldErrors?.[0]?.field).toBe('body')
    expect(body<Part>(mockUpdatePart(1, { name: before.name, version: before.version })).data.version).toBe(before.version)
    expect(body<Part>(mockUpdatePart(1, { name: '바뀐 이름', version: before.version })).data.version).toBe(before.version + 1)
  })

  it('78: version이 다르면 409 CONCURRENT_MODIFICATION, 단위는 바꿀 수 없다', () => {
    expect(body(mockUpdatePart(1, { name: '새 이름', version: 5 })).error?.code).toBe('CONCURRENT_MODIFICATION')
    const unit = mockUpdatePart(1, { version: 0, unit: 'EA' } as never)
    expect(unit.status).toBe(400)
    const saved = body<Part>(mockUpdatePart(1, { safetyQuantity: 60, version: 0 })).data
    expect(saved.version).toBe(1)
    expect(saved.stockStatus).toBe('LOW')
  })

  it('81: 현재고보다 많이 빼면 409 INSUFFICIENT_STOCK(available), 수량·이력은 그대로', () => {
    const part = body<Part>(mockGetPart(5)).data // 브레이크 패드(앞) 8개
    const r = mockCreateMovement(5, { type: 'DISPOSE', quantity: 9, version: part.version })
    expect(r.status).toBe(409)
    expect(body(r).error).toMatchObject({ code: 'INSUFFICIENT_STOCK', details: { partId: 5, available: 8 } })
    expect(body<Part>(mockGetPart(5)).data.currentQuantity).toBe(8)
    expect(body<{ totalElements: number }>(mockListMovements(5)).data.totalElements).toBe(1)
  })

  it('81: 입고는 늘리고, 실사 조정은 센 수량으로 맞추며 차이를 증감으로 남긴다', () => {
    const p = body<Part>(mockGetPart(5)).data
    const inbound = body<{ part: Part; movement: Movement }>(mockCreateMovement(5, { type: 'PURCHASE_IN', quantity: 2, version: p.version })).data
    expect(inbound.movement).toMatchObject({ type: 'PURCHASE_IN', delta: 2, beforeQuantity: 8, afterQuantity: 10 })
    const counted = body<{ part: Part; movement: Movement }>(mockCreateMovement(5, { type: 'STOCKTAKE', quantity: 7, version: inbound.part.version })).data
    expect(counted.movement).toMatchObject({ type: 'STOCKTAKE', delta: -3, beforeQuantity: 10, afterQuantity: 7 })
    expect(counted.part.currentQuantity).toBe(7)
  })

  it('81: 같은 version으로 두 번 보내면 두 번째는 409(중복 반영 없음), 0 수량·정비 사용 유형은 400', () => {
    const p = body<Part>(mockGetPart(5)).data
    expect(mockCreateMovement(5, { type: 'DISPOSE', quantity: 1, version: p.version }).status).toBe(200)
    expect(body(mockCreateMovement(5, { type: 'DISPOSE', quantity: 1, version: p.version })).error?.code).toBe('CONCURRENT_MODIFICATION')
    expect(mockCreateMovement(5, { type: 'PURCHASE_IN', quantity: 0, version: p.version + 1 }).status).toBe(400)
    expect(mockCreateMovement(5, { type: 'MAINTENANCE_OUT' as never, quantity: 1, version: p.version + 1 }).status).toBe(400)
  })

  it('79·80: 사용 안 함이면 들이는 입출고는 409·줄이는 쪽은 됨(확정값 5), 다시 쓰면 풀린다. 같은 상태로 다시 보내면 409', () => {
    const p = body<Part>(mockSetPartActive(5, false, { version: 0 })).data
    expect(p.active).toBe(false)
    expect(body(mockCreateMovement(5, { type: 'PURCHASE_IN', quantity: 1, version: p.version })).error?.code).toBe('INVALID_STATUS_TRANSITION')
    expect(body(mockSetPartActive(5, false, { version: p.version })).error?.code).toBe('INVALID_STATUS_TRANSITION')
    // 확정값 5: 줄이는 쪽(남은 재고 정리)은 된다
    const cleared = body<{ part: Part; movement: Movement }>(mockCreateMovement(5, { type: 'DISPOSE', quantity: 8, version: p.version })).data
    expect(cleared.part.currentQuantity).toBe(0)
    const back = body<Part>(mockSetPartActive(5, true, { version: cleared.part.version })).data
    expect(back.active).toBe(true)
  })

  it('81: 입고 뒤 현재고가 99,999.99를 넘으면 400 quantity(확정값 6)', () => {
    const p = body<Part>(mockGetPart(5)).data
    const r = mockCreateMovement(5, { type: 'PURCHASE_IN', quantity: 99_999, version: p.version })
    expect(r.status).toBe(400)
    expect(body(r).error?.fieldErrors).toEqual([{ field: 'quantity', reason: '현재고와 합쳐 99,999.99를 넘을 수 없습니다.' }])
  })

  it('08 0.1: 일시는 서울 기준 시간대 표기 없음, 쪽 크기는 50까지·음수 쪽은 400, 409 문구는 서버와 같다', () => {
    const part = body<Part>(mockGetPart(1)).data
    expect(part.lastInAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
    const moves = body<{ items: Movement[] }>(mockListMovements(1)).data.items
    expect(moves.every((m) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(m.createdAt))).toBe(true)
    expect(body<PartListResponse>(mockListParts({ size: 100 })).data.size).toBe(50)
    expect(mockListParts({ page: -1 }).status).toBe(400)
    expect(mockListMovements(1, { size: 0 }).status).toBe(400)
    expect(body(mockUpdatePart(1, { name: 'x', version: 9 })).error).toMatchObject({ code: 'CONCURRENT_MODIFICATION', message: '다른 직원이 먼저 수정했습니다. 최신 내용을 다시 불러와 주세요.' })
  })

  it('계약 점검 반영: version이 빠지면 400 version 칸(숫자가 아니면 빈 배열), 재고 부족 문구는 서버와 같다', () => {
    expect(body(mockSetPartActive(900, false, {} as never)).error?.fieldErrors).toEqual([{ field: 'version', reason: '필수 입력입니다.' }])
    expect(body(mockUpdatePart(1, { name: 'x' } as never)).error?.fieldErrors).toEqual([{ field: 'version', reason: '필수 입력입니다.' }])
    expect(body(mockCreateMovement(1, { type: 'DISPOSE', quantity: 1 } as never)).error?.fieldErrors).toEqual([{ field: 'version', reason: '필수 입력입니다.' }])
    const p = body<Part>(mockGetPart(5)).data
    expect(body(mockCreateMovement(5, { type: 'DISPOSE', quantity: p.currentQuantity + 1, version: p.version })).error)
      .toMatchObject({ code: 'INSUFFICIENT_STOCK', message: '재고가 부족합니다. 현재고를 확인해 주세요.' })
  })

  it('계약 점검 반영: 78 선택 칸 null은 그대로, ""는 비움(확정 8)', () => {
    const p = body<Part>(mockGetPart(1)).data
    expect(p.manufacturer).not.toBeNull()
    const kept = body<Part>(mockUpdatePart(1, { manufacturer: null, name: '이름만', version: p.version })).data
    expect(kept.manufacturer).toBe(p.manufacturer)
    const cleared = body<Part>(mockUpdatePart(1, { manufacturer: '', version: kept.version })).data
    expect(cleared.manufacturer).toBeNull()
  })

  it('계약 점검 반영: 실사 조정으로 늘어도 마지막 입고는 그대로, 구매 입고만 바꾼다(확정 10)', () => {
    const p = body<Part>(mockGetPart(5)).data
    const counted = body<{ part: Part }>(mockCreateMovement(5, { type: 'STOCKTAKE', quantity: p.currentQuantity + 3, version: p.version })).data.part
    expect(counted.lastInAt).toBe(p.lastInAt)
    const bought = body<{ part: Part; movement: Movement }>(mockCreateMovement(5, { type: 'PURCHASE_IN', quantity: 1, version: counted.version })).data
    expect(bought.part.lastInAt).toBe(bought.movement.createdAt)
  })

  it('계약 점검 반영: 75 목록 밖 분류·재고 상태, 82 날짜 형식·범위·from > to는 400 그 칸, 쪽 문구는 서버와 같다', () => {
    expect(body(mockListParts({ category: 'oil' as never, stock: 'MANY' as never })).error?.fieldErrors)
      .toEqual([{ field: 'category', reason: '분류를 골라 주세요.' }, { field: 'stock', reason: '재고 상태를 골라 주세요.' }])
    expect(body(mockListMovements(1, { from: '2026-13-01' })).error?.fieldErrors).toEqual([{ field: 'from', reason: '형식이 올바르지 않습니다.' }])
    expect(body(mockListMovements(1, { to: '9999-12-31' })).error?.fieldErrors?.[0]?.field).toBe('to')
    expect(body(mockListMovements(1, { from: '2026-12-05', to: '2026-12-01' })).error?.fieldErrors)
      .toEqual([{ field: 'from', reason: '시작일은 종료일보다 늦을 수 없습니다.' }])
    expect(body(mockListParts({ page: -1 })).error?.fieldErrors).toEqual([{ field: 'page', reason: '0 이상이어야 합니다.' }])
  })

  it('82: 최신순', () => {
    const items = body<{ items: Movement[] }>(mockListMovements(1)).data.items
    const times = items.map((m) => m.createdAt)
    expect(times).toEqual([...times].sort().reverse())
  })
})

// #287 m3: 정비 사용 차감은 version을 올리지 않는다. 같은 version이면 다시 읽은 값(더 새로운 현재고)이 이긴다.
describe('latestPart (부품 상세에 보일 값)', () => {
  const base = { partId: 1, version: 3, currentQuantity: 10 } as Part
  it('같은 version이면 다시 읽은 값이 이긴다(저장 응답이 새 현재고를 가리지 않음)', () => {
    const fetched = { ...base, currentQuantity: 2 }
    expect(latestPart(base, fetched, 1)).toBe(fetched)
  })
  it('저장 응답의 version이 더 크면 저장 응답', () => {
    const saved = { ...base, version: 4, currentQuantity: 20 }
    expect(latestPart(saved, base, 1)).toBe(saved)
  })
  it('다시 읽은 값이 아직 없으면 저장 응답, 다른 부품의 저장 응답은 쓰지 않는다', () => {
    expect(latestPart(base, undefined, 1)).toBe(base)
    expect(latestPart(base, undefined, 2)).toBeUndefined()
    expect(latestPart(null, base, 1)).toBe(base)
  })
})
