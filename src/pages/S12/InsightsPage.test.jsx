// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, keyDown, render } from '@/shared/lib/domTest'
import { todaySeoul } from '@/shared/lib/date'
import InsightsPage from './InsightsPage.jsx'

// 「운영 분석」 (P1-보완 04, API 58, 사장 전용): 탭 4개(요약·예약·고객·연락·정비·담당, 중요도 순 — 사용자 결정 2026-12-03),
// 탭은 주소 ?tab=, 요약은 제안 → 주요 지표 → 예약 추이 선 그래프 순. 서버 값 그대로 — 비율 null은 「—」(0%와 구분).
// 기간 버튼 → from·to로 다시 조회, 제안 이동(탭·브리핑), 그래프마다 「표로 보기」, 실패 → 다시 불러오기.

let fetchMock
let respond
let location

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

const REPORT = (over = {}) => ({
  period: { from: '2026-11-04', to: '2026-12-03', days: 30 },
  previousPeriod: { from: '2026-10-05', to: '2026-11-03', days: 30 },
  // 비율·차이는 서버 값 — 화면이 다시 세면 달라지도록 일부러 건수와 어긋난 값(COMPLETED 0.6, totalChange 5)을 둔다
  reservations: {
    total: 24, byStatus: { RESERVED: 4, IN_PROGRESS: 1, COMPLETED: 15, CANCELED: 3, NO_SHOW: 1 },
    byStatusRate: { RESERVED: 0.1667, IN_PROGRESS: 0.0417, COMPLETED: 0.6, CANCELED: 0.125, NO_SHOW: 0.0417 },
    cancelRate: 0.125, noShowRate: null, pastReservations: 0, previousTotal: 20, previousCanceled: 2, totalChange: 5,
  },
  byDay: [{ date: '2026-12-02', reservations: 2, canceled: 1 }, { date: '2026-12-03', reservations: 1, canceled: 0 }],
  byWeekday: [{ weekday: 'MONDAY', count: 6, days: 4, average: 1.5 }, { weekday: 'SUNDAY', count: 0, days: 0, average: null }],
  byHour: [{ hour: 10, count: 6 }],
  byWeekdayHour: [{ weekday: 'MONDAY', hour: 9, count: 2 }, { weekday: 'MONDAY', hour: 11, count: 4 }],
  visits: { visits: 16, visitedVehicles: 12, visitedCustomers: 10, returningCustomers: 4, returningRate: 0.4 },
  contacts: {
    total: 3, byResult: { RESERVED: 1, ABSENT: 2, ALREADY_DONE: 0, CONTACTED: 0, WRONG_NUMBER: 0, REFUSED: 0 },
    byResultRate: { RESERVED: 0.3333, ABSENT: 0.6667, ALREADY_DONE: 0, CONTACTED: 0, WRONG_NUMBER: 0, REFUSED: 0 },
    contactedCustomers: 2,
  },
  canceledNotRebooked: { count: 1, items: [{ vehicleId: 3, plateNumber: '56다0003', customerId: 3, customerName: '박지성', canceledReservationDate: '2026-11-27' }] },
  // byStatus.CANCELED(3)와 같은 집합(계약 #317 c.7371208653)
  cancellations: { withTime: 3, withoutTime: 0, rebookedWithin14Days: 1, rebookedWithin14DaysRate: 0.3333, leadTime: { SAME_DAY: 1, D1_2: 1, D3_7: 1, D8_PLUS: 0 } },
  byAssignee: [{ staffId: 2, name: '김정비', reservations: 15, completed: 10 }],
  byItem: [{ itemId: 1, name: '엔진오일', total: 9, byType: { REPLACE: 7, INSPECT: 0, EXTERNAL: 1, DECLINE: 1 } }],
  suggestions: [
    { id: 'R2', message: '취소 뒤 예약·방문이 확인되지 않은 차량 1대가 있습니다.', evidence: {}, link: 'CANCELED_LIST' },
    { id: 'R3', message: '최근 30일 안 마지막 연락이 부재·연락함인데 그 뒤 예약이 확인되지 않은 고객 4명이 있습니다.', evidence: {}, link: 'CONTACTED_LIST' },
  ],
  // P2-E2 1단계: 문장·비교 판단은 서버 값 — 화면은 받은 글자만(일부러 다른 값과 어긋나게 둔 문장도 그대로 보여야 한다)
  includesToday: true,
  comparison: [
    { key: 'RESERVATIONS', unit: 'COUNT', current: 24, previous: 20, currentBase: 24, previousBase: 20, change: 4, comparable: true, direction: 'UP' },
    { key: 'CANCEL_RATE', unit: 'RATE', current: 0.125, previous: 0.1, currentBase: 24, previousBase: 20, change: 0.025, comparable: true, direction: 'SAME' },
    { key: 'NO_SHOW_RATE', unit: 'RATE', current: null, previous: 0, currentBase: 0, previousBase: 18, change: null, comparable: false, direction: null },
    { key: 'VISITS', unit: 'COUNT', current: 16, previous: 13, currentBase: 16, previousBase: 13, change: 3, comparable: true, direction: 'UP' },
  ],
  summaries: [
    { chart: 'TREND', sentences: ['추이 첫 문장입니다.', '추이 둘째 문장입니다.'], suggestionIds: [] },
    { chart: 'STATUS', sentences: ['상태 요약입니다.'], suggestionIds: [] },
    { chart: 'CONTACTS', sentences: ['연락 요약입니다.', '다시 연락할지 확인해 보세요.'], suggestionIds: ['R3'] },
  ],
  ...over,
})

