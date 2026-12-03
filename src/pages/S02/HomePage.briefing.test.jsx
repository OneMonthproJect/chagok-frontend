// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import HomePage from './HomePage.jsx'

// P1-보완 04 (chagok-docs#317): S-02 「오늘 운영 브리핑」(API 57)은 사장에게만 — 정비사면 57을 부르지도 그리지도 않는다(막는 것은 서버 403).
// 업무 6종은 서버 순서·건수 그대로, 대상 줄 이동(처리 필요 → 그 날짜·그 예약 패널, 재점검·취소 → S-07, 연락 후 미예약 → S-06, 외 n건 → S-04),
// 공백 7일의 「적음」 글자, 실패 → 다시 불러오기(자동 재요청 없음).

let fetchMock
let location
let me
let briefing

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

const task = (key, count, items = [], extra = {}) => ({
  key, count, targetCount: count, unit: 'CUSTOMER', reason: `${key} 이유`, items, ...extra,
})
const item = (n, extra = {}) => ({
  reservationId: null, customerId: n, customerName: `고객${n}`, vehicleId: n, plateNumber: `12가000${n}`, date: '2026-11-20', ...extra,
})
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
  me = { staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터' }
  briefing = () => ok(BRIEFING)
  fetchMock = vi.fn((url) => {
    if (url === '/api/me') return Promise.resolve(ok(me))
    if (url === '/api/home') return Promise.resolve(ok({ date: '2026-11-23', todayReservationCount: 0, todayContactCount: 0, todayReservations: [] }))
    if (url === '/api/insights/briefing') return Promise.resolve(briefing())
    if (url.startsWith('/api/reservations?')) return Promise.resolve(ok({ from: 'x', to: 'x', items: [] }))
    if (url.startsWith('/api/reservations/summary?')) return Promise.resolve(ok({ from: 'x', to: 'x', items: [] }))
    return Promise.resolve(fail(404, 'NOT_FOUND', '찾을 수 없습니다.'))
  })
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

async function renderHome() {
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="*" element={<p>다른 화면</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}

const card = () => document.querySelector('.briefing')
const taskEl = (key) => document.querySelector(`.briefing-task[data-key="${key}"]`)
const briefingCalls = () => fetchMock.mock.calls.filter(([url]) => url === '/api/insights/briefing')

describe('S-02 오늘 운영 브리핑 (P1-보완 04)', () => {
  it('정비사에게는 57을 부르지 않고 카드도 없다', async () => {
    me = { ...me, staffId: 2, role: 'MECHANIC' }
    await renderHome()
    expect(card()).toBeNull()
    expect(briefingCalls()).toHaveLength(0)
  })

  it('사장: 업무 6종을 서버 순서·건수 그대로, 0건은 「해당 없음」, 고객 합집합 수, 운영 분석 링크', async () => {
    await renderHome()
    expect(briefingCalls()).toHaveLength(1)
    expect(Array.from(document.querySelectorAll('.briefing-task')).map((el) => el.dataset.key)).toEqual(BRIEFING.tasks.map((t) => t.key))
    expect(card().textContent).toContain('오늘 확인할 고객 6명')
    expect(taskEl('DUE_NOT_CONTACTED').querySelector('.briefing-task__count').textContent).toBe('차량 5대 · 고객 4명')
    expect(taskEl('SOON_NOT_CONTACTED').textContent).toContain('해당 없음')
    expect(card().querySelector('.briefing__report').getAttribute('href')).toBe('/insights')
  })

  it('대상 줄은 3건까지 + 「외 n건」(재점검은 S-04), 이동 주소는 업무마다 다르다', async () => {
    await renderHome()
    const due = taskEl('DUE_NOT_CONTACTED')
    const links = Array.from(due.querySelectorAll('.briefing-task__items a'))
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/vehicles/1', '/vehicles/2', '/vehicles/3', '/targets'])
    expect(links[3].textContent).toBe('외 2건')
    expect(taskEl('PAST_DUE_RESERVATION').querySelector('a').getAttribute('href')).toBe('/?date=2026-11-22&reservation=77')
    expect(taskEl('CONTACTED_NO_RESERVATION').querySelector('a').getAttribute('href')).toBe('/customers/6')
    expect(taskEl('CANCELED_NOT_REBOOKED').querySelector('a').getAttribute('href')).toBe('/vehicles/7')
    click(taskEl('CONTACTED_NO_RESERVATION').querySelector('a'))
    expect(location.pathname).toBe('/customers/6')
  })

  it('공백 7일: 가장 적은 날에 「적음」 글자(색만으로 구분하지 않음)와 안내 문구', async () => {
    await renderHome()
    const low = Array.from(document.querySelectorAll('.briefing-slots__days li.is-low'))
    expect(low).toHaveLength(1)
    expect(low[0].textContent).toContain('11.25')
    expect(low[0].textContent).toContain('적음')
    expect(card().textContent).toContain('「예약 가능」이 아니라')
    expect(card().querySelector('.briefing-slots__hint').textContent).toContain('재점검 방문')
  })

  it('57 실패 → 안내 + 다시 불러오기(자동으로 다시 부르지 않음)', async () => {
    briefing = () => fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    await renderHome()
    expect(card().textContent).toContain('운영 브리핑을 불러오지 못했습니다.')
    expect(briefingCalls()).toHaveLength(1)
    briefing = () => ok(BRIEFING)
    click(Array.from(card().querySelectorAll('button')).find((b) => b.textContent.includes('다시 불러오기')))
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(briefingCalls()).toHaveLength(2)
    expect(document.querySelectorAll('.briefing-task')).toHaveLength(6)
  })
})
