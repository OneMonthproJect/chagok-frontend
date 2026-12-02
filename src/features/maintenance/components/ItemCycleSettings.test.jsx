// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import ItemCycleSettings from './ItemCycleSettings.jsx'
import { CYCLE_VALUE_ERROR } from '../itemCycleForm'

// S-09 항목 기준표 탭 (09 S-09, 04 F-ITEM-01, 08 13·27, chagok-frontend#115). 실제 client.request를 가짜 fetch로 부른다.
// 13 응답은 08 13 JSON 예시 그대로.
const ITEMS = [
  { itemId: 2, code: 'AIR_CLEANER', name: '에어클리너', cycleMonths: 12, cycleKm: 15000, active: true, sortOrder: 2 },
  { itemId: 1, code: 'ENGINE_OIL', name: '엔진오일', cycleMonths: 6, cycleKm: 10000, active: true, sortOrder: 1 },
]
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => json(200, { success: true, data, error: null })
const fail = (status, code, message, fieldErrors = []) => json(status, { success: false, data: null, error: { code, message, fieldErrors, details: null } })
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
function type(el, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const blur = (el) => act(() => { el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
const byId = (id) => document.getElementById(id)
const rows = () => Array.from(document.querySelectorAll('.item-cycle__row'))
const saveButton = (row) => row.querySelector('button')
const calls = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`)

let fetchMock
let queue
beforeEach(() => {
  queue = []
  fetchMock = vi.fn(() => Promise.resolve(queue.shift() ?? ok(ITEMS)))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function renderTab(...responses) {
  queue.push(...responses)
  render(<ItemCycleSettings />)
  await settle()
}

describe('ItemCycleSettings', () => {
  it('13을 sortOrder 순으로, 줄마다 사용 스위치·개월·km, 처음 [저장]은 비활성. 새 항목 추가 버튼은 없다', async () => {
    await renderTab(ok(ITEMS))
    expect(rows().map((r) => r.querySelector('.item-cycle__label').textContent)).toEqual(['엔진오일', '에어클리너'])
    expect(byId('item-1-cycleMonths').value).toBe('6')
    expect(byId('item-1-cycleKm').value).toBe('10000')
    expect(rows()[0].querySelector('[role="switch"]').checked).toBe(true)
    expect(saveButton(rows()[0]).disabled).toBe(true)
    expect(document.body.textContent).not.toContain('항목 추가')
    expect(calls()).toEqual(['GET /api/items'])
  })

  it('바꾼 필드만 27로 보내고, 응답으로 그 줄을 바꾸며 「저장했습니다.」', async () => {
    await renderTab(ok(ITEMS))
    type(byId('item-1-cycleMonths'), '12')
    act(() => { rows()[0].querySelector('[role="switch"]').click() })
    expect(rows()[0].textContent).toContain('사용 안 함')
    queue.push(ok({ ...ITEMS[1], cycleMonths: 12, active: false }))
    click(saveButton(rows()[0]))
    await settle()
    await settle()

    expect(calls()).toEqual(['GET /api/items', 'PATCH /api/items/1'])
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ active: false, cycleMonths: 12 })
    expect(rows()[0].textContent).toContain('저장했습니다.')
    expect(saveButton(rows()[0]).disabled).toBe(true)
  })

  it('0·빈 칸은 blur 때 오류, 저장 비활성. 고치면 오류가 사라진다', async () => {
    await renderTab(ok(ITEMS))
    const km = byId('item-2-cycleKm')
    type(km, '0')
    expect(km.getAttribute('aria-invalid')).toBeNull()
    blur(km)
    expect(km.getAttribute('aria-invalid')).toBe('true')
    expect(byId(km.getAttribute('aria-describedby')).textContent).toBe(CYCLE_VALUE_ERROR)
    expect(saveButton(rows()[1]).disabled).toBe(true)
    type(km, '20000')
    expect(km.getAttribute('aria-invalid')).toBeNull()
    expect(saveButton(rows()[1]).disabled).toBe(false)
  })

  it('400 fieldErrors는 그 칸에, 403은 줄 안내. 입력값은 그대로 (POL-121)', async () => {
    await renderTab(ok(ITEMS))
    type(byId('item-1-cycleKm'), '99999999')
    queue.push(fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'cycleKm', reason: '범위를 넘었습니다.' }]))
    click(saveButton(rows()[0]))
    await settle()
    await settle()
    expect(byId('item-1-cycleKm').getAttribute('aria-invalid')).toBe('true')
    expect(rows()[0].textContent).toContain('범위를 넘었습니다.')
    expect(byId('item-1-cycleKm').value).toBe('99999999')

    type(byId('item-1-cycleKm'), '12000')
    queue.push(fail(403, 'FORBIDDEN', '권한이 없습니다.'))
    click(saveButton(rows()[0]))
    await settle()
    await settle()
    expect(rows()[0].querySelector('[role="alert"]').textContent).toContain('권한이 없습니다.')
  })

  it('조회 실패면 안내와 [다시 불러오기], 자동 재요청 없음 (POL-125)', async () => {
    await renderTab(fail(500, 'INTERNAL_ERROR', '일시적인 오류'))
    expect(document.body.textContent).toContain('항목 기준표를 불러오지 못했습니다.')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    click(Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('다시 불러오기')))
    await settle()
    await settle()
    expect(rows()).toHaveLength(2)
  })

  it('저장 실패 안내는 칸을 다시 고치면 사라지고, 완료 알림 영역은 처음부터 있다 (#159 PM 리뷰)', async () => {
    await renderTab(ok(ITEMS))
    const status = rows()[0].querySelector('.item-cycle__done')
    expect(status.getAttribute('role')).toBe('status')
    expect(status.textContent).toBe('')
    type(byId('item-1-cycleKm'), '12000')
    queue.push(fail(403, 'FORBIDDEN', '권한이 없습니다.'))
    click(saveButton(rows()[0]))
    await settle()
    await settle()
    expect(rows()[0].querySelector('[role="alert"]')).not.toBeNull()
    type(byId('item-1-cycleKm'), '13000')
    expect(rows()[0].querySelector('[role="alert"]')).toBeNull()
  })
})