beforeEach(() => {
  respond = () => ok(REPORT())
  fetchMock = vi.fn(() => Promise.resolve(respond()))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function LocationProbe() {
  location = useLocation()
  return null
}

async function renderPage(entry = '/insights') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="*" element={<p>다른 화면</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))

// 상세 화면 대신 — 뒤로 가기만 하는 화면(#221 기간 유지 확인용)
function BackOnly() {
  const navigate = useNavigate()
  return <button type="button" className="back-only" onClick={() => navigate(-1)}>뒤로</button>
}
const metric = (label) => Array.from(document.querySelectorAll('.report-metric')).find((m) => m.querySelector('dt').textContent === label)
const tabButton = (label) => Array.from(document.querySelectorAll('[role="tab"]')).find((b) => b.textContent === label)
const sectionTitles = () => Array.from(document.querySelectorAll('.report-section__title')).map((h) => h.textContent)
const urls = () => fetchMock.mock.calls.map(([url]) => url)

describe('운영 분석 (P1-보완 04)', () => {
  it('첫 화면은 요약 탭: 제안 → 주요 지표 → 예약 추이 순, 비율 null은 「—」', async () => {
    await renderPage()
    expect(urls()).toEqual(['/api/insights/report'])
    expect(Array.from(document.querySelectorAll('[role="tab"]')).map((b) => b.textContent)).toEqual(['요약', '예약', '고객·연락', '정비·담당', '차량'])
    expect(tabButton('요약').getAttribute('aria-selected')).toBe('true')
    expect(sectionTitles()).toEqual(['지금 확인할 것', '주요 지표', '예약 추이'])
    expect(metric('취소율').querySelector('strong').textContent).toBe('12.5%')
    expect(metric('노쇼율').querySelector('strong').textContent).toBe('—')
    expect(metric('예약').textContent).toContain('이전 기간 대비 +5')
    expect(metric('취소율').textContent).toContain('예약 시각 기준')
    // 선 그래프: 계열 2개(예약 실선·취소 점선) + 범례(점선 견본), 점마다 값 title, 표로 보기
    expect(Array.from(document.querySelectorAll('.viz-line')).map((l) => l.classList.contains('viz-line--dashed'))).toEqual([false, true])
    expect(document.querySelectorAll('.viz-legend__swatch--dashed')).toHaveLength(1)
    expect(Array.from(document.querySelectorAll('.viz-legend li')).map((li) => li.textContent)).toEqual(['예약(취소 제외)', '취소'])
    expect(document.querySelector('svg title').textContent).toBe('12.02 예약(취소 제외) 2건')
    expect(document.querySelector('.report-details summary').textContent).toBe('표로 보기')
  })

  it('탭을 바꾸면 주소 ?tab=이 바뀌고(요약이면 뺌), 주소로 바로 열 수 있다', async () => {
    await renderPage()
    click(tabButton('예약'))
    expect(location.search).toBe('?tab=reservations')
    expect(sectionTitles()).toEqual(['예약 상태 구성', '취소 시점과 재예약', '요일·시간대별 예약']) // #259 자리 바꿈
    click(tabButton('요약'))
    expect(location.search).toBe('')
    cleanup()
    await renderPage('/insights?tab=work')
    expect(sectionTitles()).toEqual(['담당별 배정', '항목별 정비 기록'])
  })

  it('기간은 주소 ?days=(30일이면 뺌), 탭과 함께 남아 S-07에 갔다 뒤로 오면 그대로다(#221)', async () => {
    render(
      <MemoryRouter initialEntries={['/insights?tab=customers']}>
        <Routes>
          <Route path="/insights" element={<InsightsPage />} />
          <Route path="/vehicles/:id" element={<BackOnly />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>,
    )
    await settle()
    const preset = (label) => Array.from(document.querySelectorAll('.report-period__presets button')).find((b) => b.textContent === label)
    click(preset('최근 90일'))
    await settle()
    expect(location.search).toBe('?tab=customers&days=90')
    const from90 = urls().at(-1)
    expect(from90).toMatch(new RegExp(`^/api/insights/report\\?from=\\d{4}-\\d{2}-\\d{2}&to=${todaySeoul()}$`))

    click(document.querySelector('.report-list a')) // 취소 후 미재예약 차량 → S-07
    expect(location.pathname).toBe('/vehicles/3')
    click(document.querySelector('.back-only'))
    await settle()
    expect(location.search).toBe('?tab=customers&days=90')
    expect(preset('최근 90일').getAttribute('aria-pressed')).toBe('true')
    expect(tabButton('고객·연락').getAttribute('aria-selected')).toBe('true')
    expect(urls().at(-1)).toBe(from90) // 돌아와서 30일(쿼리 없음)로 다시 부르지 않는다

    click(tabButton('요약')) // 탭을 바꿔도 기간은 남는다
    expect(location.search).toBe('?days=90')
    click(preset('최근 30일'))
    await settle()
    expect(location.search).toBe('')
    expect(urls().at(-1)).toBe('/api/insights/report')
    cleanup()
    await renderPage('/insights?days=14') // 모르는 값은 30일
    expect(urls().at(-1)).toBe('/api/insights/report')
    expect(preset('최근 30일').getAttribute('aria-pressed')).toBe('true')
  })

  it('E1 연동 「영업시간 기준」: 영업일 평균 막대(영업일 0인 요일 뺌)·판정 건수·서버 문장, 히트맵은 서버 연 칸 밖만 빗금 / 미설정이면 안내', async () => {
    const slots = { IN_HOURS: 4, BREAK: 1, OUTSIDE_HOURS: 1, CLOSED_DAY: 0, CLOSURE: 0, UNKNOWN: 0 }
    const weekdays = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
      .map((weekday) => (weekday === 'MONDAY' ? { weekday, openDays: 4, count: 6, average: 1.5 } : { weekday, openDays: 0, count: 0, average: null }))
    respond = () => ok(REPORT({
      businessHours: {
        configured: true, effectiveFrom: '2026-11-04', knownDays: 30, unknownDays: 0, openDays: 4, regularClosedDays: 26, closureDays: 0,
        reservationsBySlot: slots, byWeekday: weekdays, openHours: [{ weekday: 'MONDAY', hour: 9, openDays: 4 }],
      },
      summaries: [{ chart: 'BUSINESS_HOURS', sentences: ['영업 문장입니다.', '운영시간 밖 문장입니다.'], suggestionIds: [] }],
    }))
    await renderPage('/insights?tab=reservations')
    // #259: 윗줄 [예약 상태 구성 | 영업시간 기준], 다음 줄 [취소 시점과 재예약 | 요일·시간대별 예약]
    expect(sectionTitles().slice(0, 4)).toEqual(['예약 상태 구성', '영업시간 기준', '취소 시점과 재예약', '요일·시간대별 예약'])
    const hours = Array.from(document.querySelectorAll('.report-section')).find((sec) => sec.querySelector('h2').textContent === '영업시간 기준')
    expect(hours.querySelector('.report-muted').textContent).toBe('영업일 4일 · 정기 휴무 26일 · 임시 휴무 0일')
    expect(Array.from(hours.querySelectorAll('.viz-bars__label')).map((l) => l.textContent)).toEqual(['월6건 · 영업일 4일'])
    expect(hours.querySelector('.viz-bars__value').textContent).toBe('1.5건')
    expect(Array.from(hours.querySelectorAll('.report-hours__slots li')).map((li) => li.textContent))
      .toEqual(['영업시간 안 4건', '휴게 1건', '영업시간 밖 1건', '정기 휴무일 0건', '임시 휴무일 0건']) // 모름 0건은 뺀다
    expect(hours.querySelector('.report-summary p').textContent).toBe('영업 문장입니다. 운영시간 밖 문장입니다.')
    // 히트맵: 월 9시만 열림 → 월 10시(예약 3건)·월 11시는 빗금, 월 9시는 빗금 아님
    const cells = Array.from(document.querySelectorAll('.viz-heatmap__cell'))
    const monday = (hour) => cells.find((c) => c.title.startsWith(`월요일 ${hour}시 `))
    expect(monday(9).classList.contains('is-closed')).toBe(false)
    expect(monday(11).classList.contains('is-closed')).toBe(true)
    expect(monday(11).title).toBe('월요일 11시 4건 · 영업하지 않은 시간')
    // 표로 보기에도 같은 정보(빗금은 눈으로만 보이지 않게)
    const table = Array.from(document.querySelectorAll('table')).find((t) => t.querySelector('caption')?.textContent === '시간대와 요일별 예약 수')
    const row = (hour) => Array.from(table.querySelectorAll('tbody tr')).find((r) => r.firstElementChild.textContent === `${hour}시`)
    expect(row(11).children[1].textContent).toBe('4건 (영업 외)')
    expect(row(9).children[1].textContent).not.toContain('영업 외')

    cleanup()
    respond = () => ok(REPORT({
      businessHours: {
        configured: false, effectiveFrom: null, knownDays: 0, unknownDays: 30, openDays: 0, regularClosedDays: 0, closureDays: 0,
        reservationsBySlot: { ...slots, IN_HOURS: 0, BREAK: 0, OUTSIDE_HOURS: 0, UNKNOWN: 6 }, byWeekday: weekdays, openHours: [],
      },
    }))
    await renderPage('/insights?tab=reservations')
    const none = Array.from(document.querySelectorAll('.report-section')).find((sec) => sec.querySelector('h2').textContent === '영업시간 기준')
    expect(none.querySelector('.report-empty').textContent).toContain('운영시간이 설정되지 않아')
    expect(none.querySelector('.viz-bars')).toBeNull()
    expect(document.querySelectorAll('.viz-heatmap__cell.is-closed')).toHaveLength(0) // 모르면 빗금 없음
    expect(document.body.textContent).not.toContain('(영업 외)')
  })

  it('탭 키보드(S-09와 같은 방식): Tab으로는 선택된 탭 하나만, 좌우 화살표·Home·End로 바꾸고 초점 이동', async () => {
    await renderPage()
    const tabs = () => Array.from(document.querySelectorAll('[role="tab"]'))
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1, -1, -1])
    tabs()[0].focus()
    keyDown('ArrowRight')
    expect(location.search).toBe('?tab=reservations')
    expect(document.activeElement).toBe(tabButton('예약'))
    expect(tabs().map((t) => t.tabIndex)).toEqual([-1, 0, -1, -1, -1])
    keyDown('End')
    expect(location.search).toBe('?tab=vehicles') // P2-E3 차량 탭이 끝
    keyDown('ArrowRight')
    expect(location.search).toBe('')
    keyDown('ArrowLeft')
    expect(location.search).toBe('?tab=vehicles')
    keyDown('Home')
    expect(location.search).toBe('')
    expect(document.activeElement).toBe(tabButton('요약'))
  })

  it('예약 탭: 상태 도넛(조각 = 0 아닌 상태, 범례에 건수·비율), 시간×요일 히트맵(칸 글자, 행 9~11시·열 월~일)', async () => {
    await renderPage('/insights?tab=reservations')
    expect(document.querySelectorAll('.viz-arc')).toHaveLength(5)
    expect(document.querySelector('.viz-center-value').textContent).toBe('24건')
    // %는 서버 byStatusRate(0.6) 그대로 — 15/24로 다시 세지 않는다
    expect(Array.from(document.querySelectorAll('.viz-legend li'))[0].textContent).toBe('방문 완료15건 · 60%')
    expect(document.querySelector('.viz-arc title').textContent).toBe('방문 완료 15건 (60%)')
    expect(Array.from(document.querySelectorAll('.viz-heatmap__col')).map((c) => c.textContent)).toEqual(['월', '화', '수', '목', '금', '토', '일'])
    expect(Array.from(document.querySelectorAll('.viz-heatmap__label')).map((c) => c.textContent)).toEqual(['9시', '10시', '11시'])
    const cells = Array.from(document.querySelectorAll('.viz-heatmap__cell'))
    expect(cells).toHaveLength(21)
    expect(cells[0].textContent).toBe('2')
    expect(cells[0].title).toBe('월요일 9시 2건')
    // 화면 읽기 대안: 「표로 보기」 안에 시간×요일 표(히트맵과 같은 값, 0건 칸도 「0건」)
    const grid = Array.from(document.querySelectorAll('.report-table')).find((t) => t.querySelector('caption').textContent === '시간대와 요일별 예약 수')
    expect(Array.from(grid.querySelectorAll('thead th')).map((th) => th.textContent)).toEqual(['시간', '월', '화', '수', '목', '금', '토', '일'])
    expect(Array.from(grid.querySelectorAll('tbody tr')[0].children).map((c) => c.textContent).slice(0, 4)).toEqual(['9시', '2건', '0건', '0건'])
    expect(grid.querySelectorAll('tbody tr')).toHaveLength(3)
  })

  it('㉑ 예약 탭 「취소 시점과 재예약」: 14일 안 재예약은 서버 비율 그대로, 취소 시점 4구간 막대·표, 기록 전 취소 n건 안내·표본 적음', async () => {
    await renderPage('/insights?tab=reservations')
    expect(metric('취소 뒤 14일 안 재예약').querySelector('strong').textContent).toBe('33.3%')   // 서버 비율 그대로
    expect(metric('취소 뒤 14일 안 재예약').textContent).toContain('1건 / 취소 3건')
    expect(metric('취소 뒤 14일 안 재예약').querySelector('.report-metric__sample').textContent).toBe('표본 적음(3건)')
    expect(document.body.textContent).not.toContain('기록되기 전 취소')
    const table = Array.from(document.querySelectorAll('.report-table')).find((t) => t.querySelector('caption').textContent === '예약 날짜 기준 취소 시점별 취소 수')
    expect(Array.from(table.querySelectorAll('tbody tr')).map((tr) => Array.from(tr.children).map((c) => c.textContent)))
      .toEqual([['당일·지난 뒤', '1건'], ['1~2일 전', '1건'], ['3~7일 전', '1건'], ['8일 이상 전', '0건']])
    cleanup()
    respond = () => ok(REPORT({
      reservations: { ...REPORT().reservations, byStatus: { ...REPORT().reservations.byStatus, CANCELED: 8 } },
      cancellations: { withTime: 5, withoutTime: 3, rebookedWithin14Days: 0, rebookedWithin14DaysRate: 0, leadTime: { SAME_DAY: 5, D1_2: 0, D3_7: 0, D8_PLUS: 0 } },
    }))
    await renderPage('/insights?tab=reservations')
    expect(metric('취소 뒤 14일 안 재예약').querySelector('.report-metric__sample')).toBeNull()   // 5건부터는 표본 적음 아님
    expect(metric('취소 뒤 14일 안 재예약').querySelector('strong').textContent).toBe('0%')
    expect(document.body.textContent).toContain('취소 시각이 기록되기 전 취소 3건은 이 두 지표에서 뺐습니다.')
    cleanup()
    respond = () => ok(REPORT({ cancellations: { withTime: 0, withoutTime: 2, rebookedWithin14Days: 0, rebookedWithin14DaysRate: null, leadTime: { SAME_DAY: 0, D1_2: 0, D3_7: 0, D8_PLUS: 0 } } }))
    await renderPage('/insights?tab=reservations')
    expect(metric('취소 뒤 14일 안 재예약').querySelector('strong').textContent).toBe('—')
    expect(document.body.textContent).toContain('취소 시각이 기록된 취소가 없습니다.')
  })

  it('고객·연락 탭: 연락 결과 도넛·취소 후 미재예약 → S-07 / 정비·담당 탭: 누적 막대(구분 4색)·묶음 막대', async () => {
    await renderPage('/insights?tab=customers')
    // 전환율은 없고(PM 결정 5장 ④) 연락 결과 예약함 비율만 — 서버 비율 그대로, 분모 3건이라 표본 적음
    expect(document.body.textContent).not.toContain('연락 후 예약')
    expect(metric('연락 결과 예약함').querySelector('strong').textContent).toBe('33.3%')
    expect(metric('연락 결과 예약함').querySelector('.report-metric__sample').textContent).toBe('표본 적음(3건)')
    expect(document.querySelector('.report-list a').getAttribute('href')).toBe('/vehicles/3')
    click(tabButton('정비·담당'))
    const legends = Array.from(document.querySelectorAll('.viz-legend')).map((l) => l.textContent)
    // #259: 윗줄 담당(부하·배정) → 아랫줄 항목별 정비 기록·정비 결과
    expect(legends[0]).toBe('배정(취소 제외)방문 완료')
    expect(legends[1]).toBe('교체점검외부거절')
    expect(document.body.textContent).toContain('업무 평가에 쓰지 않습니다')
    // 두 그래프 모두 「표로 보기」 — 담당별 표: 담당·배정·방문 완료
    const tables = Array.from(document.querySelectorAll('.report-table'))
    expect(tables).toHaveLength(2)
    expect(Array.from(tables[0].querySelectorAll('tbody tr')[0].children).map((c) => c.textContent)).toEqual(['김정비', '15건', '10건'])
  })

  it('제안: R2 → 고객·연락 탭, R3 → 운영 브리핑 / 기간 버튼 7일 → from·to로 다시 조회', async () => {
    await renderPage()
    const [r2, r3] = Array.from(document.querySelectorAll('.report-suggestions li'))
    expect(r3.querySelector('a').getAttribute('href')).toBe('/briefing')
    expect(r2.textContent).not.toContain('최근 30일')
    // 「확인하기 →」는 묶음의 마지막(안내 뒤) — 안내가 있어도 줄 오른쪽 끝에 선다(#216)
    expect(r3.querySelector('.report-suggestions__actions').lastElementChild.tagName).toBe('A')
    expect(r2.querySelector('.report-suggestions__actions').lastElementChild.tagName).toBe('BUTTON')
    click(r2.querySelector('button'))
    expect(location.search).toBe('?tab=customers')

    const seven = Array.from(document.querySelectorAll('.report-period__presets button')).find((b) => b.textContent === '최근 7일')
    click(seven)
    await settle()
    expect(urls()[1]).toMatch(new RegExp(`^/api/insights/report\\?from=\\d{4}-\\d{2}-\\d{2}&to=${todaySeoul()}$`))
    expect(seven.getAttribute('aria-pressed')).toBe('true')
  })

  it('P2-E2 1단계: 차트 아래 서버 요약 문장, 주요 지표의 직전 비교, 1년 버튼·오늘 포함 안내, 연락 요약 → R3 확인하기', async () => {
    await renderPage()
    const trend = Array.from(document.querySelectorAll('.report-section')).find((sec) => sec.querySelector('h2').textContent === '예약 추이')
    expect(trend.querySelector('.report-summary p').textContent).toBe('추이 첫 문장입니다. 추이 둘째 문장입니다.')
    expect(metric('취소율').querySelector('.report-metric__compare').textContent).toBe('직전 10% → 12.5%')
    expect(metric('노쇼율').querySelector('.report-metric__compare').textContent).toBe('직전 기간과 비교하지 않음(분모 5건 미만)')
    expect(metric('방문').querySelector('.report-metric__compare').textContent).toBe('직전 기간 대비 +3')
    expect(metric('재방문 고객').querySelector('.report-metric__compare')).toBeNull() // 서버 비교가 없으면 그리지 않는다
    expect(document.querySelector('.report-period__text').textContent).toContain('오늘 포함(진행 중)')

    const year = Array.from(document.querySelectorAll('.report-period__presets button')).find((b) => b.textContent === '최근 1년')
    click(year)
    await settle()
    expect(urls().at(-1)).toMatch(/^\/api\/insights\/report\?from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}$/)

    click(tabButton('고객·연락'))
    await settle()
    const contacts = Array.from(document.querySelectorAll('.report-section')).find((sec) => sec.querySelector('h2').textContent === '연락 결과')
    expect(contacts.querySelector('.report-summary p').textContent).toBe('연락 요약입니다. 다시 연락할지 확인해 보세요.')
    expect(contacts.querySelector('.report-summary').textContent).toContain('확인하기')
    // 요약이 없는 차트(예전 응답)는 요약 줄을 그리지 않는다
    const visits = Array.from(document.querySelectorAll('.report-section')).find((sec) => sec.querySelector('h2').textContent === '방문')
    expect(visits.querySelector('.report-summary')).toBeNull()
  })

  it('P2-E2 2단계: 예약 탭 노쇼·회복(관찰 중 표시)·미회복 차량 → S-07, 취소·노쇼 히트맵, 제안 대안·새 링크(R7 → 예약 현황, R13 → 정비·담당 탭)', async () => {
    const recovery = (observed, count, rate, pending) => ({ observed, count, rate, pending })
    respond = () => ok(REPORT({
      contacts: { ...REPORT().contacts, absentFollowUp: recovery(2, 1, 0.5, 1) },
      cancellations: { ...REPORT().cancellations, visitedWithin30Days: recovery(3, 2, 0.6667, 0), repeatVehicles: 1 },
      byWeekdayHourOutcome: [{ weekday: 'MONDAY', hour: 10, total: 5, canceled: 2, noShow: 1 }],
      noShows: {
        count: 1, firstVisitPlanned: 1, repeatVehicles: 2,
        contactedWithin7Days: recovery(1, 0, 0, 0), rebookedWithin14Days: recovery(1, 0, 0, 0), visitedWithin30Days: recovery(0, 0, null, 1),
        slotReused: 0, notRecovered: { count: 1, items: [{ vehicleId: 5, plateNumber: '78라0005', customerId: 5, customerName: '최지은', noShowDate: '2026-11-10' }] },
      },
      suggestions: [
        { id: 'R6', message: '노쇼 뒤 다시 예약·방문·연락이 없는 차량 1대가 있습니다.', evidence: { alternatives: ['일정 확인 연락', '메모만 남기기'] }, link: 'NO_SHOW_LIST' },
        { id: 'R7', message: '앞으로 7일 예약 중 반복 노쇼 차량 1대가 있습니다.', evidence: {}, link: 'UPCOMING' },
        { id: 'R13', message: '앞으로 7일 예약의 60%가 김정비에게 배정돼 있습니다.', evidence: {}, link: 'WORK_TAB' },
      ],
    }))
    await renderPage()
    const items = Array.from(document.querySelectorAll('.report-suggestions li'))
    expect(items[0].querySelector('.report-suggestions__alt').textContent).toBe('대안: 일정 확인 연락 · 메모만 남기기')
    expect(items[1].querySelector('a').getAttribute('href')).toBe('/')
    click(items[2].querySelector('button'))
    await settle()
    expect(tabButton('정비·담당').getAttribute('aria-selected')).toBe('true')

    click(tabButton('예약'))
    await settle()
    expect(sectionTitles()).toContain('요일·시간대별 취소·노쇼')
    expect(metric('노쇼').textContent).toContain('첫 방문 예정 1건')
    expect(metric('30일 안 방문').querySelector('strong').textContent).toBe('—')
    expect(metric('30일 안 방문').textContent).toContain('관찰 중 1건')
    expect(metric('취소 뒤 30일 안 방문').textContent).toContain('2건 / 관찰 3건')
    expect(metric('반복 취소 차량').querySelector('strong').textContent).toBe('1대')
    const link = Array.from(document.querySelectorAll('.report-list a')).find((a) => a.textContent === '최지은 · 78라0005')
    expect(link).toBeTruthy()
  })

  it('P2-E3: 정비·담당 탭(결과 비교·반복 교체 → S-07·거절 뒤 교체·재점검은 대상 목록·담당 부하), 차량 탭(모델명 그대로·제조사·연료 정보 없음·구간·누적 상위)', async () => {
    respond = () => ok(REPORT({
      maintenance: {
        byType: { REPLACE: 7, INSPECT: 0, EXTERNAL: 1, DECLINE: 1 }, previousByType: { REPLACE: 3, INSPECT: 0, EXTERNAL: 0, DECLINE: 2 },
        repeatReplacements: { count: 1, vehicles: 1, items: [{ vehicleId: 9, plateNumber: '99하9999', itemName: '엔진오일', previousDate: '2026-06-01', date: '2026-11-20' }] },
        declineFollowUp: { observed: 2, count: 1, rate: 0.5, pending: 3 },
      },
      assigneeLoads: [{ staffId: 2, name: '김정비', reserved: 3, inProgress: 1, completed: 10, noShow: 1, peakDate: '2026-12-01', peakCount: 3,
        byWeekday: { MONDAY: 4, TUESDAY: 2, WEDNESDAY: 2, THURSDAY: 3, FRIDAY: 2, SATURDAY: 2, SUNDAY: 1 } }],
      vehicles: {
        byModel: [{ model: '아반떼', vehicles: 2, visits: 3, records: 4 }, { model: null, vehicles: 1, visits: 1, records: 1 }], otherVisits: 0,
        yearBands: [{ from: 2015, to: 2019, sample: 5, items: [{ itemId: 1, name: '엔진오일', count: 5 }] }], hiddenYearBands: 1, unknownYear: 2,
        mileageBands: [], hiddenMileageBands: 0, unknownMileage: 0,
        top: [{ vehicleId: 7, plateNumber: '77가7777', model: '아반떼', visits: 5, records: 9, lastVisit: '2026-11-28' }], makerFuel: 'NOT_AVAILABLE',
      },
    }))
    await renderPage('/insights?tab=work')
    // #259: [담당별 예약 부하 | 담당별 배정] / [항목별 정비 기록 | 정비 결과와 후속]
    expect(sectionTitles()).toEqual(['담당별 예약 부하', '담당별 배정', '항목별 정비 기록', '정비 결과와 후속'])
    expect(metric('거절 뒤 90일 안 교체').textContent).toContain('관찰 중 3건')
    expect(Array.from(document.querySelectorAll('.report-list a')).find((a) => a.textContent === '99하9999 · 엔진오일').getAttribute('href'))
      .toBe('/vehicles/9')
    expect(Array.from(document.querySelectorAll('a')).find((a) => a.textContent === '대상 목록').getAttribute('href')).toBe('/targets')
    expect(document.body.textContent).toContain('업무 평가 아님')

    click(tabButton('차량'))
    await settle()
    expect(location.search).toBe('?tab=vehicles')
    expect(document.body.textContent).toContain('제조사·연료: 정보 없음')
    expect(Array.from(document.querySelectorAll('.viz-legend li, .viz-bars [aria-label], .report-table th')).some((n) => n.textContent === '모델명 미입력')).toBe(true)
    expect(document.body.textContent).toContain('2015~2019년식')
    expect(document.body.textContent).toContain('연식 미기록 교체 2건')
    expect(Array.from(document.querySelectorAll('.report-list a')).find((a) => a.textContent === '77가7777 · 아반떼')).toBeTruthy()
  })

  it('표본 적음(분모 5건 미만)·제안 없음, 실패 → 다시 불러오기(자동 재요청 없음)', async () => {
    respond = () => ok(REPORT({
      suggestions: [],
      reservations: { ...REPORT().reservations, total: 4, noShowRate: 0.25, pastReservations: 4 },
      visits: { ...REPORT().visits, visitedCustomers: 5, returningRate: 0.4 },
    }))
    await renderPage()
    expect(metric('취소율').querySelector('.report-metric__sample').textContent).toBe('표본 적음(4건)')
    expect(metric('노쇼율').querySelector('.report-metric__sample').textContent).toBe('표본 적음(4건)')
    expect(metric('노쇼율').querySelector('strong').textContent).toBe('25%')   // 비율은 숨기지 않는다
    expect(metric('재방문 고객').querySelector('.report-metric__sample')).toBeNull()   // 5건은 표본 적음 아님
    expect(document.body.textContent).not.toContain('10건 미만')
    expect(document.body.textContent).toContain('지금 조건에 맞는 제안이 없습니다.')
    cleanup()
    fetchMock.mockClear()
    respond = () => fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    await renderPage()
    expect(document.body.textContent).toContain('운영 분석을 불러오지 못했습니다.')
    expect(urls()).toHaveLength(1)
    respond = () => ok(REPORT())
    click(Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('다시 불러오기')))
    await settle()
    expect(metric('예약')).toBeDefined()
  })
})

