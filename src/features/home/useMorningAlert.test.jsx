// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import { useMorningAlert } from './useMorningAlert'
import { MORNING_ALERT_KEY, loadSettings } from './morningAlert'

// F-NTF-01 실행 (04 9장, chagok-frontend#115): 차례면 04를 불러 「오늘 연락할 고객 N명」, 0명이면 생략, 하루 1회, 누르면 onOpen(S-04).
// 시각은 서울 2026-12-01 09:00(= 00:00Z)로 고정한다. Notification은 시험용 대역.
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const home = (todayContactCount) => json(200, { success: true, data: { date: '2026-12-01', todayReservationCount: 2, todayContactCount, todayReservations: [] }, error: null })
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))

class FakeNotification {
  static permission = 'granted'
  static created = []
  constructor(title, options) {
    this.title = title
    this.options = options
    this.onclick = null
    this.close = vi.fn()
    FakeNotification.created.push(this)
  }
}

function Probe({ enabled, onOpen }) {
  useMorningAlert(enabled, onOpen)
  return null
}

let fetchMock
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date('2026-12-01T00:00:00Z')) // 서울 09:00
  FakeNotification.permission = 'granted'
  FakeNotification.created = []
  vi.stubGlobal('Notification', FakeNotification)
  fetchMock = vi.fn(() => Promise.resolve(home(5)))
  vi.stubGlobal('fetch', fetchMock)
  localStorage.setItem(MORNING_ALERT_KEY, JSON.stringify({ enabled: true, time: '08:00', lastCheckedDate: null }))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useMorningAlert', () => {
  it('차례면 04를 한 번 불러 알리고, 오늘 판단함을 저장한다. 1분 뒤에도 다시 알리지 않는다', async () => {
    render(<Probe enabled onOpen={() => {}} />)
    await settle()
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/home'])
    expect(FakeNotification.created).toHaveLength(1)
    expect(FakeNotification.created[0].options.body).toBe('오늘 연락할 고객 5명')
    expect(loadSettings().lastCheckedDate).toBe('2026-12-01')

    act(() => { vi.advanceTimersByTime(60_000) })
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(FakeNotification.created).toHaveLength(1)
  })

  it('알림을 누르면 onOpen(→ S-04)', async () => {
    const onOpen = vi.fn()
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
    render(<Probe enabled onOpen={onOpen} />)
    await settle()
    act(() => { FakeNotification.created[0].onclick() })
    expect(focus).toHaveBeenCalled()
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('0명이면 알리지 않는다(판단은 저장)', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(home(0)))
    render(<Probe enabled onOpen={() => {}} />)
    await settle()
    expect(FakeNotification.created).toHaveLength(0)
    expect(loadSettings().lastCheckedDate).toBe('2026-12-01')
  })

  it('설정 시각 전이면 부르지 않다가, 시각이 지나면 1분 판단에서 알린다', async () => {
    localStorage.setItem(MORNING_ALERT_KEY, JSON.stringify({ enabled: true, time: '09:30', lastCheckedDate: null }))
    render(<Probe enabled onOpen={() => {}} />)
    await settle()
    expect(fetchMock).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(30 * 60_000) })
    await settle()
    expect(FakeNotification.created).toHaveLength(1)
  })

  it('사장이 아니면(enabled false)·알림 거부면 아무것도 하지 않는다', async () => {
    render(<Probe enabled={false} onOpen={() => {}} />)
    await settle()
    cleanup()
    FakeNotification.permission = 'denied'
    render(<Probe enabled onOpen={() => {}} />)
    await settle()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(FakeNotification.created).toHaveLength(0)
  })

  it('04 실패면 알리지 않고, 오늘은 다시 부르지 않는다 (POL-125)', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json(500, { success: false, data: null, error: { code: 'INTERNAL_ERROR', message: '오류', fieldErrors: [], details: null } })))
    render(<Probe enabled onOpen={() => {}} />)
    await settle()
    act(() => { vi.advanceTimersByTime(5 * 60_000) })
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(FakeNotification.created).toHaveLength(0)
  })

  it('저장소에 쓸 수 없으면 04를 부르지 않는다(하루 1회를 지킬 수 없음)', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceeded') })
    render(<Probe enabled onOpen={() => {}} />)
    await settle()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(FakeNotification.created).toHaveLength(0)
    setItem.mockRestore()
  })

  it('탭이 다시 보이면(visibilitychange) 바로 판단한다', async () => {
    localStorage.setItem(MORNING_ALERT_KEY, JSON.stringify({ enabled: true, time: '09:30', lastCheckedDate: null }))
    render(<Probe enabled onOpen={() => {}} />)
    await settle()
    expect(fetchMock).not.toHaveBeenCalled()
    vi.setSystemTime(new Date('2026-12-01T00:31:00Z')) // 서울 09:31, 타이머는 돌리지 않음
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    await settle()
    expect(FakeNotification.created).toHaveLength(1)
  })
})
