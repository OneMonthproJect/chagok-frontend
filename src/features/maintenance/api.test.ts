import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, NETWORK_ERROR, parseResponse } from '@/shared/api/client'
import { createItem, getItemStatus, getItems, getRecordRevisions, getVisit, getVisits, itemStatusQuery, saveVisit, updateRecord, visitListQuery } from './api'
import { mockCreateItem, mockGetItemStatus, mockGetItems, mockGetRecordRevisions, mockGetVisit, mockGetVisits, mockSaveVisit, mockUpdateRecord, type ItemStatusPreviewFixture } from './mocks'
import itemStatusPreviewFixture from './mocks/item-status-preview.json'
import itemStatusFixture from './mocks/item-status.json'
import itemsOk from './mocks/items.json'
import visitsFixture from './mocks/visits.json'
import type { ItemStatusResponse, RecordRevisionListResponse, RecordUpdateRequest, RecordUpdateResponse, ServiceItem, Visit, VisitListResponse, VisitSaveRequest, VisitSaveResponse } from './types'

// 08 10~13: 실제 fetch 없이 확인한다 (fetch 대역, customer/api.test.ts와 같은 방식). Mock은 client의 같은 해석(parseResponse)을 거친다.

// fixture가 types.ts(08) 모양과 맞는지 컴파일 때(tsc) 확인한다
const FIXTURES: [Record<string, ItemStatusResponse>, Record<string, Visit[]>, ServiceItem[], ItemStatusPreviewFixture] = [
  itemStatusFixture as Record<string, ItemStatusResponse>,
  visitsFixture as Record<string, Visit[]>,
  itemsOk.data as ServiceItem[],
  itemStatusPreviewFixture as ItemStatusPreviewFixture,
]

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const okBody = (data: unknown) => ({ success: true, data, error: null })

async function caught(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise
  } catch (e) {
    return e as ApiError
  }
  throw new Error('should have thrown')
}

/** Mock 응답을 client와 같은 방식으로 해석 */
function parse<T>(response: { status: number; body: unknown }): T {
  return parseResponse<T>(response.status, response.body)
}

function parseError(response: { status: number; body: unknown }): ApiError {
  try {
    parse(response)
  } catch (e) {
    return e as ApiError
  }
  throw new Error('should have failed')
}

/** 08 12 P0-핵심 요청 예시 */
const SAVE: VisitSaveRequest = {
  visitDate: '2026-11-24',
  mileage: 55000,
  records: [
    { itemId: 1, type: 'REPLACE', memo: null },
    { itemId: 5, type: 'INSPECT', memo: '앞 타이어 마모 확인' },
  ],
}

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('쿼리 문자열 (08 10·11)', () => {
  it('10: mileage가 없으면 빼서 날짜 기준만', () => {
    expect(itemStatusQuery()).toBe('')
    expect(itemStatusQuery(null)).toBe('')
    expect(itemStatusQuery(0)).toBe('?mileage=0')
    expect(itemStatusQuery(55000)).toBe('?mileage=55000')
  })

  it('11: 정하지 않은 쪽은 빼서 서버 기본값(page 0·size 20)', () => {
    expect(visitListQuery()).toBe('')
    expect(visitListQuery({ page: 1, size: 20 })).toBe('?page=1&size=20')
  })
})

