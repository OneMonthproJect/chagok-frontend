// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import BriefingPage from './BriefingPage.jsx'

// 「오늘 운영 브리핑」 (P1-보완 04, API 57, 사장 전용 — 사용자 결정 2026-12-03: 예약 현황에서 빼고 별도 메뉴).
// 배치 #226(2×2·쪽넘김·요약 바·7일 막대), 업무는 서버 순서·건수 그대로, 0건은 「해당 없음」, 대상 줄 이동(처리 필요 → 그 예약 패널,
// 재점검·취소 → S-07, 연락 후 미예약 → S-06, 외 n건 → S-04), 예약 적은 날 「적음」 글자, 실패 → 다시 불러오기.
// P2-E2 57 확장(chagok-docs#335 issuecomment-7406155741): 오늘 먼저(topTask)·노쇼 후 미예약 카드·요약 바 today·재고·7일 휴무.

let fetchMock
let location
let briefing

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

const task = (key, count, items = [], extra = {}) => ({ key, count, targetCount: count, unit: 'CUSTOMER', reason: `${key} 이유`, items, ...extra })
const item = (n, extra = {}) => ({ reservationId: null, customerId: n, customerName: `고객${n}`, vehicleId: n, plateNumber: `12가000${n}`, date: '2026-11-20', ...extra })
const BRIEFING = {
  date: '2026-11-23',
  today: { byStatus: { RESERVED: 1, IN_PROGRESS: 1, COMPLETED: 0, CANCELED: 1, NO_SHOW: 0 }, contacts: 3 },
  tasks: [
    task('PAST_DUE_RESERVATION', 1, [item(9, { reservationId: 77, date: '2026-11-22' })], { unit: 'RESERVATION' }),
    task('DUE_NOT_CONTACTED', 5, [item(1), item(2), item(3), item(4), item(5)], { targetCount: 4 }),
    task('SOON_NOT_CONTACTED', 0),
    task('CONTACTED_NO_RESERVATION', 1, [item(6)]),
    task('CANCELED_NOT_REBOOKED', 1, [item(7)], { unit: 'VEHICLE' }),
    task('NO_SHOW_NOT_FOLLOWED', 1, [item(8, { date: '2026-11-18' })], { unit: 'VEHICLE' }),
    task('TODAY_RESERVATIONS', 2, [], { unit: 'RESERVATION', targetCount: 0 }),
  ],
  topTask: 'PAST_DUE_RESERVATION',
  distinctCustomerCount: 6,
  inventory: { total: 12, out: 1, low: 2 },
  slots: {
    days: [
      { date: '2026-11-24', count: 2, closed: false }, { date: '2026-11-25', count: 0, closed: false }, { date: '2026-11-26', count: 1, closed: false },
      { date: '2026-11-27', count: 3, closed: false }, { date: '2026-11-28', count: 1, closed: false }, { date: '2026-11-29', count: 0, closed: true },
      { date: '2026-11-30', count: 2, closed: false },
    ],
    lowest: ['2026-11-25'],
    hint: '등록 예약이 적은 날에 재점검 방문을 제안해 볼 수 있습니다.',
  },
}

