import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseResponse } from '@/shared/api/client'
import { checkBusinessStatus, searchAddress } from './api'
import { mockCheckBusinessStatus, mockSearchAddress } from './mocks'
import { addressKeywordError, businessStatusView, isSameBrn } from './shopFlow'
import type { AddressSearchResponse, BusinessStatus, BusinessStatusResponse } from './types'

// API 59·60 (P1-보완 02-2, chagok-docs#317 issuecomment-7362567263): 경로·메서드·본문, 상태 6종 표시, 검색어 규칙, Mock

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

const status = (s: BusinessStatus, closedDate: string | null = null): BusinessStatusResponse => ({
  brn: '1234567890',
  status: s,
  closedDate,
  checkedAt: '2026-12-03T10:15:00',
})

describe('API 호출 (59·60)', () => {
  it('59: GET /api/admin/address-search?keyword=&page= — 검색어의 & 와 한글이 쿼리 구분자로 읽히지 않게 인코딩', async () => {
    const data: AddressSearchResponse = { status: 'OK', items: [], page: 1, size: 10, totalElements: 0, totalPages: 0 }
    fetchMock.mockResolvedValueOnce(okResponse(data))

    await expect(searchAddress('세종대로&page=9', 1)).resolves.toEqual(data)

    const [path, init] = fetchMock.mock.calls[0]
    expect(init.method).toBe('GET')
    const url = new URL(path, 'http://localhost')
    expect(url.pathname).toBe('/api/admin/address-search')
    expect(url.searchParams.get('keyword')).toBe('세종대로&page=9')
    expect(url.searchParams.getAll('page')).toEqual(['1'])
  })

  it('60: POST /api/admin/business-status, 본문 { brn } 그대로(정규화는 서버)', async () => {
    fetchMock.mockResolvedValueOnce(okResponse(status('ACTIVE')))

    await expect(checkBusinessStatus({ brn: '123-45-67890' })).resolves.toEqual(status('ACTIVE'))

    const [path, init] = fetchMock.mock.calls[0]
    expect(path).toBe('/api/admin/business-status')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ brn: '123-45-67890' })
  })
})

describe('60 결과 표시 (상태 6종, #277 안전장치 6·7)', () => {
  it('상태마다 다른 성격·문구, 확인 못 함은 ok가 아니다', () => {
    expect(businessStatusView(status('ACTIVE'))).toEqual({ tone: 'ok', text: '영업 중(계속사업자) — 국세청 조회 2026.12.03 10:15' })
    expect(businessStatusView(status('SUSPENDED'))).toEqual({ tone: 'warn', text: '휴업 상태입니다.' })
    expect(businessStatusView(status('CLOSED', '2025-01-31'))).toEqual({ tone: 'warn', text: '폐업 상태입니다(폐업일 2025.01.31).' })
    expect(businessStatusView(status('CLOSED'))).toEqual({ tone: 'warn', text: '폐업 상태입니다.' })
    expect(businessStatusView(status('NOT_REGISTERED'))).toEqual({ tone: 'warn', text: '국세청에 등록되지 않은 번호입니다.' })
    expect(businessStatusView(status('UNAVAILABLE'))).toEqual({ tone: 'unknown', text: '확인하지 못했습니다. 직접 확인해 주세요.' })
    expect(businessStatusView(status('DEMO_EXCEPTION')).tone).toBe('demo')
  })

  it('모르는 상태 값도 확인 못 함으로 보인다(성공으로 보이지 않음)', () => {
    expect(businessStatusView({ ...status('ACTIVE'), status: 'SOMETHING' as BusinessStatus }).tone).toBe('unknown')
  })

  it('확인한 번호와 칸 번호 비교는 하이픈·앞뒤 공백을 무시한다', () => {
    expect(isSameBrn(' 123-45-67890 ', '1234567890')).toBe(true)
    expect(isSameBrn('1234567891', '1234567890')).toBe(false)
  })
})

describe('59 검색어 (서버와 같은 2~80자)', () => {
  it('앞뒤 공백을 뺀 뒤 센다', () => {
    expect(addressKeywordError(' 가 ')).toBe('2자 이상 입력해 주세요.')
    expect(addressKeywordError('세종')).toBeUndefined()
    expect(addressKeywordError('가'.repeat(80))).toBeUndefined()
    expect(addressKeywordError('가'.repeat(81))).toBe('80자 이하로 입력해 주세요.')
  })
})

describe('Mock (59·60)', () => {
  it('59: 23건을 10건씩, 마지막 쪽 3건 / 「점검」 UNAVAILABLE / 「없음」 0건 / 「%」·짧은 검색어 400 keyword', () => {
    const first = parse<AddressSearchResponse>(mockSearchAddress('차곡로', 0))
    expect(first).toMatchObject({ status: 'OK', page: 0, size: 10, totalElements: 23, totalPages: 3 })
    expect(first.items).toHaveLength(10)
    expect(parse<AddressSearchResponse>(mockSearchAddress('차곡로', 2)).items).toHaveLength(3)
    expect(parse<AddressSearchResponse>(mockSearchAddress('점검 중', 0))).toMatchObject({ status: 'UNAVAILABLE', items: [], totalElements: 0 })
    expect(parse<AddressSearchResponse>(mockSearchAddress('없음로', 0))).toMatchObject({ status: 'OK', items: [], totalElements: 0 })
    expect(() => parse(mockSearchAddress('세종%', 0))).toThrow(expect.objectContaining({ fieldErrors: [{ field: 'keyword', reason: '검색어를 바꿔 입력해 주세요.' }] }))
    expect(() => parse(mockSearchAddress('가', 0))).toThrow(expect.objectContaining({ fieldErrors: [{ field: 'keyword', reason: '2자 이상 입력해 주세요.' }] }))
  })

  it('60: 상태 6종을 모두 볼 수 있고, 형식 오류는 400 brn(32와 같은 문구)', () => {
    const of = (brn: string) => parse<BusinessStatusResponse>(mockCheckBusinessStatus({ brn })).status
    expect(['0000000001', '123-45-67890', '1111111111', '2222222222', '3333333333', '9999999999'].map(of)).toEqual([
      'DEMO_EXCEPTION',
      'ACTIVE',
      'SUSPENDED',
      'CLOSED',
      'NOT_REGISTERED',
      'UNAVAILABLE',
    ])
    expect(parse<BusinessStatusResponse>(mockCheckBusinessStatus({ brn: '222-22-22222' })).closedDate).toBe('2025-01-31')
    expect(() => parse(mockCheckBusinessStatus({ brn: '12345' }))).toThrow(
      expect.objectContaining({ fieldErrors: [{ field: 'brn', reason: '사업자등록번호는 숫자 10자리로 입력해 주세요.' }] }),
    )
  })
})