describe('API 호출 (08 10~13)', () => {
  it('10 GET /api/vehicles/{id}/item-status 는 data를 그대로 돌려준다', async () => {
    const data = FIXTURES[0]['4']
    fetchMock.mockResolvedValue(jsonResponse(200, okBody(data)))
    await expect(getItemStatus(4)).resolves.toEqual(data)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/vehicles/4/item-status')
    expect(fetchMock.mock.calls[0][1].method).toBe('GET')

    fetchMock.mockResolvedValue(jsonResponse(200, okBody({ ...data, inputMileage: 55000 })))
    await getItemStatus(4, 55000)
    expect(fetchMock.mock.calls[1][0]).toBe('/api/vehicles/4/item-status?mileage=55000')
  })

  it('11 GET /api/vehicles/{id}/visits 에 쪽을 붙인다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, okBody({ items: [], page: 1, size: 20, totalElements: 3, totalPages: 1 })))
    await getVisits(10, { page: 1, size: 20 })
    expect(fetchMock.mock.calls[0][0]).toBe('/api/vehicles/10/visits?page=1&size=20')
  })

  it('12 POST /api/vehicles/{id}/visits 에 08 요청 본문 그대로 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, okBody({ vehicleId: 4, visitKey: 'k', savedCount: 2 })))
    await expect(saveVisit(4, SAVE)).resolves.toEqual({ vehicleId: 4, visitKey: 'k', savedCount: 2 })
    const [path, init] = fetchMock.mock.calls[0]
    expect(path).toBe('/api/vehicles/4/visits')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual(SAVE)
  })

  it('13 GET /api/items 는 배열 data', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, itemsOk))
    await expect(getItems()).resolves.toEqual(itemsOk.data)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/items')
  })

  it('404 NOT_FOUND는 ApiError (남의 차량, X2·X6)', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(404, { success: false, data: null, error: { code: 'NOT_FOUND', message: '찾을 수 없습니다.', fieldErrors: [], details: null } }),
    )
    const error = await caught(getVisits(12))
    expect(error.code).toBe('NOT_FOUND')
    expect(error.status).toBe(404)
  })

  it('12 응답이 없으면 NETWORK_ERROR이고 다시 보내지 않는다 (POL-125)', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const error = await caught(saveVisit(4, SAVE))
    expect(error.code).toBe(NETWORK_ERROR)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('55 GET /api/vehicles/{id}/visits/{visitKey} 는 방문 한 건(11 items[] 한 줄 모양)을 그대로 돌려준다 (P1-보완 03-3)', async () => {
    const visit = FIXTURES[1]['10'][0]
    fetchMock.mockResolvedValue(jsonResponse(200, okBody(visit)))
    await expect(getVisit(10, visit.visitKey)).resolves.toEqual(visit)
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/vehicles/10/visits/${visit.visitKey}`)
    expect(fetchMock.mock.calls[0][1].method).toBe('GET')
  })
})

describe('Mock 55 방문 한 건 (P1-보완 03-3, 서버와 같은 확인 순서)', () => {
  const KEY = '5eed0000-0000-4000-8000-000000000015' // 차량 10의 최신 방문 (08 11 예시)

  it('그 차량의 방문이면 visits.json의 그 방문 그대로 — 11 같은 방문과 같다', () => {
    expect(parse<Visit>(mockGetVisit(10, KEY))).toEqual(parse<VisitListResponse>(mockGetVisits(10)).items[0])
  })

  it('형식 400(visitKey)이 차량 404보다 먼저, 남의 차량·없는 차량 404, 같은 정비소 다른 차량의 방문도 404', () => {
    const bad = parseError(mockGetVisit(12, 'not-a-key'))
    expect([bad.status, bad.code, bad.fieldErrors.map((f) => f.field)]).toEqual([400, 'INVALID_INPUT', ['visitKey']])
    expect(parseError(mockGetVisit(12, KEY)).code).toBe('NOT_FOUND')
    expect(parseError(mockGetVisit(999, KEY)).code).toBe('NOT_FOUND')
    expect(parseError(mockGetVisit(4, KEY)).code).toBe('NOT_FOUND')
    expect(parseError(mockGetVisit(10, '5eed0000-0000-4000-8000-0000000000ff')).code).toBe('NOT_FOUND')
  })
})

describe('Mock (CONVENTIONS 7장, 07 7.2·7.4 시드)', () => {
  it('10 차량 4는 08 예시와 같은 기준 기록이고, 6개 항목 전부 sortOrder 순', () => {
    const data = parse<ItemStatusResponse>(mockGetItemStatus(4))
    expect(data.asOf).toBe('2026-11-24')
    expect(data.inputMileage).toBeNull()
    expect(data.items.map((i) => i.code)).toEqual(['ENGINE_OIL', 'AIR_CLEANER', 'AC_FILTER', 'BRAKE_PAD', 'TIRE', 'BATTERY'])
    expect(data.items[0]).toMatchObject({
      status: 'AHEAD',
      baseRecord: { date: '2026-09-24', mileage: 45000, type: 'REPLACE' },
      nextDueDate: '2027-03-24',
      nextDueMileage: 55000,
    })
    expect(data.items[1]).toEqual({
      itemId: 2, code: 'AIR_CLEANER', name: '에어클리너',
      status: 'UNKNOWN', dueReason: null, baseRecord: null, nextDueDate: null, nextDueMileage: null,
      lastDecline: null, lastCaution: null,
    })
  })

  it('10 꼬리표는 07 7.2 시드 기대 그대로: 11바0006 엔진오일 지난 방문 거절, 33아0008 타이어 지난 점검 주의 (F-CYC-02, 주의 메모는 시드에 없어 08 12 예시 문구)', () => {
    const tagged = Object.keys(FIXTURES[0]).flatMap((id) =>
      parse<ItemStatusResponse>(mockGetItemStatus(Number(id)))
        .items.filter((i) => i.lastDecline || i.lastCaution)
        .map((i) => ({ vehicleId: Number(id), itemId: i.itemId, lastDecline: i.lastDecline, lastCaution: i.lastCaution })),
    )
    expect(tagged).toEqual([
      { vehicleId: 6, itemId: 1, lastDecline: { date: '2026-10-24', memo: null }, lastCaution: null },
      { vehicleId: 8, itemId: 5, lastDecline: null, lastCaution: { date: '2026-09-24', memo: '타이어 트레드 마모 진행, 다음 방문 때 교체 권장' } },
    ])
    // 꼬리표는 상태를 바꾸지 않는다: 11바0006 엔진오일은 기준(교체 D-8M) 그대로 도래, 33아0008 타이어는 임박
    expect(parse<ItemStatusResponse>(mockGetItemStatus(8)).items[4]).toMatchObject({ status: 'SOON' })
  })

  it('10 시드 차량 전체에 미확인·여유·임박·도래가 골고루 있다 (07 7.2 기대)', () => {
    const statuses = new Set(
      Object.keys(FIXTURES[0]).flatMap((id) => parse<ItemStatusResponse>(mockGetItemStatus(Number(id))).items.map((i) => i.status)),
    )
    expect([...statuses].sort()).toEqual(['AHEAD', 'DUE', 'SOON', 'UNKNOWN'])
    // 07 7.2: 11바0006 엔진오일 도래(날짜) · 56다0003 브레이크패드 임박 · 22사0007 에어컨필터 외부 기록 기준 여유
    expect(parse<ItemStatusResponse>(mockGetItemStatus(6)).items[0]).toMatchObject({ status: 'DUE', dueReason: 'DATE' })
    expect(parse<ItemStatusResponse>(mockGetItemStatus(3)).items[3]).toMatchObject({ status: 'SOON', dueReason: null })
    expect(parse<ItemStatusResponse>(mockGetItemStatus(7)).items[2]).toMatchObject({ status: 'AHEAD', baseRecord: { type: 'EXTERNAL' } })
  })

  it('10 mileage는 요청 값 그대로, 범위 밖은 400 + mileage', () => {
    expect(parse<ItemStatusResponse>(mockGetItemStatus(4, 55000)).inputMileage).toBe(55000)
    const error = parseError(mockGetItemStatus(4, -1))
    expect(error.code).toBe('INVALID_INPUT')
    expect(error.fieldErrors.map((f) => f.field)).toEqual(['mileage'])
    expect(parseError(mockGetItemStatus(4, 2_000_001)).code).toBe('INVALID_INPUT')
    expect(parseError(mockGetItemStatus(4, 1.5)).fieldErrors).toEqual([{ field: 'mileage', reason: '형식이 올바르지 않습니다.' }])
    expect(parseError(mockGetItemStatus(12, -1)).code).toBe('INVALID_INPUT') // 서버처럼 mileage 검사가 404보다 먼저
  })

  it('10 저장 전 미리보기: 차량 4 · 55,000은 08 10 JSON 예시 그대로 — 엔진오일 km 도래(T8), 나머지는 날짜 기준과 같다', () => {
    const data = parse<ItemStatusResponse>(mockGetItemStatus(4, 55000))
    const dateOnly = parse<ItemStatusResponse>(mockGetItemStatus(4))
    expect(data.inputMileage).toBe(55000)
    expect(data.items[0]).toEqual({
      itemId: 1, code: 'ENGINE_OIL', name: '엔진오일',
      status: 'DUE', dueReason: 'KM',
      baseRecord: { date: '2026-09-24', mileage: 45000, type: 'REPLACE' },
      nextDueDate: '2027-03-24', nextDueMileage: 55000,
      lastDecline: null, lastCaution: null,
    })
    expect(data.items.slice(1)).toEqual(dateOnly.items.slice(1))
    // LIMIT: Mock은 km 판정을 하지 않는다 — 예시에 없는 값은 날짜 기준 그대로
    expect(parse<ItemStatusResponse>(mockGetItemStatus(4, 60000)).items[0]).toMatchObject({ status: 'AHEAD', dueReason: null })
    expect(parseError(mockGetItemStatus(12, 55000)).code).toBe('NOT_FOUND') // X6
  })

  it('11 차량 10은 08 예시처럼 최신 방문이 먼저, 방문 3회', () => {
    const data = parse<VisitListResponse>(mockGetVisits(10))
    expect(data).toMatchObject({ page: 0, size: 20, totalElements: 3, totalPages: 1 })
    expect(data.items[0]).toEqual({
      visitKey: '5eed0000-0000-4000-8000-000000000015',
      visitDate: '2026-10-24',
      mileage: null,
      staffName: '김정비',
      // 08 11 예시 + P0-나머지 source·inspectResult (#29) + version·edited·staff (#34, Mock은 기록 16을 1회 수정한 모양)
      records: [
        {
          recordId: 16, itemId: 1, itemName: '엔진오일', type: 'REPLACE', date: '2026-10-24', memo: null, source: 'SHOP', inspectResult: null,
          version: 1, edited: true, staff: { staffId: 2, name: '김정비' },
          mileage: null,
        },
      ],
    })
    expect(data.items.map((v) => v.visitDate)).toEqual(['2026-10-24', '2026-08-24', '2023-12-14'])
  })

  it('11 시드처럼 기록 담당은 모두 김정비(mech_a), 메모는 33아0008의 점검 주의 하나만 (07 7.2, 메모 문구는 08 12 예시)', () => {
    const all = Object.keys(FIXTURES[1]).flatMap((id) => parse<VisitListResponse>(mockGetVisits(Number(id))).items)
    expect(new Set(all.map((v) => v.staffName))).toEqual(new Set(['김정비']))
    const records = all.flatMap((v) => v.records)
    expect(records.filter((r) => r.memo !== null).map((r) => r.recordId)).toEqual([11])
  })

  it('11 출처는 외부만 고객 진술, 점검 결과는 점검 기록에만 (08 0.4, 07 3.7)', () => {
    const records = Object.keys(FIXTURES[1]).flatMap((id) => parse<VisitListResponse>(mockGetVisits(Number(id))).items.flatMap((v) => v.records))
    expect(records.every((r) => (r.type === 'EXTERNAL') === (r.source === 'CUSTOMER_STATEMENT'))).toBe(true)
    expect(records.every((r) => r.inspectResult === null || r.type === 'INSPECT')).toBe(true)
    expect(records.find((r) => r.recordId === 11)).toMatchObject({ type: 'INSPECT', inspectResult: 'CAUTION', memo: '타이어 트레드 마모 진행, 다음 방문 때 교체 권장' })
  })

  it('11 visitCount(chagok-docs#317 ⑳): 서버처럼 외부 기록만 있는 방문은 세지 않고 쪽과 무관하다 (차량 7)', () => {
    const first = parse<VisitListResponse>(mockGetVisits(7, { size: 1 }))
    expect(first.totalElements).toBe(2)
    expect(first.visitCount).toBe(1)
    expect(parse<VisitListResponse>(mockGetVisits(7, { page: 1, size: 1 })).visitCount).toBe(1)
  })

  it('11 필터 쿼리(03-2): 값이 있을 때만 itemId·from·to를 붙인다(필터 없으면 지금과 같은 주소)', () => {
    expect(visitListQuery({})).toBe('')
    expect(visitListQuery({ page: 1, size: 20 })).toBe('?page=1&size=20')
    expect(visitListQuery({ itemId: 3, from: '2026-01-01', to: '2026-12-31' })).toBe('?itemId=3&from=2026-01-01&to=2026-12-31')
    expect(visitListQuery({ from: '', to: '2026-06-30' })).toBe('?to=2026-06-30')
  })

  it('11 Mock 필터(03-2): 서버처럼 방문일 기간·항목으로 거르고 건수는 거른 결과, visitCount는 그대로, from>to는 400(from)', () => {
    const all = parse<VisitListResponse>(mockGetVisits(10))
    const firstItem = all.items[0].records[0].itemId
    const byItem = parse<VisitListResponse>(mockGetVisits(10, { itemId: firstItem }))
    expect(byItem.items.every((v) => v.records.every((r) => r.itemId === firstItem))).toBe(true)
    expect(byItem.recordCount).toBe(byItem.items.reduce((n, v) => n + v.records.length, 0))
    expect(byItem.visitCount).toBe(all.visitCount)
    const lastDate = all.items[0].visitDate
    const onlyLast = parse<VisitListResponse>(mockGetVisits(10, { from: lastDate, to: lastDate }))
    expect(onlyLast.items.map((v) => v.visitDate)).toEqual(all.items.filter((v) => v.visitDate === lastDate).map((v) => v.visitDate))
    const bad = mockGetVisits(10, { from: '2026-12-31', to: '2026-01-01' })
    expect(bad.status).toBe(400)
    expect((bad.body as { error: { fieldErrors: { field: string }[] } }).error.fieldErrors[0].field).toBe('from')
  })

  it('11 Mock 검사 순서·형식(03-2, contract-checker 지적): 형식 400 → from>to 400 → 남의 차량 404, 형식 오류 field는 그 쿼리', () => {
    const fieldOf = (r: { body: unknown }) => (r.body as { error: { fieldErrors: { field: string }[] } }).error.fieldErrors[0].field
    // B 정비소 차량 12에도 from>to는 404보다 먼저 400(서버 순서)
    const swapped = mockGetVisits(12, { from: '2026-12-31', to: '2026-01-01' })
    expect(swapped.status).toBe(400)
    expect(fieldOf(swapped)).toBe('from')
    expect(mockGetVisits(12).status).toBe(404)
    expect(fieldOf(mockGetVisits(10, { itemId: 1.5 }))).toBe('itemId')
    expect(fieldOf(mockGetVisits(10, { from: '2026-13-01' }))).toBe('from')
    expect(fieldOf(mockGetVisits(10, { to: '20261231' }))).toBe('to')
    expect(mockGetVisits(10, { from: '2024-02-29', to: '2026-12-31' }).status).toBe(200) // 윤년 날짜는 통과
  })

  it('11 기록이 없는 차량은 items [] (90마0005)', () => {
    expect(parse<VisitListResponse>(mockGetVisits(5))).toEqual({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, visitCount: 0, recordCount: 0 })
  })

  it('11 쪽 나누기: size만큼 자르고, 쪽 오류는 404보다 먼저 400', () => {
    const first = parse<VisitListResponse>(mockGetVisits(10, { page: 0, size: 2 }))
    const second = parse<VisitListResponse>(mockGetVisits(10, { page: 1, size: 2 }))
    expect(first.items).toHaveLength(2)
    expect(first.totalPages).toBe(2)
    expect(second.items.map((v) => v.visitDate)).toEqual(['2023-12-14'])
    // 범위 밖 쪽은 마지막 쪽(P2-E5 규약 chagok-docs#335, 응답 page가 실제 쪽)
    const beyond = parse<VisitListResponse>(mockGetVisits(10, { page: 9, size: 2 }))
    expect(beyond.page).toBe(1)
    expect(beyond.items).toEqual(second.items)
    expect(parse<VisitListResponse>(mockGetVisits(10, { size: 100 })).size).toBe(50)
    expect(parseError(mockGetVisits(12, { page: -1 })).code).toBe('INVALID_INPUT')
  })

  it('격리: B 정비소 차량 12·없는 차량은 10·11·12 모두 404 (07 7.4, X2·X5·X6)', () => {
    expect(parseError(mockGetItemStatus(12)).code).toBe('NOT_FOUND')
    expect(parseError(mockGetVisits(12)).code).toBe('NOT_FOUND')
    expect(parseError(mockSaveVisit(12, SAVE)).code).toBe('NOT_FOUND')
    expect(parseError(mockGetItemStatus(999)).status).toBe(404)
  })

  it('12 저장: 08 응답 모양, savedCount는 기록 수', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-24T03:00:00Z'))
    expect(parse<VisitSaveResponse>(mockSaveVisit(4, SAVE))).toEqual({
      vehicleId: 4,
      visitKey: '3f1c2b9e-0000-4000-8000-000000000012',
      savedCount: 2,
    })
  })

  it('12 형식 오류(400)는 404보다 먼저: 기록 0개 · 방문일 없음', () => {
    const error = parseError(mockSaveVisit(12, { visitDate: '', records: [] }))
    expect(error.code).toBe('INVALID_INPUT')
    expect(error.fieldErrors.map((f) => f.field)).toEqual(['visitDate', 'records'])
  })

  it('12 P0-나머지: 08 12 P0-나머지 예시(외부·거절·점검 결과·담당 지정)를 받는다', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-24T03:00:00Z'))
    const remaining: VisitSaveRequest = {
      visitDate: '2026-11-24',
      mileage: 55000,
      records: [
        { itemId: 1, type: 'REPLACE', memo: null },
        { itemId: 4, type: 'DECLINE', memo: '다음 방문 때 하기로 함' },
        { itemId: 3, type: 'EXTERNAL', externalDate: '2026-10-01', externalMileage: null, memo: '다른 곳에서 교체했다고 함' },
        { itemId: 5, type: 'INSPECT', inspectResult: 'CAUTION', memo: '앞 타이어 마모' },
      ],
    }
    expect(parse<VisitSaveResponse>(mockSaveVisit(4, remaining)).savedCount).toBe(4)
    expect(parse<VisitSaveResponse>(mockSaveVisit(4, { ...remaining, mechanicId: 2 })).savedCount).toBe(4) // #62
  })

  it('12 외부 정비일: 없으면 필수, 미래 불가 / 외부 주행거리 범위 (F-MNT-02, 08 12)', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-24T03:00:00Z'))
    const external = (over: Partial<VisitSaveRequest['records'][number]>): VisitSaveRequest => ({
      visitDate: '2026-11-24',
      records: [{ itemId: 3, type: 'EXTERNAL', memo: null, ...over }],
    })
    expect(parseError(mockSaveVisit(4, external({}))).fieldErrors).toEqual([{ field: 'records[0].externalDate', reason: '필수 입력입니다.' }])
    expect(parseError(mockSaveVisit(4, external({ externalDate: '2026-11-25' }))).fieldErrors[0].field).toBe('records[0].externalDate')
    expect(parseError(mockSaveVisit(4, external({ externalDate: '2026-10-01', externalMileage: 2_000_001 }))).fieldErrors[0].field).toBe(
      'records[0].externalMileage',
    )
    expect(parse<VisitSaveResponse>(mockSaveVisit(4, external({ externalDate: '2026-11-24', externalMileage: 0 }))).savedCount).toBe(1)
  })

  it('12 구분과 맞지 않는 값은 무시하지 않고 400 records[i].<필드> (chagok-docs#176, #106)', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-24T03:00:00Z'))
    const save = (record: Partial<VisitSaveRequest['records'][number]>): VisitSaveRequest => ({
      visitDate: '2026-11-24',
      mileage: 55000,
      records: [{ itemId: 1, type: 'REPLACE', memo: null, ...record }],
    })
    // 교체인데 외부 값·점검 결과를 보냄 → 모두 모아 400
    expect(parseError(mockSaveVisit(4, save({ externalDate: '2026-10-01', externalMileage: 1000, inspectResult: 'GOOD' }))).fieldErrors).toEqual([
      { field: 'records[0].externalDate', reason: '외부 기록일 때만 입력할 수 있습니다.' },
      { field: 'records[0].externalMileage', reason: '외부 기록일 때만 입력할 수 있습니다.' },
      { field: 'records[0].inspectResult', reason: '점검일 때만 입력할 수 있습니다.' },
    ])
    // 점검 결과 값은 GOOD·CAUTION만
    expect(parseError(mockSaveVisit(4, save({ type: 'INSPECT', inspectResult: 'BAD' as never }))).fieldErrors).toEqual([
      { field: 'records[0].inspectResult', reason: 'GOOD 또는 CAUTION만 입력할 수 있습니다.' },
    ])
    // 맞는 구분이면 저장된다
    expect(parse<VisitSaveResponse>(mockSaveVisit(4, save({ type: 'INSPECT', inspectResult: 'GOOD' }))).savedCount).toBe(1)
  })

  it('12 방문일 미래 · 같은 항목 중복 · 쓰지 않는 항목은 400', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-24T03:00:00Z'))
    expect(parseError(mockSaveVisit(4, { ...SAVE, visitDate: '2026-11-25' })).fieldErrors[0].field).toBe('visitDate')
    const duplicate = { ...SAVE, records: [SAVE.records[0], { itemId: 1, type: 'INSPECT' as const, memo: null }] }
    expect(parseError(mockSaveVisit(4, duplicate)).fieldErrors).toEqual([{ field: 'records[1].itemId', reason: '같은 항목을 두 번 넣을 수 없습니다.' }])
    expect(parseError(mockSaveVisit(4, { ...SAVE, records: [{ itemId: 99, type: 'REPLACE', memo: null }] })).fieldErrors[0].field).toBe(
      'records[].itemId',
    )
  })

  it('12 차량에 비어 있는 연식·주행거리는 필수 (D-58, 66카0011)', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-24T03:00:00Z'))
    const error = parseError(mockSaveVisit(11, { ...SAVE, mileage: null }))
    expect(error.fieldErrors.map((f) => f.field)).toEqual(['vehicle.modelYear', 'mileage'])
    expect(parse<VisitSaveResponse>(mockSaveVisit(11, { ...SAVE, vehicle: { modelYear: 2020 } })).savedCount).toBe(2)
  })

  it('12 D-58은 교체·점검이 있을 때만: 거절·외부만이면 66카0011도 연식·주행거리 없이 저장 (08 12)', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-24T03:00:00Z'))
    const body: VisitSaveRequest = {
      visitDate: '2026-11-24',
      mileage: null,
      records: [
        { itemId: 1, type: 'DECLINE', memo: null },
        { itemId: 3, type: 'EXTERNAL', externalDate: '2026-10-01', externalMileage: null, memo: null },
      ],
    }
    expect(parse<VisitSaveResponse>(mockSaveVisit(11, body)).savedCount).toBe(2)
  })

  it('13 항목 6개는 08 예시 그대로', () => {
    const items = parse<ServiceItem[]>(mockGetItems())
    expect(items).toHaveLength(6)
    expect(items[5]).toEqual({ itemId: 6, code: 'BATTERY', name: '배터리', cycleMonths: 36, cycleKm: 60000, active: true, sortOrder: 6 })
  })
})

describe('37·38 정비 기록 수정·수정 이력 (P0-나머지 #34, 08 7.1 37·38)', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('37 PATCH /api/records/{id}, 본문 그대로(08 37 예시), 응답 { recordId, vehicleId, version }', async () => {
    const body: RecordUpdateRequest = { version: 0, mileage: 52000, memo: '합성유 사용', reason: '입력 누락 보완' }
    fetchMock.mockResolvedValue(jsonResponse(200, okBody({ recordId: 16, vehicleId: 4, version: 1 })))
    expect(await updateRecord(16, body)).toEqual<RecordUpdateResponse>({ recordId: 16, vehicleId: 4, version: 1 })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/records/16')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body)).toEqual(body)
  })

  it('37 409·403은 ApiError 코드 그대로(화면이 나눠 처리), 자동 재전송 없음', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(403, { success: false, data: null, error: { code: 'EDIT_PERIOD_EXPIRED', message: '수정할 수 있는 기간이 지났습니다.', fieldErrors: [], details: null } }),
    )
    const error = await caught(updateRecord(16, { version: 0, memo: 'x' }))
    expect(error.code).toBe('EDIT_PERIOD_EXPIRED')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('38 GET /api/records/{id}/revisions (08 38 예시 모양)', async () => {
    const data: RecordRevisionListResponse = {
      items: [
        {
          revisionNo: 1,
          changedAt: '2026-11-25T10:05:00',
          changedBy: { staffId: 1, name: '박사장' },
          reason: '입력 누락 보완',
          changes: [
            { field: 'mileage', before: null, after: 52000 },
            { field: 'memo', before: null, after: '합성유 사용' },
          ],
        },
      ],
    }
    fetchMock.mockResolvedValue(jsonResponse(200, okBody(data)))
    expect(await getRecordRevisions(16)).toEqual(data)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/records/16/revisions')
  })

  describe('Mock 37 — 서버 확인 순서 (08 37)', () => {
    it('형식(400) → 소유(404, X14) → version(409, H4)', () => {
      expect(parseError(mockUpdateRecord(16, { memo: 'x' } as unknown as RecordUpdateRequest)).fieldErrors[0].field).toBe('version')
      expect(parseError(mockUpdateRecord(16, { version: '0', memo: 'x' } as unknown as RecordUpdateRequest)).fieldErrors).toEqual([]) // 숫자 아님은 [] (08 0.2)
      expect(parseError(mockUpdateRecord(16, { version: 1, recordDate: '2999-01-01' })).fieldErrors[0].field).toBe('recordDate')
      expect(parseError(mockUpdateRecord(999, { version: 0, memo: 'x' })).code).toBe('NOT_FOUND')
      expect(parseError(mockUpdateRecord(16, { version: 0, memo: 'x' })).code).toBe('CONCURRENT_MODIFICATION') // 기록 16은 version 1
    })

    it('itemId(X11)·mechanicId(X13) → 점검 결과 짝 → 바뀐 것 없음(H8) → 같은 방문 항목 중복(H7)', () => {
      expect(parseError(mockUpdateRecord(16, { version: 1, itemId: 99 })).fieldErrors[0].field).toBe('itemId')
      expect(parseError(mockUpdateRecord(16, { version: 1, mechanicId: 3 })).fieldErrors[0].field).toBe('mechanicId')
      expect(parseError(mockUpdateRecord(16, { version: 1, inspectResult: 'GOOD' })).fieldErrors[0].field).toBe('inspectResult')
      const unchanged = parseError(mockUpdateRecord(16, { version: 1, itemId: 1, memo: '' }))
      expect(unchanged.fieldErrors[0]).toEqual({ field: 'itemId', reason: '바뀐 항목이 없습니다.' }) // 보낸 필드 중 표 순서로 첫째
      expect(parseError(mockUpdateRecord(16, { version: 1, reason: '사유만' })).fieldErrors[0].field).toBe('recordDate') // 사유는 세지 않음(백엔드와 같음)
      expect(parseError(mockUpdateRecord(14, { version: 0, itemId: 3 })).fieldErrors[0].field).toBe('itemId') // 14·15는 같은 방문
    })

    it('통과하면 { recordId, vehicleId, version + 1 }, 상태는 쌓지 않는다', () => {
      expect(parse(mockUpdateRecord(16, { version: 1, type: 'INSPECT', inspectResult: 'CAUTION' }))).toEqual({ recordId: 16, vehicleId: 10, version: 2 })
      expect(parse<VisitListResponse>(mockGetVisits(10)).items[0].records[0].version).toBe(1)
    })
  })

  it('Mock 38: 기록 16만 이력 1건(visits.json edited와 같음), 다른 기록은 [], 남의 기록은 404', () => {
    expect(parse<RecordRevisionListResponse>(mockGetRecordRevisions(16)).items.map((r) => r.revisionNo)).toEqual([1])
    expect(parse<RecordRevisionListResponse>(mockGetRecordRevisions(1)).items).toEqual([])
    expect(parseError(mockGetRecordRevisions(999)).code).toBe('NOT_FOUND')
    const edited = Object.values(FIXTURES[1]).flat().flatMap((v) => v.records).filter((r) => r.edited)
    expect(edited.map((r) => r.recordId)).toEqual([16])
  })
})

describe('56 새 항목 추가 (P1-보완 03-4, chagok-docs#316)', () => {
  it('POST /api/items 에 본문 그대로, 응답은 13의 항목 하나', async () => {
    const created = { itemId: 7, code: 'CUSTOM_1', name: '냉각수', cycleMonths: 24, cycleKm: 40000, active: true, sortOrder: 7 }
    fetchMock.mockResolvedValue(jsonResponse(200, okBody(created)))
    await expect(createItem({ name: '냉각수', cycleMonths: 24, cycleKm: 40000 })).resolves.toEqual(created)
    const [path, init] = fetchMock.mock.calls[0]
    expect([path, init.method, JSON.parse(init.body)]).toEqual(['/api/items', 'POST', { name: '냉각수', cycleMonths: 24, cycleKm: 40000 }])
  })

  it('Mock: 서버와 같은 순서 — 형식 400(필드마다) → 같은 이름 409 CONFLICT, 정상이면 CUSTOM_1·맨 뒤·사용', () => {
    const bad = parseError(mockCreateItem({ name: ' ', cycleMonths: 0, cycleKm: 40000 }))
    expect(bad.fieldErrors).toEqual([{ field: 'name', reason: '필수 입력입니다.' }, { field: 'cycleMonths', reason: '1 이상이어야 합니다.' }])
    expect(parseError(mockCreateItem({ name: '엔진오일', cycleMonths: 6, cycleKm: 10000 })).code).toBe('CONFLICT')
    expect(parse<ServiceItem>(mockCreateItem({ name: ' 냉각수 ', cycleMonths: 24, cycleKm: 40000 }))).toEqual(
      { itemId: 7, code: 'CUSTOM_1', name: '냉각수', cycleMonths: 24, cycleKm: 40000, active: true, sortOrder: 7 },
    )
  })
})
