// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import BriefingPage from './BriefingPage.jsx'

// 「오늘 운영 브리핑」 (P1-보완 04, API 57, 사장 전용 — 사용자 결정 2026-12-03: 예약 현황에서 빼고 별도 메뉴).
// 배치 #226(2×2·쪽넘김·요약 바·7일 막대), 업무는 서버 순서·건수 그대로, 0건은 「해당 없음」, 대상 줄 이동(처리 필요 → 그 예약 패널,
// 재점검·취소 → S-07, 연락 후 미예약 → S-06, 외 n건 → S-04), 예약 적은 날 「적음」 글자, 실패 → 다시 불러오기.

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
  tasks: [
    task('PAST_DUE_RESERVATION', 1, [item(9, { reservationId: 77, date: '2026-11-22' })], { unit: 'RESERVATION' }),
    task('DUE_NOT_CONTACTED', 5, [item(1), item(2), item(3), item(4), item(5)], { targetCount: 4 }),
    task('SOON_NOT_CONTACTED', 0),
    task('CONTACTED_NO_RESERVATION', 1, [item(6)]),
    task('CANCELED_NOT_REBOOKED', 1, [item(7)], { unit: 'VEHICLE' }),
    task('TODAY_RESERVATIONS', 2, [], { unit: 'RESERVATION', targetCount: 0 }),
  ],
  distinctCustomerCount: 6,
  slots: {
    days: [
      { date: '2026-11-24', count: 2 }, { date: '2026-11-25', count: 0 }, { date: '2026-11-26', count: 1 },
      { date: '2026-11-27', count: 3 }, { date: '2026-11-28', count: 1 }, { date: '2026-11-29', count: 4 }, { date: '2026-11-30', count: 2 },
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
    expect(document.querySelector('.briefing__total').textContent).toBe('전체 8건')
    // 도래 미연락이 1건 이상이면 2×2 위 전체 폭 카드, 나머지 4종은 서버 순서 그대로 2×2
    expect(Array.from(document.querySelectorAll('.briefing-task')).map((el) => el.dataset.key)).toEqual([
      'DUE_NOT_CONTACTED', 'PAST_DUE_RESERVATION', 'SOON_NOT_CONTACTED', 'CONTACTED_NO_RESERVATION', 'CANCELED_NOT_REBOOKED',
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
    expect(document.querySelectorAll('.briefing-task')).toHaveLength(5)
  })
})
