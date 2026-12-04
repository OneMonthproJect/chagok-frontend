import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseResponse } from '@/shared/api/client'
import { getBriefing, getReport, reportQuery } from './api'
import {
  LEAD_TIME_LABELS, PERIOD_PRESETS, averageText, compareText, deltaText, noTimeNote, presetLabel, presetQuery, rateText, sampleNote, taskCountText,
} from './insightsFlow'
import { mockGetBriefing, mockGetReport } from './mocks'
import type { BriefingResponse, ReportResponse } from './types'

// 04 운영 지원(P1-보완 04, 57·58): 표시 규칙(계산 없음 — 받은 값을 글자로만), API 주소, Mock의 서버와 같은 검사 순서.

describe('표시 규칙', () => {
  it('비율 null(분모 0)은 「—」, 0은 0% — 둘을 섞지 않는다', () => {
    expect(rateText(null)).toBe('—')
    expect(rateText(0)).toBe('0%')
    expect(rateText(0.125)).toBe('12.5%')
    expect(rateText(0.3333)).toBe('33.3%')
    expect(averageText(null)).toBe('—')
    expect(averageText(1.5)).toBe('1.5건')
  })

  it('표본 적음(PM 결정 5장 ①): 분모 1~4건만 「표본 적음(n건)」, 5건부터는 없음, 0건은 비율 「—」라 붙이지 않음', () => {
    expect(sampleNote(4)).toBe('표본 적음(4건)')
    expect(sampleNote(1)).toBe('표본 적음(1건)')
    expect(sampleNote(5)).toBeNull()
    expect(sampleNote(0)).toBeNull()
  })

  it('㉑ 취소 시각 기록 전 취소 안내는 1건 이상일 때만, 취소 시점 구간은 서버 키 4개를 이 순서로', () => {
    expect(noTimeNote(0)).toBeNull()
    expect(noTimeNote(3)).toBe('취소 시각이 기록되기 전 취소 3건은 이 두 지표에서 뺐습니다.')
    expect(LEAD_TIME_LABELS.map((l) => l.key)).toEqual(['SAME_DAY', 'D1_2', 'D3_7', 'D8_PLUS'])
  })

  it('이전 기간 대비·막대 길이·업무 건수 글자', () => {
    expect(deltaText(4)).toBe('+4')
    expect(deltaText(-2)).toBe('−2')
    expect(deltaText(0)).toBe('변화 없음')
    expect(taskCountText('DUE_NOT_CONTACTED', 3, 2, 'CUSTOMER')).toBe('차량 3대 · 고객 2명')
    expect(taskCountText('CANCELED_NOT_REBOOKED', 2, 2, 'VEHICLE')).toBe('2대')
    expect(taskCountText('PAST_DUE_RESERVATION', 1, 1, 'RESERVATION')).toBe('1건')
  })

  it('기간 버튼: 30일은 서버 기본값이라 쿼리 없음, 7·90일은 오늘까지', () => {
    expect(presetQuery(30, '2026-12-03')).toEqual({})
    expect(presetQuery(7, '2026-12-03')).toEqual({ from: '2026-11-27', to: '2026-12-03' })
    expect(presetQuery(90, '2026-12-03')).toEqual({ from: '2026-09-05', to: '2026-12-03' })
  })
})

describe('API (57·58)', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => {
    fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ success: true, data: {}, error: null }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    })))
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('57은 GET /api/insights/briefing, 58은 값이 있을 때만 from·to를 붙인다', async () => {
    await getBriefing()
    await getReport()
    await getReport({ from: '2026-11-27', to: '2026-12-03' })
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/insights/briefing', '/api/insights/report', '/api/insights/report?from=2026-11-27&to=2026-12-03',
    ])
    expect(reportQuery({ to: '2026-12-03' })).toBe('?to=2026-12-03')
  })
})

