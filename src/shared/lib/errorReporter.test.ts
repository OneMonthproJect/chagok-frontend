import { afterEach, describe, expect, it, vi } from 'vitest'
import { reportError, reportVital } from './errorReporter'

// 개선가이드 프론트_2 04 운영·관측: 보고 창구. 보낼 주소(VITE_REPORT_URL)가 없으면 콘솔에 한 줄 JSON으로 남긴다.
afterEach(() => vi.restoreAllMocks())

function lastReport(spy: ReturnType<typeof vi.spyOn>) {
  const line = String(spy.mock.calls.at(-1)?.[0])
  expect(line.startsWith('[chagok-report] ')).toBe(true)
  return JSON.parse(line.replace('[chagok-report] ', ''))
}

describe('errorReporter', () => {
  it('오류는 이름·메시지 앞부분(200자)만 담아 console.error로 남긴다', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    reportError('render-error', new TypeError('x'.repeat(500)))
    const r = lastReport(spy)
    expect(r.kind).toBe('render-error')
    expect(r.name).toBe('TypeError')
    expect(r.message).toHaveLength(200)
    expect(typeof r.at).toBe('string')
  })

  it('Error가 아닌 값(거부된 Promise의 문자열 등)도 받는다', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    reportError('unhandled-rejection', 'timeout')
    expect(lastReport(spy)).toMatchObject({ kind: 'unhandled-rejection', name: 'string', message: 'timeout' })
  })

  it('성능 지표는 console.info로 남기고 값은 소수 셋째 자리까지', () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => {})
    reportVital({ name: 'LCP', value: 2181.58671, rating: 'good' })
    expect(lastReport(spy)).toMatchObject({ kind: 'web-vital', name: 'LCP', value: 2181.587, rating: 'good' })
  })

  it('같은 오류 객체는 한 번만 보낸다(StrictMode·라우터와 window가 함께 받는 경우)', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('once')
    reportError('render-error', error)
    reportError('window-error', error)
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('보고가 실패해도 예외를 던지지 않는다', () => {
    vi.spyOn(console, 'error').mockImplementation(() => { throw new Error('console 막힘') })
    expect(() => reportError('window-error', new Error('a'))).not.toThrow()
  })
})
