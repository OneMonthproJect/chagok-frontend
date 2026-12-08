// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import { useVisitHistory } from './useVisitHistory'

// 08 11 정비 이력 훅의 쪽 나누기 상태 (P1-보완 chagok-docs#317, frontend#187 자가 점검 지적):
// 차량·필터가 바뀌면 1쪽(예전 묶음으로 돌아와도), reload는 보이는 쪽, 늦은 응답 버림, 빈 쪽 → 마지막 쪽.
// 값은 08 11 응답 모양의 가상 값이다.

let fetchMock
let routes
let pending

beforeEach(() => {
  routes = {}
  pending = {}
  fetchMock = vi.fn((path) => {
    if (pending[path]) return pending[path].promise
    const handler = routes[path]
    if (!handler) return Promise.reject(new Error(`unexpected ${path}`))
    return handler()
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => () => Promise.resolve(jsonResponse(200, { success: true, data, error: null }))
const fail = () => () => Promise.resolve(jsonResponse(500, { success: false, data: null, error: { code: 'INTERNAL_ERROR', message: '일시적인 오류', fieldErrors: [] } }))
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
/** 응답을 시험이 정할 때 보내는 요청 */
function hold(path) {
  let resolve
  const promise = new Promise((r) => { resolve = r })
  pending[path] = { promise, send: (data) => { delete pending[path]; resolve(jsonResponse(200, { success: true, data, error: null })) } }
  return pending[path]
}

const visit = (n) => ({ visitKey: `5eed0000-0000-4000-8000-${String(n).padStart(12, '0')}`, visitDate: '2026-10-24', mileage: null, staffName: '김정비', records: [] })
const pageOf = (page, keys, total = 25) => ({ items: keys.map(visit), page, size: 10, totalElements: total, totalPages: Math.ceil(total / 10), visitCount: total, recordCount: total })
const url = (vehicleId, page, extra = '') => `/api/vehicles/${vehicleId}/visits?page=${page}&size=10${extra}`
const visitCalls = () => fetchMock.mock.calls.map(([path]) => path)

let hook
function Harness({ vehicleId, filter }) {
  hook = useVisitHistory(vehicleId, filter)
  return null
}
let view
const mount = (props) => { view = render(<Harness {...props} />) }
const rerender = (props) => act(() => view.rerender(<Harness {...props} />))

describe('useVisitHistory 쪽 나누기', () => {
  it('필터를 걸었다 풀면 1쪽부터 — 필터 없이 보던 쪽이 되살아나지 않는다', async () => {
    routes[url(4, 0)] = ok(pageOf(0, [1]))
    routes[url(4, 1)] = ok(pageOf(1, [11]))
    routes[url(4, 0, '&itemId=1')] = ok(pageOf(0, [2], 3))
    mount({ vehicleId: 4, filter: {} })
    await settle()
    act(() => hook.goToPage(1))
    await settle()
    expect(hook.last.page).toBe(1)

    rerender({ vehicleId: 4, filter: { itemId: 1 } })
    await settle()
    rerender({ vehicleId: 4, filter: {} })
    await settle()
    expect(visitCalls().at(-1)).toBe(url(4, 0))
    expect(hook.last.page).toBe(0)
  })

  it('다른 차량으로 갔다가 돌아오면 1쪽부터', async () => {
    routes[url(4, 0)] = ok(pageOf(0, [1]))
    routes[url(4, 2)] = ok(pageOf(2, [21]))
    routes[url(5, 0)] = ok(pageOf(0, [31], 3))
    mount({ vehicleId: 4 })
    await settle()
    act(() => hook.goToPage(2))
    await settle()
    rerender({ vehicleId: 5 })
    await settle()
    rerender({ vehicleId: 4 })
    await settle()
    expect(visitCalls()).toEqual([url(4, 0), url(4, 2), url(5, 0), url(4, 0)])
    expect(hook.last.page).toBe(0)
  })

  it('reload는 보이는 쪽을 처음 부르기처럼 다시 받는다(status loading → ready, 기록 수정 409 흐름)', async () => {
    routes[url(4, 0)] = ok(pageOf(0, [1]))
    routes[url(4, 1)] = ok(pageOf(1, [11]))
    mount({ vehicleId: 4 })
    await settle()
    act(() => hook.goToPage(1))
    await settle()
    const held = hold(url(4, 1))
    act(() => hook.reload())
    expect(hook.status).toBe('loading')
    held.send(pageOf(1, [12]))
    await settle()
    expect(hook.status).toBe('ready')
    expect(hook.visits.map((v) => v.visitKey.slice(-2))).toEqual(['12'])
  })

  it('쪽 이동이 실패한 뒤 reload는 실패한 쪽이 아니라 보이는 쪽을 받는다', async () => {
    routes[url(4, 0)] = ok(pageOf(0, [1]))
    routes[url(4, 1)] = fail()
    mount({ vehicleId: 4 })
    await settle()
    act(() => hook.goToPage(1))
    await settle()
    expect(hook.pageError).not.toBeNull()
    expect(hook.last.page).toBe(0) // 보이던 쪽 그대로
    act(() => hook.reload())
    await settle()
    expect(visitCalls().at(-1)).toBe(url(4, 0))
    expect(hook.status).toBe('ready')
    expect(hook.pageError).toBeNull()
  })

  it('오류 상태(보이는 쪽 없음)에서 reload는 0쪽이 아니라 받으려던 쪽을 다시 받는다', async () => {
    routes[url(4, 0)] = ok(pageOf(0, [1]))
    routes[url(4, 2)] = ok(pageOf(2, [21]))
    mount({ vehicleId: 4 })
    await settle()
    act(() => hook.goToPage(2))
    await settle()
    expect(hook.last.page).toBe(2)
    // 3쪽을 다시 받다 실패 → 처음 부르기처럼 'error'(보이는 쪽 없음)
    routes[url(4, 2)] = fail()
    act(() => hook.reload())
    await settle()
    expect(hook.status).toBe('error')
    expect(hook.last).toBeNull()
    // 사람이 다시 누르면 같은 3쪽을 다시 받는다
    routes[url(4, 2)] = ok(pageOf(2, [22]))
    act(() => hook.reload())
    await settle()
    expect(visitCalls().at(-1)).toBe(url(4, 2))
    expect(hook.status).toBe('ready')
    expect(hook.last.page).toBe(2)
  })

  it('쪽 이동 중 필터가 바뀌면 늦게 온 이전 쪽 응답은 버린다', async () => {
    routes[url(4, 0)] = ok(pageOf(0, [1]))
    routes[url(4, 0, '&itemId=1')] = ok(pageOf(0, [2], 3))
    mount({ vehicleId: 4, filter: {} })
    await settle()
    const late = hold(url(4, 1))
    act(() => hook.goToPage(1))
    expect(hook.pageLoading).toBe(true)
    act(() => hook.goToPage(2)) // 받는 중에는 다른 쪽으로 옮기지 않는다(겹친 요청 없음)
    rerender({ vehicleId: 4, filter: { itemId: 1 } })
    await settle()
    late.send(pageOf(1, [11]))
    await settle()
    expect(hook.visits.map((v) => v.visitKey.slice(-1))).toEqual(['2'])
    expect(visitCalls().filter((p) => p === url(4, 2))).toHaveLength(0)
  })

  it('받은 쪽이 비었는데 전체가 있으면(그사이 줄어듦) 마지막 쪽으로 한 번 옮긴다', async () => {
    routes[url(4, 0)] = ok(pageOf(0, [1]))
    routes[url(4, 2)] = ok({ ...pageOf(2, [], 15) })
    routes[url(4, 1)] = ok(pageOf(1, [11], 15))
    mount({ vehicleId: 4 })
    await settle()
    act(() => hook.goToPage(2))
    await settle()
    await settle()
    expect(visitCalls()).toEqual([url(4, 0), url(4, 2), url(4, 1)])
    expect(hook.last.page).toBe(1)
    expect(hook.pageLoading).toBe(false)
  })
})