beforeEach(() => {
  briefing = () => ok(BRIEFING)
  fetchMock = vi.fn(() => Promise.resolve(briefing()))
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

async function renderPage() {
  render(
    <MemoryRouter initialEntries={['/briefing']}>
      <Routes>
        <Route path="/briefing" element={<BriefingPage />} />
        <Route path="*" element={<p>다른 화면</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}

const taskEl = (key) => document.querySelector(`.briefing-task[data-key="${key}"]`)

describe('오늘 운영 브리핑 (P1-보완 04, 배치 #226)', () => {
  it('57을 한 번 부르고 머리에 고객 합집합 수·(i) 안내, 업무는 서버 순서·건수 그대로, 운영 분석 링크', async () => {
    await renderPage()
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/insights/briefing'])
    expect(document.querySelector('h1').textContent).toBe('오늘 운영 브리핑')
    expect(document.querySelector('.briefing-page__summary').textContent).toContain('지금 바로 확인해야 할 고객이 6명 있습니다. (중복 제외)')
    expect(document.querySelector('.briefing-page__summary [role="tooltip"]').textContent).toContain('오늘 먼저 확인할 업무를 급한 순서대로')
    expect(document.querySelector('.briefing__total').textContent).toBe('전체 9건')
    // 도래 미연락이 1건 이상이면 2×2 위 전체 폭 카드, 나머지 5종은 서버 순서 그대로 2열(홀수면 마지막 카드가 한 줄 전체)
    expect(Array.from(document.querySelectorAll('.briefing-task')).map((el) => el.dataset.key)).toEqual([
      'DUE_NOT_CONTACTED', 'PAST_DUE_RESERVATION', 'SOON_NOT_CONTACTED', 'CONTACTED_NO_RESERVATION', 'CANCELED_NOT_REBOOKED',
      'NO_SHOW_NOT_FOLLOWED',
    ])
    expect(taskEl('DUE_NOT_CONTACTED').classList.contains('is-wide')).toBe(true)
    expect(taskEl('DUE_NOT_CONTACTED').querySelector('.briefing-task__count').textContent).toBe('5대 · 4명')
    expect(taskEl('SOON_NOT_CONTACTED').textContent).toContain('해당 없음')
    expect(taskEl('PAST_DUE_RESERVATION').querySelector('h3').textContent).toBe('미처리 예약 (방문/노쇼 확인)')
    // 판정 문구는 (?) 설명 안
    expect(taskEl('PAST_DUE_RESERVATION').querySelector('[role="tooltip"]').textContent).toBe('PAST_DUE_RESERVATION 이유')
    expect(document.querySelector('.briefing-page__report').getAttribute('href')).toBe('/insights')
    // 오늘 예약은 요약 바에 건수 + 자세히 보기(S-02)
    expect(document.querySelector('.briefing-bar__today').textContent).toContain('오늘 정상 예약: 2건')
    expect(document.querySelector('.briefing-bar__more').getAttribute('href')).toBe('/')
  })

  it('카드 한 쪽 3건, 4건 이상이면 쪽넘김(1/2 → 2/2), 이동 주소는 업무마다 다르다, 상대 기한 글자', async () => {
    await renderPage()
    const due = taskEl('DUE_NOT_CONTACTED')
    const hrefs = () => Array.from(due.querySelectorAll('.briefing-row a')).map((a) => a.getAttribute('href'))
    expect(hrefs()).toEqual(['/vehicles/1', '/vehicles/2', '/vehicles/3'])
    expect(due.querySelector('.briefing-pager span').textContent).toBe('1/2')
    click(due.querySelector('button[aria-label="다음 쪽"]'))
    expect(hrefs()).toEqual(['/vehicles/4', '/vehicles/5'])
    expect(due.querySelector('.briefing-pager span').textContent).toBe('2/2')
    expect(due.querySelector('button[aria-label="다음 쪽"]').disabled).toBe(true)
    expect(due.querySelector('.briefing-badge').textContent).toBe('D+3 경과')
    // 3건 이하는 쪽넘김 없음
    expect(taskEl('PAST_DUE_RESERVATION').querySelector('.briefing-pager')).toBeNull()
    expect(taskEl('PAST_DUE_RESERVATION').querySelector('a').getAttribute('href')).toBe('/?date=2026-11-22&reservation=77')
    expect(taskEl('PAST_DUE_RESERVATION').querySelector('.briefing-badge').textContent).toBe('D+1 경과')
    expect(taskEl('CONTACTED_NO_RESERVATION').querySelector('.briefing-badge').textContent).toBe('3일 전')
    expect(taskEl('CANCELED_NOT_REBOOKED').querySelector('a').getAttribute('href')).toBe('/vehicles/7')
    click(taskEl('CONTACTED_NO_RESERVATION').querySelector('a'))
    expect(location.pathname).toBe('/customers/6')
  })

  it('서버가 준 줄보다 건수가 많으면 「외 n건」(재점검은 S-04), 도래 미연락 0건이면 요약 바에 「해당 없음」', async () => {
    briefing = () => ok({
      ...BRIEFING,
      tasks: BRIEFING.tasks.map((t) => {
        if (t.key === 'DUE_NOT_CONTACTED') return task('DUE_NOT_CONTACTED', 0)
        if (t.key === 'SOON_NOT_CONTACTED') return task('SOON_NOT_CONTACTED', 22, [item(1), item(2)], { targetCount: 20 })
        return t
      }),
    })
    await renderPage()
    expect(taskEl('DUE_NOT_CONTACTED')).toBeNull()
    expect(document.querySelector('.briefing-bar').textContent).toContain('재점검 도래·미연락: 해당 없음 (0건)')
    const more = taskEl('SOON_NOT_CONTACTED').querySelector('.briefing-task__more a')
    expect(more.textContent).toBe('외 20건')
    expect(more.getAttribute('href')).toBe('/targets')
  })

  it('향후 7일: 건수·막대, 가장 적은 날 「적음」 글자(색만으로 구분하지 않음), 「예약 가능」이 아니라는 안내·제안 문구', async () => {
    await renderPage()
    expect(document.querySelectorAll('.briefing-slots__days li')).toHaveLength(7)
    expect(document.querySelectorAll('.briefing-slots__bar')).toHaveLength(7)
    const low = Array.from(document.querySelectorAll('.briefing-slots__days li.is-low'))
    expect(low).toHaveLength(1)
    expect(low[0].textContent).toContain('11.25')
    expect(low[0].textContent).toContain('적음')
    expect(document.body.textContent).not.toContain('여유')
    expect(document.body.textContent).toContain('「예약 가능」이 아니라')
    expect(document.querySelector('.briefing-slots__hint').textContent).toContain('재점검 방문')
  })

  it('57 실패 → 안내 + 다시 불러오기(자동으로 다시 부르지 않음)', async () => {
    briefing = () => fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    await renderPage()
    expect(document.body.textContent).toContain('운영 브리핑을 불러오지 못했습니다.')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    briefing = () => ok(BRIEFING)
    click(Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('다시 불러오기')))
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(document.querySelectorAll('.briefing-task')).toHaveLength(6)
  })
})

describe('오늘 운영 브리핑 P2-E2 확장 (57, chagok-docs#335 issuecomment-7406155741)', () => {
  it('머리 「오늘 먼저: {업무 이름} {카드와 같은 건수 글자}」는 서버 topTask 그대로, 누르면 그 업무 카드로 초점', async () => {
    await renderPage()
    const first = document.querySelector('.briefing-first')
    expect(first.dataset.key).toBe('PAST_DUE_RESERVATION')
    expect(first.textContent).toContain('오늘 먼저:')
    expect(first.textContent).toContain('미처리 예약 (방문/노쇼 확인) 1건')
    // 업무 카드보다 먼저 보인다
    expect(first.compareDocumentPosition(taskEl('DUE_NOT_CONTACTED')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    click(first.querySelector('button'))
    expect(document.activeElement).toBe(taskEl('PAST_DUE_RESERVATION'))
  })

  it('건수 글자는 그 업무 카드와 같은 단위 — 차량 업무 「n대」, 재점검 「n대 · n명」(사용자 결정 2026-12-05)', async () => {
    briefing = () => ok({ ...BRIEFING, topTask: 'NO_SHOW_NOT_FOLLOWED' })
    await renderPage()
    const first = document.querySelector('.briefing-first')
    expect(first.textContent).toContain('노쇼 후 미예약 1대')
    expect(first.textContent).toContain(taskEl('NO_SHOW_NOT_FOLLOWED').querySelector('.briefing-task__count').textContent)
    cleanup()
    briefing = () => ok({ ...BRIEFING, topTask: 'DUE_NOT_CONTACTED' })
    await renderPage()
    const due = taskEl('DUE_NOT_CONTACTED').querySelector('.briefing-task__count').textContent
    expect(due).toMatch(/대 · \d+명$/)
    expect(document.querySelector('.briefing-first').textContent).toContain(due)
  })

  it('topTask가 null이면 「오늘 먼저」 줄이 없다(화면이 다시 고르지 않음)', async () => {
    briefing = () => ok({ ...BRIEFING, topTask: null })
    await renderPage()
    expect(document.querySelector('.briefing-first')).toBeNull()
    expect(document.querySelector('.briefing').textContent).not.toContain('오늘 먼저')
  })

  it('「노쇼 후 미예약」 카드: 서버 순서(취소 후 미예약 다음), 대수·n일 전, 줄 → S-07, 0건이면 「해당 없음」', async () => {
    await renderPage()
    const el = taskEl('NO_SHOW_NOT_FOLLOWED')
    expect(el.querySelector('h3').textContent).toBe('노쇼 후 미예약')
    expect(el.querySelector('.briefing-task__count').textContent).toBe('1대')
    expect(el.querySelector('.briefing-badge').textContent).toBe('5일 전')
    expect(el.querySelector('a').getAttribute('href')).toBe('/vehicles/8')
    expect(el.querySelector('[role="tooltip"]').textContent).toBe('NO_SHOW_NOT_FOLLOWED 이유')
    cleanup()
    briefing = () => ok({ ...BRIEFING, tasks: BRIEFING.tasks.map((t) => (t.key === 'NO_SHOW_NOT_FOLLOWED' ? task('NO_SHOW_NOT_FOLLOWED', 0, [], { unit: 'VEHICLE' }) : t)) })
    await renderPage()
    expect(taskEl('NO_SHOW_NOT_FOLLOWED').textContent).toContain('해당 없음')
  })

  it('요약 바: 오늘 상태별 건수·연락 수는 today 그대로, 재고 품절·부족 + 재고관리(S-14)', async () => {
    await renderPage()
    const status = document.querySelector('.briefing-bar__status')
    // 화면 읽기용 머리 「오늘 예약 상태:」는 숨은 글자(role 없는 span에 aria-label을 달지 않음, ARIA 1.2)
    expect(status.querySelector('.visually-hidden').textContent).toBe('오늘 예약 상태: ')
    expect(status.hasAttribute('aria-label')).toBe(false)
    expect(status.textContent).toBe('오늘 예약 상태: 예약 1 · 진행중 1 · 방문 완료 0 · 취소 1 · 노쇼 0 · 연락 3건')
    const inv = document.querySelector('.briefing-bar__inventory')
    expect(inv.textContent).toContain('재고 품절 1 · 부족 2')
    expect(inv.querySelector('a').getAttribute('href')).toBe('/inventory')
  })

  it('재고 total 0이면 재고 칸을 숨긴다', async () => {
    briefing = () => ok({ ...BRIEFING, inventory: { total: 0, out: 0, low: 0 } })
    await renderPage()
    expect(document.querySelector('.briefing-bar__inventory')).toBeNull()
    expect(document.body.textContent).not.toContain('재고 품절')
  })

  it('LIMIT: BE#233 머지 전 응답(today·inventory·closed 없음)이어도 화면이 깨지지 않고 그 칸만 숨긴다', async () => {
    const old = { ...BRIEFING, slots: { ...BRIEFING.slots, days: BRIEFING.slots.days.map((d) => ({ date: d.date, count: d.count })) } }
    delete old.today
    delete old.inventory
    briefing = () => ok(old)
    await renderPage()
    expect(document.querySelector('.briefing-bar__status')).toBeNull()
    expect(document.querySelector('.briefing-bar__inventory')).toBeNull()
    expect(document.querySelector('.briefing-slots__days li.is-closed')).toBeNull()
    expect(document.querySelectorAll('.briefing-slots__days li')).toHaveLength(7)
  })

  it('향후 7일: closed 날은 「휴무」 글자, 「적음」은 서버 lowest 그대로(휴무 날엔 없음)', async () => {
    await renderPage()
    const closed = Array.from(document.querySelectorAll('.briefing-slots__days li.is-closed'))
    expect(closed).toHaveLength(1)
    expect(closed[0].textContent).toContain('11.29')
    expect(closed[0].textContent).toContain('휴무')
    expect(closed[0].textContent).not.toContain('적음')
    expect(document.querySelectorAll('.briefing-slots__days li.is-low')).toHaveLength(1)
  })

  it('7일이 모두 휴무면(lowest 빈 배열) 「적음」 없이 모두 「휴무」', async () => {
    briefing = () => ok({
      ...BRIEFING,
      slots: { ...BRIEFING.slots, days: BRIEFING.slots.days.map((d) => ({ ...d, closed: true })), lowest: [], hint: null },
    })
    await renderPage()
    expect(document.querySelectorAll('.briefing-slots__days li.is-closed')).toHaveLength(7)
    expect(document.querySelectorAll('.briefing-slots__tag.is-closed')).toHaveLength(7)
    expect(document.querySelector('.briefing-slots__days li.is-low')).toBeNull()
    expect(document.querySelector('.briefing-slots').textContent).not.toContain('적음')
  })
})