describe('P2-E2 3단계 — 취소 사유 구성·연락 → 예약 연결 (계약 chagok-docs#335 issuecomment-7401267187)', () => {
  const phase3 = {
    cancelReasons: { canceled: 3, recorded: 2, notRecorded: 1, byReason: { CUSTOMER_SCHEDULE: 1, DONE_ELSEWHERE: 1, NOT_NEEDED: 0, SHOP_SCHEDULE: 0, OTHER: 0 } },
    contactReservations: { reservedContacts: 3, linked: 1, linkedRate: 0.3333, visited: 0, pending: 1 },
  }

  it('예약 탭: 사유를 고른 취소·미입력 건수와 사유별 표(원인 단정 안 함), 서버 값 그대로', async () => {
    respond = () => ok(REPORT(phase3))
    await renderPage('/insights?tab=reservations')
    await settle()
    const block = document.querySelector('.report-subblock')
    expect(block.textContent).toContain('사유를 고른 취소 2건 · 미입력 1건')
    expect(block.textContent).toContain('원인을 단정하지 않습니다')
    expect(block.textContent).toContain('다른 곳에서 정비')
  })

  it('고객·연락 탭: 「예약함」 연락에 연결된 예약 — 비율은 서버 값, 연결·방문·대기 건수(전환율 아님)', async () => {
    respond = () => ok(REPORT(phase3))
    await renderPage('/insights?tab=customers')
    await settle()
    const m = metric('「예약함」 연락에 연결된 예약')
    expect(m.textContent).toContain('33.3%')
    expect(m.textContent).toContain('1건 / 「예약함」 연락 3건 · 방문 완료 0건 · 대기 1건')
  })

  it('예전 응답(3단계 필드 없음)이면 두 묶음을 그리지 않는다', async () => {
    await renderPage('/insights?tab=reservations')
    await settle()
    expect(document.querySelector('.report-subblock')).toBeNull()
  })
})

