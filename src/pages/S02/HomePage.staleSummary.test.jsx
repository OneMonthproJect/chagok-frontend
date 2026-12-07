// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import HomePage from './HomePage.jsx'

// #288 m9: 홈을 열어 둔 채 자정을 넘기면 공유 요약(04)이 어제 값으로 남는다.
// [오늘 예약] 카드를 누른 그 시점에 요약 날짜가 오늘이 아니면 한 번 다시 부른다(타이머·주기 호출 없음, 05 POL-125).
// 카드 말고 「오늘 예약」 패널을 여는 다른 길(월 보기 오늘 칸·날짜 이동·「내 담당」 끄기)도 같다.

let fetchMock

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-23T05:00:00Z')) // 서울 11-23 14:00
  fetchMock = vi.fn((url) => {
    if (url === '/api/me') return Promise.resolve(ok({ staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터' }))
    if (url === '/api/home') return Promise.resolve(ok({ date: '2026-11-23', todayReservationCount: 0, todayContactCount: 0, todayReservations: [] }))
    if (url.startsWith('/api/reservations?')) return Promise.resolve(ok({ from: 'x', to: 'x', items: [] }))
    if (url.startsWith('/api/reservations/summary?')) return Promise.resolve(ok({ from: 'x', to: 'x', items: [] }))
    return Promise.resolve(fail(404, 'NOT_FOUND', '찾을 수 없습니다.'))
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const homeCalls = () => fetchMock.mock.calls.filter(([url]) => url === '/api/home').length
const todayCard = () => document.querySelector('.summary-card--button')

async function renderHome(entry = '/') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/" element={<HomePage />} />
      </Routes>
    </MemoryRouter>,
  )
  await settle()
}

describe('S-02 오늘 요약 자정 갱신 (#288 m9)', () => {
  it('요약 날짜가 오늘이면 [오늘 예약] 카드를 눌러도 다시 부르지 않는다', async () => {
    await renderHome()
    expect(homeCalls()).toBe(1)
    click(todayCard())
    await settle()
    expect(homeCalls()).toBe(1)
  })

  it('자정을 넘긴 뒤 [오늘 예약] 카드를 누르면 그때 한 번 다시 부른다', async () => {
    await renderHome()
    expect(homeCalls()).toBe(1)
    vi.setSystemTime(new Date('2026-11-23T15:10:00Z')) // 서울 11-24 00:10 — 시간만 흘렀고 요청은 없다(타이머 없음)
    await settle()
    expect(homeCalls()).toBe(1)
    click(todayCard())
    await settle()
    expect(homeCalls()).toBe(2)
  })

  it('자정을 넘긴 뒤 월 보기에서 오늘 칸을 눌러 「오늘 예약」 패널을 열면 그때 한 번 다시 부른다', async () => {
    await renderHome('/?view=month')
    expect(homeCalls()).toBe(1)
    vi.setSystemTime(new Date('2026-11-23T15:10:00Z')) // 서울 11-24 00:10 — 화면은 아직 11-23을 오늘로 그린 채다
    await settle()
    click(document.querySelector('.mcal-day.is-today'))
    await settle()
    expect(homeCalls()).toBe(2)
    expect(document.body.textContent).toContain('오늘 예약')
  })

  it('자정을 넘긴 뒤 「내 담당만」을 꺼 그날 목록이 「오늘 예약」 패널로 바뀌면 그때 한 번 다시 부른다', async () => {
    await renderHome('/?view=month&mine=1&list=day')
    expect(homeCalls()).toBe(1)
    vi.setSystemTime(new Date('2026-11-23T15:10:00Z'))
    await settle()
    click(document.querySelector('.home-mine__switch'))
    await settle()
    expect(homeCalls()).toBe(2)
  })

  it('요약 날짜가 오늘이면 월 보기 오늘 칸을 눌러도 다시 부르지 않는다', async () => {
    await renderHome('/?view=month')
    click(document.querySelector('.mcal-day.is-today'))
    await settle()
    expect(homeCalls()).toBe(1)
  })
})
