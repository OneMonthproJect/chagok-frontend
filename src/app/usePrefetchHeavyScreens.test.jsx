// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import { PREFETCH_DELAY_MS, usePrefetchHeavyScreens } from './usePrefetchHeavyScreens'

// 로그인한 틀이 뜨면 무거운 세 화면(14·57·58)의 첫 응답을 미리 받아 서버 캐시를 채운다.
// 사장만 57·58, 정비사는 14만. 58은 화면 기본 기간(30일)과 같은 쿼리(쿼리 없음)여야 같은 캐시를 쓴다. 실패해도 조용하고 다시 부르지 않는다.
const ok = () => Promise.resolve(new Response(JSON.stringify({ success: true, data: {}, error: null }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

function Probe({ role }) {
  usePrefetchHeavyScreens(role)
  return null
}

const urls = (fetchMock) => fetchMock.mock.calls.map(([url]) => String(url))
const tick = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

let fetchMock
beforeEach(() => {
  vi.useFakeTimers()
  fetchMock = vi.fn(ok)
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('usePrefetchHeavyScreens', () => {
  it('사장: 잠깐 뒤 14·57·58을 한 번씩 부른다(58은 기본 30일 = 쿼리 없음)', async () => {
    render(<Probe role="OWNER" />)
    expect(fetchMock).not.toHaveBeenCalled()
    await tick(PREFETCH_DELAY_MS)
    expect(urls(fetchMock).sort()).toEqual(['/api/insights/briefing', '/api/insights/report', '/api/targets'])
  })

  it('정비사: 14만 부르고 57·58은 부르지 않는다(서버 403을 부르지 않음)', async () => {
    render(<Probe role="MECHANIC" />)
    await tick(PREFETCH_DELAY_MS)
    expect(urls(fetchMock)).toEqual(['/api/targets'])
  })

  it('역할을 아직 모르면 아무것도 부르지 않는다', async () => {
    render(<Probe role={undefined} />)
    await tick(PREFETCH_DELAY_MS * 5)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('틀이 사라지면 부르기 전에 취소한다', async () => {
    const view = render(<Probe role="OWNER" />)
    await tick(PREFETCH_DELAY_MS - 1)
    view.unmount()
    await tick(PREFETCH_DELAY_MS * 5)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('한 번만 부르고 주기적으로 다시 부르지 않는다', async () => {
    render(<Probe role="OWNER" />)
    await tick(PREFETCH_DELAY_MS * 20)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('서버 오류·네트워크 실패에도 조용하다(오류를 던지지 않고 다시 부르지 않음)', async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError('network')))
    render(<Probe role="OWNER" />)
    await tick(PREFETCH_DELAY_MS * 10)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })
})
