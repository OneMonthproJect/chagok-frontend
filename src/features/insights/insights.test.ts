import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseResponse } from '@/shared/api/client'
import { getBriefing, getReport, reportQuery } from './api'
import {
  LEAD_TIME_LABELS, PERIOD_PRESETS, alternativesOf, assigneeProgressText, bandItemsText, mileageBandText, yearBandText, averageText, compareText, deltaText, noTimeNote, presetLabel, presetQuery, rateText, recoverySub,
  sampleNote, taskCountText,
} from './insightsFlow'
import { parsePresetDays } from './insightsFlow' // 기간 주소 유지(#221)
import { BUSINESS_SLOT_LABELS, businessDaysText } from './insightsFlow' // E1 연동(#221)
import { relativeDay } from './insightsFlow' // 브리핑 상대 기한(#226) — 위 목록과 따로 두어 다른 #226 PR과 겹치지 않게
import { mockGetBriefing, mockGetReport } from './mocks'
import type { BriefingResponse, ReportResponse } from './types'

// 04 운영 지원(P1-보완 04, 57·58): 표시 규칙(계산 없음 — 받은 값을 글자로만), API 주소, Mock의 서버와 같은 검사 순서.

describe('담당별 배정 글자', () => {
  it('방문 완료 / 배정건 — 서버 건수만, 화면에서 비율을 나누지 않는다', () => {
    expect(assigneeProgressText(5, 6)).toBe('5 / 6건')
    expect(assigneeProgressText(0, 3)).toBe('0 / 3건')
    expect(assigneeProgressText(0, 0)).toBe('0 / 0건')
    expect(assigneeProgressText(5, 6)).not.toMatch(/%/)
  })
})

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
    expect(taskCountText('DUE_NOT_CONTACTED', 3, 2, 'CUSTOMER')).toBe('3대 · 2명')
    expect(taskCountText('CANCELED_NOT_REBOOKED', 2, 2, 'VEHICLE')).toBe('2대')
    expect(taskCountText('NO_SHOW_NOT_FOLLOWED', 1, 1, 'VEHICLE')).toBe('1대')
    expect(taskCountText('PAST_DUE_RESERVATION', 1, 1, 'RESERVATION')).toBe('1건')
  })

  it('브리핑 상대 기한: 서버 오늘과 기준 날짜 차이를 글자로(오늘·D-n·D+n 경과·어제·n일 전)', () => {
    expect(relativeDay('PAST_DUE_RESERVATION', '2026-12-02', '2026-12-04')).toEqual({ text: 'D+2 경과', tone: 'danger' })
    expect(relativeDay('PAST_DUE_RESERVATION', '2026-12-04', '2026-12-04')).toEqual({ text: '오늘', tone: 'today' })
    expect(relativeDay('SOON_NOT_CONTACTED', '2026-12-23', '2026-12-04')).toEqual({ text: 'D-19', tone: 'warn' })
    expect(relativeDay('CONTACTED_NO_RESERVATION', '2026-11-30', '2026-12-04')).toEqual({ text: '4일 전', tone: 'caution' })
    expect(relativeDay('CANCELED_NOT_REBOOKED', '2026-12-03', '2026-12-04')).toEqual({ text: '어제', tone: 'muted' })
    expect(relativeDay('NO_SHOW_NOT_FOLLOWED', '2026-11-28', '2026-12-04')).toEqual({ text: '6일 전', tone: 'muted' })
    expect(relativeDay('DUE_NOT_CONTACTED', '2026-02-28', '2026-03-01')).toEqual({ text: 'D+1 경과', tone: 'danger' })
  })

  it('기간 버튼: 30일은 서버 기본값이라 쿼리 없음, 7·90일은 오늘까지', () => {
    expect(presetQuery(30, '2026-12-03')).toEqual({})
    expect(presetQuery(7, '2026-12-03')).toEqual({ from: '2026-11-27', to: '2026-12-03' })
    expect(presetQuery(90, '2026-12-03')).toEqual({ from: '2026-09-05', to: '2026-12-03' })
  })

  it('E1 연동: 영업일 구성 글자는 서버 날짜 수 그대로, 모르는 날이 없으면 그 칸을 뺀다 / Mock은 판정 합 = 요일 칸 합, 저장 전은 모름', () => {
    expect(businessDaysText({ openDays: 17, regularClosedDays: 3, closureDays: 1, unknownDays: 0 })).toBe('영업일 17일 · 정기 휴무 3일 · 임시 휴무 1일')
    expect(businessDaysText({ openDays: 5, regularClosedDays: 1, closureDays: 0, unknownDays: 9 }))
      .toBe('영업일 5일 · 정기 휴무 1일 · 임시 휴무 0일 · 운영시간 모름 9일(빼고 셈)')
    expect(Object.keys(BUSINESS_SLOT_LABELS)).toEqual(['IN_HOURS', 'BREAK', 'OUTSIDE_HOURS', 'CLOSED_DAY', 'CLOSURE', 'UNKNOWN'])
    const res = mockGetReport({ from: '2026-11-04', to: '2026-12-03' })
    const body = parseResponse<ReportResponse>(res.status, res.body)
    const b = body.businessHours
    const slots = Object.values(b.reservationsBySlot).reduce((x, y) => x + y, 0)
    expect(slots).toBe(body.byWeekday.reduce((x, w) => x + w.count, 0))
    expect(b.effectiveFrom).toBe('2026-11-13')
    expect([b.knownDays, b.unknownDays]).toEqual([21, 9])
    expect(b.openDays + b.regularClosedDays + b.closureDays).toBe(b.knownDays)
    expect(b.byWeekday.find((w) => w.weekday === 'SUNDAY')).toEqual({ weekday: 'SUNDAY', openDays: 0, count: 0, average: null })
    expect(b.openHours.some((o) => o.weekday === 'MONDAY' && o.hour === 12)).toBe(false) // 휴게

    // 7일: 저장 뒤 기간이라 모름 0, 판정 합 = 요일 칸 합, 서버 문장 틀
    const weekRes = mockGetReport({ from: '2026-11-27', to: '2026-12-03' })
    const week = parseResponse<ReportResponse>(weekRes.status, weekRes.body)
    const w = week.businessHours
    expect(w.unknownDays).toBe(0)
    expect(w.reservationsBySlot.UNKNOWN).toBe(0)
    expect(Object.values(w.reservationsBySlot).reduce((x, y) => x + y, 0)).toBe(week.byWeekday.reduce((x, d) => x + d.count, 0))
    const sentences = week.summaries.find((sm) => sm.chart === 'BUSINESS_HOURS')?.sentences ?? []
    expect(sentences[0]).toMatch(/^영업일 \d+일 기준 하루 평균 예약은 .요일이 [\d.]+건으로 가장 많습니다\.$/)
    expect(body.summaries.find((sm) => sm.chart === 'BUSINESS_HOURS')?.sentences[1]).toMatch(/^그날 운영시간 밖에 잡힌 예약이 \d+건 있습니다\(/)
  })

  it('주소 ?days= → 기간 버튼: 7·30·90·365만, 없거나 모르는 값이면 30일(#221)', () => {
    expect(parsePresetDays('7')).toBe(7)
    expect(parsePresetDays('90')).toBe(90)
    expect(parsePresetDays('365')).toBe(365)
    expect(parsePresetDays(null)).toBe(30)
    for (const bad of ['', '14', '366', '7.0', ' 7', 'abc']) expect(parsePresetDays(bad)).toBe(30)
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

  it('57: 업무 7종이 우선순위 순(노쇼 후속은 취소 후 미재예약 다음·오늘 예약 앞), 공백 7일', () => {
    const data = parseResponse<BriefingResponse>(mockGetBriefing().status, mockGetBriefing().body)
    expect(data.tasks.map((t) => t.key)).toEqual(['PAST_DUE_RESERVATION', 'DUE_NOT_CONTACTED', 'SOON_NOT_CONTACTED',
      'CONTACTED_NO_RESERVATION', 'CANCELED_NOT_REBOOKED', 'NO_SHOW_NOT_FOLLOWED', 'TODAY_RESERVATIONS'])
    expect(data.slots.days).toHaveLength(7)
  })

  it('57 P2-E2 확장: 계약(chagok-docs#335 issuecomment-7406155741)과 같은 칸·순서·서로 맞는 고정값', () => {
    const data = parseResponse<BriefingResponse>(mockGetBriefing().status, mockGetBriefing().body)
    expect(Object.keys(data)).toEqual(['date', 'today', 'tasks', 'topTask', 'distinctCustomerCount', 'inventory', 'slots'])
    // today: 5개 상태 모두(0 포함) + 연락 수, 오늘 예약 = 합계 − 취소
    expect(Object.keys(data.today.byStatus)).toEqual(['RESERVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELED', 'NO_SHOW'])
    expect(typeof data.today.contacts).toBe('number')
    const sum = Object.values(data.today.byStatus).reduce((a, b) => a + b, 0)
    expect(data.tasks.find((t) => t.key === 'TODAY_RESERVATIONS')?.count).toBe(sum - data.today.byStatus.CANCELED)
    // 노쇼 후속: VEHICLE 단위, reservationId null
    const noShow = data.tasks.find((t) => t.key === 'NO_SHOW_NOT_FOLLOWED')
    expect(noShow?.unit).toBe('VEHICLE')
    expect(noShow?.items.every((i) => i.reservationId === null)).toBe(true)
    // topTask: 오늘 예약을 뺀 업무 가운데 count > 0인 첫 업무
    expect(data.topTask).toBe(data.tasks.find((t) => t.key !== 'TODAY_RESERVATIONS' && t.count > 0)?.key)
    expect(Object.keys(data.inventory)).toEqual(['total', 'out', 'low'])
    // closed: 모든 날에 boolean, 쉬는 날은 lowest에 없다
    expect(data.slots.days.every((d) => typeof d.closed === 'boolean')).toBe(true)
    const closed = data.slots.days.filter((d) => d.closed).map((d) => d.date)
    expect(closed.length).toBeGreaterThan(0)
    expect(data.slots.lowest.some((d) => closed.includes(d))).toBe(false)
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

  it('Mock 58은 비교 7개·요약 10개(2단계 노쇼 포함)를 싣는다(서버 계약과 같은 키)', () => {
    const res = mockGetReport({})
    const data = parseResponse<ReportResponse>(res.status, res.body)
    expect(data.comparison.map((c) => c.key)).toEqual(
      ['RESERVATIONS', 'CANCEL_RATE', 'NO_SHOW_RATE', 'VISITS', 'RETURNING_RATE', 'CONTACTS', 'RESERVED_RESULT_RATE'])
    expect(data.summaries.map((s) => s.chart)).toEqual(
      ['TREND', 'STATUS', 'WEEKDAY_HOUR', 'VISITS', 'CONTACTS', 'CANCELED_NOT_REBOOKED', 'CANCELLATIONS', 'ITEMS', 'ASSIGNEES', 'NO_SHOWS',
        'MAINTENANCE', 'VEHICLE_MODELS', 'VEHICLE_BANDS', 'BUSINESS_HOURS'])
    expect(data.vehicles.makerFuel).toBe('NOT_AVAILABLE')
    // 정비 결과 이번 기간 = 항목별 기록 구분 합(엔진오일 9·타이어 6)
    const fromItems = { REPLACE: 0, INSPECT: 0, EXTERNAL: 0, DECLINE: 0 }
    data.byItem.forEach((i) => Object.entries(i.byType).forEach(([k, v]) => { fromItems[k as keyof typeof fromItems] += v }))
    expect(data.maintenance.byType).toEqual(fromItems)
    expect(data.noShows.notRecovered.count).toBe(data.noShows.notRecovered.items.length)
    expect(data.reservations.byStatus.NO_SHOW).toBe(data.noShows.count) // 노쇼 블록 = 상태별 노쇼(같은 집합)
    // 계약 점검: 칸 합 = 전체 예약·취소·노쇼, 회복 관찰 + 관찰 중 = 노쇼 수
    expect(data.byWeekdayHourOutcome.reduce((a, c) => a + c.total, 0)).toBe(data.reservations.total)
    expect(data.byWeekdayHourOutcome.reduce((a, c) => a + c.canceled, 0)).toBe(data.reservations.byStatus.CANCELED)
    expect(data.byWeekdayHourOutcome.reduce((a, c) => a + c.noShow, 0)).toBe(data.noShows.count)
    for (const r of [data.noShows.contactedWithin7Days, data.noShows.rebookedWithin14Days, data.noShows.visitedWithin30Days]) {
      expect(r.observed + r.pending).toBe(data.noShows.count)
    }
    expect(data.includesToday).toBe(true)
  })
})

describe('P2-E2 2단계 — 회복·대안 표시(서버 값 그대로)', () => {
  it('회복 아래 줄: 「n건 / 관찰 m건」, 관찰 중이 있으면 덧붙이고, 없으면(예전 응답) 빈 글자', () => {
    expect(recoverySub({ observed: 4, count: 1, rate: 0.25, pending: 0 })).toBe('1건 / 관찰 4건')
    expect(recoverySub({ observed: 0, count: 0, rate: null, pending: 2 })).toBe('0건 / 관찰 0건 · 관찰 중 2건')
    expect(recoverySub(undefined)).toBe('')
  })

  it('대안은 서버 evidence.alternatives의 글자만, 없거나 모양이 다르면 빈 배열', () => {
    expect(alternativesOf({ id: 'R6', message: '', link: 'NO_SHOW_LIST', evidence: { alternatives: ['일정 확인 연락', '메모만'] } }))
      .toEqual(['일정 확인 연락', '메모만'])
    expect(alternativesOf({ id: 'R2', message: '', link: 'CANCELED_LIST', evidence: { vehicles: 1 } })).toEqual([])
    expect(alternativesOf({ id: 'R8', message: '', link: 'RESERVATIONS_TAB', evidence: { alternatives: 'x' } })).toEqual([])
  })
})

describe('P2-E3 — 차량 구간 글자(서버 값 그대로)', () => {
  it('연식 「2015~2019년식」, 주행거리 「0~5만 km」·「5~10만 km」, 항목 상위 3개', () => {
    const band = { from: 2015, to: 2019, sample: 6, items: [{ itemId: 1, name: '엔진오일', count: 3 }, { itemId: 2, name: '', count: 2 },
      { itemId: 3, name: '와이퍼', count: 1 }, { itemId: 4, name: '배터리', count: 1 }] }
    expect(yearBandText(band)).toBe('2015~2019년식')
    expect(mileageBandText({ ...band, from: 0, to: 49999 })).toBe('0~5만 km')
    expect(mileageBandText({ ...band, from: 50000, to: 99999 })).toBe('5~10만 km')
    expect(bandItemsText(band)).toBe('엔진오일 3건 · (이름 없음) 2건 · 와이퍼 1건')
  })
})
