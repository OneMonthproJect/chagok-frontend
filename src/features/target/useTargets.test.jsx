// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import { getTargets } from './api'
import { useTargets } from './useTargets'

// #288 m6: 다시 부르는 동안 이전 목록을 버리지 않는다(S-04 머리·검색 도구·목록이 사라졌다 돌아오지 않게). 처음만 loading.

vi.mock('./api', () => ({ getTargets: vi.fn() }))

let latest
function Probe() {
  latest = useTargets()
  return null
}

afterEach(() => {
  cleanup()
  vi.mocked(getTargets).mockReset()
})

describe('useTargets 다시 부르기 (#288 m6)', () => {
  it('처음은 loading, reload 중에는 이전 data를 둔 채 refreshing, 응답이 오면 새 data', async () => {
    const data1 = { asOf: '2026-11-23', items: [{ vehicleId: 1 }] }
    const data2 = { asOf: '2026-11-23', items: [] }
    let finish
    vi.mocked(getTargets)
      .mockResolvedValueOnce(data1)
      .mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    render(<Probe />)
    expect(latest.state).toEqual({ kind: 'loading' })
    await act(async () => {})
    expect(latest.state).toEqual({ kind: 'ok', data: data1 })

    act(() => latest.reload())
    expect(latest.state).toEqual({ kind: 'ok', data: data1, refreshing: true })
    await act(async () => finish(data2))
    expect(latest.state).toEqual({ kind: 'ok', data: data2 })
  })

  it('reload가 실패하면 오류를 보인다(다시 시도는 사람이)', async () => {
    const error = new Error('boom')
    vi.mocked(getTargets).mockResolvedValueOnce({ asOf: 'x', items: [] }).mockRejectedValueOnce(error)
    render(<Probe />)
    await act(async () => {})
    act(() => latest.reload())
    await act(async () => {})
    expect(latest.state).toEqual({ kind: 'error', error })
  })
})
