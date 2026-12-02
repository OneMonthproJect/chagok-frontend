// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import { useItemOptions } from './useItemOptions'

// #133 R1: 훅 자체 — 13 실패면 빈 목록, 자동으로 다시 부르지 않음(POL-125). 옛 pages/S02/useServiceItems와 같은 동작
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
let fetchMock
let seen
function Probe() {
  seen = useItemOptions()
  return null
}
beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('useItemOptions', () => {
  it('13 성공: 쓰는 항목만 순서대로', async () => {
    fetchMock.mockResolvedValue(json(200, { success: true, data: [
      { itemId: 2, code: 'AIR_CLEANER', name: '에어클리너', cycleMonths: 12, cycleKm: 15000, active: true, sortOrder: 2 },
      { itemId: 1, code: 'ENGINE_OIL', name: '엔진오일', cycleMonths: 6, cycleKm: 10000, active: true, sortOrder: 1 },
    ], error: null }))
    render(<Probe />)
    expect(seen).toEqual([]) // 불러오는 중
    await settle()
    expect(seen).toEqual([{ itemId: 1, name: '엔진오일' }, { itemId: 2, name: '에어클리너' }])
  })

  it('13 실패(500): 빈 목록, 다시 부르지 않음', async () => {
    fetchMock.mockResolvedValue(json(500, { success: false, data: null, error: { code: 'INTERNAL_ERROR', message: '오류', fieldErrors: [], details: null } }))
    render(<Probe />)
    await settle()
    await settle()
    expect(seen).toEqual([])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