describe('Mock (서버와 같은 검사 순서)', () => {
  const parseError = (r: { status: number; body: unknown }) => {
    try { parseResponse(r.status, r.body) } catch (e) { return e as { code: string; fieldErrors: { field: string }[] } }
    throw new Error('should fail')
  }

  it('57: 업무 6종이 우선순위 순, 공백 7일', () => {
    const data = parseResponse<BriefingResponse>(mockGetBriefing().status, mockGetBriefing().body)
    expect(data.tasks.map((t) => t.key)).toEqual(['PAST_DUE_RESERVATION', 'DUE_NOT_CONTACTED', 'SOON_NOT_CONTACTED',
      'CONTACTED_NO_RESERVATION', 'CANCELED_NOT_REBOOKED', 'TODAY_RESERVATIONS'])
    expect(data.slots.days).toHaveLength(7)
  })

  it('58: 형식 400(그 쿼리) → from > to 400(from) → 366일 초과 400(from, P2-E2), 정상이면 기간 일수', () => {
    expect(parseError(mockGetReport({ from: '20261101' })).fieldErrors[0].field).toBe('from')
    expect(parseError(mockGetReport({ from: '2026-12-03', to: '2026-12-01' })).fieldErrors[0].field).toBe('from')
    expect(parseError(mockGetReport({ from: '2025-12-02', to: '2026-12-03' })).code).toBe('INVALID_INPUT') // 367일
    const year = mockGetReport({ from: '2025-12-03', to: '2026-12-03' }) // 366일
    expect(parseResponse<ReportResponse>(year.status, year.body).period.days).toBe(366)
    const ok = mockGetReport({ from: '2026-11-27', to: '2026-12-03' })
    expect(parseResponse<ReportResponse>(ok.status, ok.body).period).toEqual({ from: '2026-11-27', to: '2026-12-03', days: 7 })
  })

  it('58: DB 날짜 범위(1000-01-01 ~ 9999-12-30, 백엔드 QueryDateRange) 밖이면 400 그 쿼리 — from > to 검사보다 먼저', () => {
    const toOut = parseError(mockGetReport({ from: '9999-12-01', to: '9999-12-31' }))
    expect(toOut.code).toBe('INVALID_INPUT')
    expect(toOut.fieldErrors[0]).toEqual({ field: 'to', reason: '날짜를 확인해 주세요.' })
    expect(parseError(mockGetReport({ from: '0999-12-31', to: '1000-01-01' })).fieldErrors[0]).toEqual({ field: 'from', reason: '날짜를 확인해 주세요.' })
    expect(mockGetReport({ from: '1000-01-01', to: '1000-01-05' }).status).toBe(200)
    expect(parseError(mockGetReport({ from: '9999-12-31', to: '2026-12-03' })).fieldErrors[0]).toEqual({ field: 'from', reason: '날짜를 확인해 주세요.' })
    const edge = mockGetReport({ from: '9999-12-01', to: '9999-12-30' })
    expect(edge.status).toBe(200)
  })

  it('58 R3 수 = 57 「연락 후 미예약」 건수 (PM 결정 chagok-docs#315 ③, 같은 판정)', () => {
    const briefing = parseResponse<BriefingResponse>(mockGetBriefing().status, mockGetBriefing().body)
    const report = parseResponse<ReportResponse>(mockGetReport().status, mockGetReport().body)
    const contacted = briefing.tasks.find((t) => t.key === 'CONTACTED_NO_RESERVATION')
    const r3 = report.suggestions.find((s) => s.id === 'R3')
    expect(r3?.evidence).toEqual({ customers: contacted?.count })
  })
})

describe('P2-E2 1단계 — 기간 1년·직전 기간 비교(서버 값 그대로)', () => {
  it('기간 버튼은 7·30·90일·1년, 365일은 「최근 1년」', () => {
    expect([...PERIOD_PRESETS]).toEqual([7, 30, 90, 365])
    expect(presetLabel(365)).toBe('최근 1년')
    expect(presetLabel(7)).toBe('최근 7일')
    expect(presetQuery(365, '2026-12-03')).toEqual({ from: '2025-12-04', to: '2026-12-03' })
  })

  it('비교 글자: 건수는 차이, 비율은 「직전 a → b」, 서버가 비교 불가로 보낸 비율은 증감 없이 안내, 없으면 null', () => {
    const base = { currentBase: 10, previousBase: 10, comparable: true, direction: 'SAME' as const }
    expect(compareText({ ...base, key: 'VISITS', unit: 'COUNT', current: 16, previous: 15, change: 1 })).toBe('직전 기간 대비 +1')
    expect(compareText({ ...base, key: 'VISITS', unit: 'COUNT', current: 16, previous: null, change: null })).toBeNull() // 0으로 바꾸지 않음
    expect(compareText({ ...base, key: 'CANCEL_RATE', unit: 'RATE', current: 0.125, previous: 0.1, change: 0.025 })).toBe('직전 10% → 12.5%')
    expect(compareText({ ...base, key: 'RETURNING_RATE', unit: 'RATE', current: 0.4, previous: 0.5, change: -0.1, comparable: false, direction: null }))
      .toBe('직전 기간과 비교하지 않음(분모 5건 미만)')
    expect(compareText(undefined)).toBeNull()
  })

  it('Mock 58은 비교 7개·요약 9개를 싣는다(서버 계약과 같은 키)', () => {
    const res = mockGetReport({})
    const data = parseResponse<ReportResponse>(res.status, res.body)
    expect(data.comparison.map((c) => c.key)).toEqual(
      ['RESERVATIONS', 'CANCEL_RATE', 'NO_SHOW_RATE', 'VISITS', 'RETURNING_RATE', 'CONTACTS', 'RESERVED_RESULT_RATE'])
    expect(data.summaries.map((s) => s.chart)).toEqual(
      ['TREND', 'STATUS', 'WEEKDAY_HOUR', 'VISITS', 'CONTACTS', 'CANCELED_NOT_REBOOKED', 'CANCELLATIONS', 'ITEMS', 'ASSIGNEES'])
    expect(data.includesToday).toBe(true)
  })
})
