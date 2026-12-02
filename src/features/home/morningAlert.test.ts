// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_SETTINGS,
  MORNING_ALERT_KEY,
  alertMessage,
  isAlertDue,
  loadSettings,
  parseSettings,
  saveSettings,
} from './morningAlert'
import { nowTimeSeoul } from '@/shared/lib/date'

// F-NTF-01 아침 알림 판단 (04 9장, D-59, chagok-frontend#115)
const on = { enabled: true, time: '08:00', lastCheckedDate: null }

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('isAlertDue', () => {
  it('켜짐 + 허용 + 오늘 아직 + 설정 시각 이후일 때만', () => {
    expect(isAlertDue(on, 'granted', '2026-12-01', '08:00')).toBe(true)
    expect(isAlertDue(on, 'granted', '2026-12-01', '10:30')).toBe(true) // 시각이 지난 뒤 탭을 열어도 그날 한 번
    expect(isAlertDue(on, 'granted', '2026-12-01', '07:59')).toBe(false)
    expect(isAlertDue({ ...on, enabled: false }, 'granted', '2026-12-01', '09:00')).toBe(false)
    expect(isAlertDue(on, 'default', '2026-12-01', '09:00')).toBe(false)
    expect(isAlertDue(on, 'denied', '2026-12-01', '09:00')).toBe(false)
    expect(isAlertDue(on, 'unsupported', '2026-12-01', '09:00')).toBe(false)
  })

  it('하루 1회: 오늘 이미 판단했으면 아니고, 다음 날은 다시', () => {
    const checked = { ...on, lastCheckedDate: '2026-12-01' }
    expect(isAlertDue(checked, 'granted', '2026-12-01', '09:00')).toBe(false)
    expect(isAlertDue(checked, 'granted', '2026-12-02', '09:00')).toBe(true)
  })
})

describe('alertMessage', () => {
  it('「오늘 연락할 고객 N명」, 0명이면 생략(null)', () => {
    expect(alertMessage(5)).toBe('오늘 연락할 고객 5명')
    expect(alertMessage(0)).toBeNull()
  })
})

describe('설정 저장·읽기 (localStorage, 서버 없음)', () => {
  it('저장한 값을 다시 읽는다', () => {
    expect(saveSettings({ enabled: true, time: '07:30', lastCheckedDate: '2026-12-01' })).toBe(true)
    expect(loadSettings()).toEqual({ enabled: true, time: '07:30', lastCheckedDate: '2026-12-01' })
  })

  it('없거나 깨진 값은 기본값(꺼짐·08:00), 칸마다 모양을 확인한다', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('{not json')).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings(JSON.stringify({ enabled: 'yes', time: '25:00', lastCheckedDate: 'today' }))).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings(JSON.stringify({ enabled: true, time: '06:15' }))).toEqual({ enabled: true, time: '06:15', lastCheckedDate: null })
  })

  it('저장소가 막혀 있으면 읽기는 기본값, 쓰기는 false — 화면이 깨지지 않는다', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceeded') })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError') })
    expect(saveSettings(on)).toBe(false)
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('저장 키에는 알림 설정만 둔다(토큰·연락처 없음)', () => {
    saveSettings(on)
    expect(Object.keys(JSON.parse(localStorage.getItem(MORNING_ALERT_KEY) ?? '{}')).sort()).toEqual(['enabled', 'lastCheckedDate', 'time'])
  })
})

describe('nowTimeSeoul (shared/lib/date)', () => {
  it('브라우저 시간대와 관계없이 서울 HH:MM (24시간)', () => {
    expect(nowTimeSeoul(new Date('2026-12-01T23:05:00Z'))).toBe('08:05')
    expect(nowTimeSeoul(new Date('2026-12-01T15:00:00Z'))).toBe('00:00')
  })
})