describe('운영 분석 배치 (chagok-frontend#259)', () => {
  const suggestion = (n) => ({ id: `S${n}`, message: `제안 ${n}`, evidence: {}, link: 'WORK_TAB' })
  const messages = () => Array.from(document.querySelectorAll('.report-suggestions__message')).map((m) => m.textContent)
  const pagerButton = (label) => Array.from(document.querySelectorAll('.report-pager button')).find((b) => b.getAttribute('aria-label') === label)

  it('지금 확인할 것: 제목 바로 아래 줄 목록(#269), 한 열 3개 — 넘치면 [←]·[→](서버 순서), 3개 이하면 넘김 없음', async () => {
    respond = () => ok(REPORT({ suggestions: [1, 2, 3, 4, 5, 6].map(suggestion) }))
    await renderPage()
    const report = document.querySelector('.report')
    expect(report.firstElementChild.classList.contains('page-header')).toBe(true)
    expect(report.children[1].classList.contains('report-suggestions-slot')).toBe(true)
    expect(document.querySelector('.report-suggestions--rows')).not.toBeNull()
    expect(document.querySelector('.report-suggestions--cards')).toBeNull()
    expect(messages()).toEqual(['제안 1', '제안 2', '제안 3'])
    expect(document.querySelector('.report-pager__count').textContent).toBe('1 / 2')
    expect(Array.from(document.querySelectorAll('.report-pager button')).map((b) => b.textContent)).toEqual(['←', '→']) // 화살표(#269)
    expect(pagerButton('이전').getAttribute('aria-disabled')).toBe('true')
    click(pagerButton('이전'))
    expect(messages()).toEqual(['제안 1', '제안 2', '제안 3'])
    click(pagerButton('다음'))
    expect(messages()).toEqual(['제안 4', '제안 5', '제안 6'])
    expect(document.querySelector('.report-pager__count').textContent).toBe('2 / 2')
    expect(pagerButton('다음').getAttribute('aria-disabled')).toBe('true')
    click(pagerButton('이전'))
    expect(messages()).toEqual(['제안 1', '제안 2', '제안 3'])

    cleanup()
    respond = () => ok(REPORT({ suggestions: [1, 2, 3].map(suggestion) }))
    await renderPage()
    expect(messages()).toHaveLength(3)
    expect(document.querySelector('.report-pager')).toBeNull()
  })

  // 접기 4곳 중 3곳(노쇼와 회복은 아래 #269 시험) — 정비 결과와 후속·누적 방문이 많은 차량은 P2-E3 필드가 있을 때만 그려지므로 그 값을 넣는다
  const E3 = {
    maintenance: {
      byType: { REPLACE: 1, INSPECT: 0, EXTERNAL: 0, DECLINE: 0 }, previousByType: { REPLACE: 0, INSPECT: 0, EXTERNAL: 0, DECLINE: 0 },
      repeatReplacements: { count: 0, vehicles: 0, items: [] }, declineFollowUp: { observed: 0, count: 0, rate: null, pending: 0 },
    },
    vehicles: {
      byModel: [], otherVisits: 0, yearBands: [], hiddenYearBands: 0, unknownYear: 0, mileageBands: [], hiddenMileageBands: 0, unknownMileage: 0,
      top: [{ vehicleId: 7, plateNumber: '77가7777', model: '아반떼', visits: 5, records: 9, lastVisit: '2026-11-28' }], makerFuel: 'NOT_AVAILABLE',
    },
  }
  it.each([
    ['customers', /^취소 후 미재예약 \d+대$/],
    ['work', /^정비 결과와 후속$/],
    ['vehicles', /^누적 방문이 많은 차량$/],
  ])('접기(?tab=%s): 처음 펼침, 누르면 본문을 숨기고 제목은 남는다, 다시 누르면 펼침', async (tab, title) => {
    respond = () => ok(REPORT(E3))
    await renderPage(`/insights?tab=${tab}`)
    const folds = document.querySelectorAll('.report-fold')
    expect(folds).toHaveLength(1) // 탭마다 접기는 한 곳
    const fold = folds[0]
    expect(fold.getAttribute('aria-label')).toMatch(new RegExp(`${title.source.slice(0, -1)} 접기$`))
    expect(fold.getAttribute('aria-expanded')).toBe('true')
    const body = document.getElementById(fold.getAttribute('aria-controls'))
    expect(body.hidden).toBe(false)
    click(fold)
    expect(fold.getAttribute('aria-expanded')).toBe('false')
    expect(fold.textContent).toBe('펼치기')
    expect(body.hidden).toBe(true)
    expect(sectionTitles()).toContain(fold.getAttribute('aria-label').replace(/ 펼치기$/, ''))
    click(fold)
    expect(body.hidden).toBe(false)
  })

  const repeatItem = (k) => ({ vehicleId: k, plateNumber: `12가${String(k).padStart(4, '0')}`, itemName: '엔진오일', previousDate: '2026-07-10', date: '2026-12-04' })
  const listTexts = (section) => Array.from(section.querySelectorAll('.report-list li a')).map((a) => a.textContent)
  const listPager = (section, label) => Array.from(section.querySelectorAll('.report-list-pager button')).find((b) => b.getAttribute('aria-label') === label)

  it('정비 결과와 후속(#269): 접어도 비교 표·두 숫자는 남고, 차량 목록(5개씩)·대상 목록 안내·요약은 접힌다', async () => {
    respond = () => ok(REPORT({
      ...E3,
      maintenance: { ...E3.maintenance, repeatReplacements: { count: 7, vehicles: 7, items: [1, 2, 3, 4, 5, 6, 7].map(repeatItem) } },
    }))
    await renderPage('/insights?tab=work')
    const fold = document.querySelector('.report-fold')
    const section = fold.closest('section')
    const body = document.getElementById(fold.getAttribute('aria-controls'))
    expect(listTexts(section)).toHaveLength(5)
    expect(section.querySelector('.report-list-pager .report-pager__count').textContent).toBe('1 / 2')
    click(listPager(section, '다음'))
    expect(listTexts(section)).toEqual(['12가0006 · 엔진오일', '12가0007 · 엔진오일'])
    click(fold)
    expect(body.hidden).toBe(true)
    for (const el of [section.querySelector('table'), section.querySelector('.report-metrics'), section.querySelector('.report-section__note')]) {
      expect(el.closest('[hidden]')).toBeNull() // 접어도 남음
    }
    expect(body.contains(section.querySelector('.report-list'))).toBe(true) // 차량 목록은 접힘
    expect(body.contains(section.querySelector('.report-list-pager'))).toBe(true)
  })

  it('노쇼와 회복(#269): 접기 — 숫자는 남고 차량 목록만 접힘, 목록은 5개씩', async () => {
    respond = () => ok(REPORT({
      noShows: {
        count: 6, firstVisitPlanned: 0, repeatVehicles: 0, slotReused: 0,
        contactedWithin7Days: { observed: 6, count: 0, rate: 0, pending: 0 },
        rebookedWithin14Days: { observed: 6, count: 0, rate: 0, pending: 0 },
        visitedWithin30Days: { observed: 6, count: 0, rate: 0, pending: 0 },
        notRecovered: { count: 6, items: [1, 2, 3, 4, 5, 6].map((k) => ({ vehicleId: k, plateNumber: `78라000${k}`, customerName: `고객${k}`, customerId: k, noShowDate: '2026-11-17' })) },
      },
    }))
    await renderPage('/insights?tab=reservations')
    const fold = Array.from(document.querySelectorAll('.report-fold')).find((b) => b.getAttribute('aria-label') === '노쇼와 회복 접기')
    const section = fold.closest('section')
    expect(listTexts(section)).toHaveLength(5)
    click(listPager(section, '다음'))
    expect(listTexts(section)).toEqual(['고객6 · 78라0006'])
    click(fold)
    expect(section.querySelector('.report-metrics').closest('[hidden]')).toBeNull()
    expect(section.querySelector('.report-list').closest('[hidden]')).not.toBeNull()
  })

  it('취소 후 미재예약(#269): 차량 목록 10개씩', async () => {
    const base = REPORT({})
    respond = () => ok(REPORT({
      canceledNotRebooked: {
        ...base.canceledNotRebooked,
        count: 12,
        items: Array.from({ length: 12 }, (_, k) => ({ vehicleId: k + 1, plateNumber: `56다${String(k + 1).padStart(4, '0')}`, customerName: `고객${k + 1}`, customerId: k + 1, canceledReservationDate: '2026-12-01' })),
      },
    }))
    await renderPage('/insights?tab=customers')
    const section = document.querySelector('.report-fold').closest('section')
    expect(listTexts(section)).toHaveLength(10)
    click(listPager(section, '다음'))
    expect(listTexts(section)).toHaveLength(2)
  })
})

