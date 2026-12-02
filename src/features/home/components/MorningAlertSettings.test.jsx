// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import MorningAlertSettings from './MorningAlertSettings.jsx'
import { MORNING_ALERT_KEY, loadSettings } from '../morningAlert'

// S-09 아침 알림 탭 (F-NTF-01, 09 S-09, D-59, chagok-frontend#115): 켜기·시각을 바로 브라우저에 저장, 서버 요청 없음, 허용 상태 안내.
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const toggle = () => document.querySelector('[role="switch"]')
const time = () => document.getElementById('morning-alert-time')
const status = () => document.querySelector('.morning-alert__permission [role="status"]').textContent
function setTime(value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(time(), value)
    time().dispatchEvent(new Event('input', { bubbles: true }))
  })
}

let fetchMock
beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: vi.fn(() => Promise.resolve('granted')) })
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('MorningAlertSettings', () => {
  it('처음엔 꺼짐·08:00(시각 칸 비활성), 켜고 시각을 바꾸면 바로 저장. 서버 요청 없음', () => {
    render(<MorningAlertSettings />)
    expect(toggle().checked).toBe(false)
    expect(time().value).toBe('08:00')
    expect(time().disabled).toBe(true)

    act(() => { toggle().click() })
    expect(time().disabled).toBe(false)
    setTime('07:30')
    expect(loadSettings()).toMatchObject({ enabled: true, time: '07:30' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('저장된 설정을 다시 보여 준다', () => {
    localStorage.setItem(MORNING_ALERT_KEY, JSON.stringify({ enabled: true, time: '06:45', lastCheckedDate: null }))
    render(<MorningAlertSettings />)
    expect(toggle().checked).toBe(true)
    expect(time().value).toBe('06:45')
  })

  it('시각을 바꿔도 오늘 판단 기록은 그대로(새 시각은 다음 날부터, 하루 1회)', () => {
    localStorage.setItem(MORNING_ALERT_KEY, JSON.stringify({ enabled: true, time: '06:45', lastCheckedDate: '2026-12-01' }))
    render(<MorningAlertSettings />)
    setTime('11:00')
    expect(loadSettings()).toMatchObject({ time: '11:00', lastCheckedDate: '2026-12-01' })
  })

  it('화면을 연 뒤 앱 틀이 저장한 「오늘 판단함」을 토글이 되돌리지 않는다 (하루 1회)', () => {
    localStorage.setItem(MORNING_ALERT_KEY, JSON.stringify({ enabled: true, time: '08:00', lastCheckedDate: null }))
    render(<MorningAlertSettings />)
    // 그사이 useMorningAlert가 알림을 보내고 기록함
    localStorage.setItem(MORNING_ALERT_KEY, JSON.stringify({ enabled: true, time: '08:00', lastCheckedDate: '2026-12-01' }))
    act(() => { toggle().click() })
    act(() => { toggle().click() })
    expect(loadSettings()).toEqual({ enabled: true, time: '08:00', lastCheckedDate: '2026-12-01' })
  })

  it('알림 허용을 아직 묻지 않았으면 [브라우저 알림 허용] → 허용되면 안내가 바뀐다', async () => {
    render(<MorningAlertSettings />)
    expect(status()).toContain('허용해야')
    click(Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('브라우저 알림 허용')))
    await settle()
    await settle()
    expect(Notification.requestPermission).toHaveBeenCalledTimes(1)
    expect(status()).toBe('브라우저 알림이 허용되어 있습니다.')
  })

  it('차단·미지원이면 이유를 보이고 허용 버튼은 없다', () => {
    vi.stubGlobal('Notification', { permission: 'denied', requestPermission: vi.fn() })
    render(<MorningAlertSettings />)
    expect(status()).toContain('차단되어 있습니다')
    expect(document.body.textContent).not.toContain('브라우저 알림 허용')
    cleanup()
    vi.stubGlobal('Notification', undefined)
    render(<MorningAlertSettings />)
    expect(status()).toBe('이 브라우저는 알림을 지원하지 않습니다.')
  })

  it('저장소가 막혀 있으면 안내만 보이고 화면은 그대로 쓴다', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceeded') })
    render(<MorningAlertSettings />)
    act(() => { toggle().click() })
    expect(toggle().checked).toBe(true)
    expect(document.body.textContent).toContain('이 브라우저에 설정을 저장하지 못했습니다.')
  })
})
