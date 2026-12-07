// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import { getReservationSummary, getReservations } from './api'
import { usePeriodReservations } from './useDayReservations'
import { useMonthSummary } from './useMonthSummary'

// #288 m6: 같은 조건을 다시 부르는 동안 이전 목록·건수를 버리지 않고 refreshing만 켠다(주 캘린더 카드가 사라졌다 돌아오지 않게).
// 처음 부를 때와 조건(기간·달·담당)이 바뀔 때는 loading.

vi.mock('./api', () => ({ getReservations: vi.fn(), getReservationSummary: vi.fn() }))

const ITEM = { reservationId: 1, reservedAt: '2026-11-23T10:00:00', status: 'RESERVED' }

function deferred() {
  let resolve
  const promise = new Promise((r) => { resolve = r })
  return { promise, resolve }
}

let latest
function PeriodProbe({ from, to }) {
  latest = usePeriodReservations(from, to)
  return null
}
function MonthProbe({ date }) {
  latest = useMonthSummary(date)
  return null
}

beforeEach(() => {
  latest = null
  vi.mocked(getReservations).mockReset()
  vi.mocked(getReservationSummary).mockReset()
})
afterEach(() => cleanup())

describe('usePeriodReservations 다시 부르기 (#288 m6)', () => {
  it('처음은 loading, 같은 기간 reload 중에는 이전 items를 둔 채 refreshing', async () => {
    const first = deferred()
    const second = deferred()
    vi.mocked(getReservations).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    render(<PeriodProbe from="2026-11-23" to="2026-11-29" />)
    expect(latest.state).toEqual({ kind: 'loading' })
    await act(async () => first.resolve({ from: 'x', to: 'x', items: [ITEM] }))
    expect(latest.state).toEqual({ kind: 'ok', items: [ITEM] })

    act(() => latest.reload())
    expect(latest.state).toEqual({ kind: 'ok', items: [ITEM], refreshing: true })
    await act(async () => second.resolve({ from: 'x', to: 'x', items: [] }))
    expect(latest.state).toEqual({ kind: 'ok', items: [] })
  })

  it('기간이 바뀌면 이전 기간 items를 보이지 않고 loading', async () => {
    vi.mocked(getReservations)
      .mockResolvedValueOnce({ from: 'x', to: 'x', items: [ITEM] })
      .mockReturnValueOnce(new Promise(() => {}))
    const view = render(<PeriodProbe from="2026-11-23" to="2026-11-29" />)
    await act(async () => {})
    expect(latest.state.kind).toBe('ok')
    view.rerender(<PeriodProbe from="2026-11-30" to="2026-12-06" />)
    expect(latest.state).toEqual({ kind: 'loading' })
  })
})

describe('useMonthSummary 다시 부르기 (#288 m6)', () => {
  it('같은 달 reload 중에는 이전 byDate를 둔 채 refreshing, 다른 달이면 loading', async () => {
    const day = { date: '2026-11-23', total: 1 }
    const second = deferred()
    vi.mocked(getReservationSummary)
      .mockResolvedValueOnce({ from: 'x', to: 'x', items: [day] })
      .mockReturnValueOnce(second.promise)
      .mockReturnValueOnce(new Promise(() => {}))
    const view = render(<MonthProbe date="2026-11-23" />)
    expect(latest.state).toEqual({ kind: 'loading' })
    await act(async () => {})
    expect(latest.state).toEqual({ kind: 'ok', byDate: { '2026-11-23': day } })

    act(() => latest.reload())
    expect(latest.state).toEqual({ kind: 'ok', byDate: { '2026-11-23': day }, refreshing: true })
    await act(async () => second.resolve({ from: 'x', to: 'x', items: [] }))
    expect(latest.state).toEqual({ kind: 'ok', byDate: {} })

    view.rerender(<MonthProbe date="2027-01-10" />)
    expect(latest.state).toEqual({ kind: 'loading' })
  })
})
