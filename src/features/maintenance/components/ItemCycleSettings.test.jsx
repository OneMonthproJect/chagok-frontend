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
  it('13을 sortOrder 순으로, 줄마다 사용 스위치·개월·km, 처음 [저장]은 비활성. 표 아래 「항목 추가」(P1-보완 03-4)', async () => {
    await renderTab(ok(ITEMS))
    expect(rows().map((r) => r.querySelector('.item-cycle__label').textContent)).toEqual(['엔진오일', '에어클리너'])
    expect(byId('item-1-cycleMonths').value).toBe('6')
    expect(byId('item-1-cycleKm').value).toBe('10000')
    expect(rows()[0].querySelector('[role="switch"]').checked).toBe(true)
    expect(saveButton(rows()[0]).disabled).toBe(true)
    expect(document.querySelector('.item-cycle__add h3').textContent).toBe('항목 추가')
    expect(document.querySelector('.item-cycle__add').textContent).toContain('약식 도면에는 표시되지 않습니다')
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

  describe('항목 추가 (56, P1-보완 03-4, chagok-docs#316)', () => {
    const addButton = () => document.querySelector('.item-cycle__add button')
    const fill = (name, months, km) => {
      type(byId('item-new-name'), name)
      type(byId('item-new-cycleMonths'), months)
      type(byId('item-new-cycleKm'), km)
    }
    const CREATED = { itemId: 7, code: 'CUSTOM_1', name: '냉각수', cycleMonths: 24, cycleKm: 40000, active: true, sortOrder: 7 }

    it('이름(앞뒤 공백 지움)·개월·km를 56으로 보내고, 성공하면 칸을 비우고 13을 다시 불러 맨 뒤에 보인다', async () => {
      await renderTab(ok(ITEMS))
      fill('  냉각수 ', '24', '40,000')
      queue.push(ok(CREATED), ok([...ITEMS, CREATED]))
      click(addButton())
      await settle()
      await settle()

      expect(calls()).toEqual(['GET /api/items', 'POST /api/items', 'GET /api/items'])
      expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ name: '냉각수', cycleMonths: 24, cycleKm: 40000 })
      expect(rows().map((r) => r.querySelector('.item-cycle__label').textContent)).toEqual(['엔진오일', '에어클리너', '냉각수'])
      expect(byId('item-new-name').value).toBe('')
      expect(document.querySelector('.item-cycle__add [role="status"]').textContent).toBe('항목을 추가했습니다.')
      // 보내는 동안 [추가]가 잠겨도 초점이 문서 맨 위로 빠지지 않고 「항목 이름」으로 돌아온다(다음 항목 바로 입력)
      expect(document.activeElement).toBe(byId('item-new-name'))
    })

    it('11개에서 추가해 12개가 되면 칸이 잠기고 초점은 「항목 추가」 제목으로, 처음부터 12개면 초점을 건드리지 않는다', async () => {
      const eleven = Array.from({ length: 11 }, (_, i) => ({ ...ITEMS[0], itemId: i + 1, name: `항목${i + 1}`, sortOrder: i + 1 }))
      await renderTab(ok(eleven))
      fill('냉각수', '24', '40000')
      queue.push(ok(CREATED), ok([...eleven, { ...CREATED, itemId: 12, sortOrder: 12 }]))
      click(addButton())
      await settle()
      await settle()
      expect(byId('item-new-name').disabled).toBe(true)
      expect(document.activeElement).toBe(document.querySelector('.item-cycle__add h3'))

      cleanup()
      const twelve = Array.from({ length: 12 }, (_, i) => ({ ...ITEMS[0], itemId: i + 1, name: `항목${i + 1}`, sortOrder: i + 1 }))
      await renderTab(ok(twelve))
      expect(document.activeElement).toBe(document.body)
    })

    it('빈 칸·31자·0은 누르면 칸마다 오류, 요청하지 않는다', async () => {
      await renderTab(ok(ITEMS))
      click(addButton())
      await settle()
      expect(byId('item-new-name').getAttribute('aria-invalid')).toBe('true')
      expect(byId(byId('item-new-name').getAttribute('aria-describedby')).textContent).toBe('필수 입력입니다.')
      expect(byId('item-new-cycleMonths').getAttribute('aria-invalid')).toBe('true')
      expect(document.activeElement).toBe(byId('item-new-name')) // 틀린 첫 칸으로 초점
      fill('가'.repeat(31), '0', '1000')
      expect(byId(byId('item-new-name').getAttribute('aria-describedby')).textContent).toBe('30자 이하로 입력해 주세요.')
      expect(byId(byId('item-new-cycleMonths').getAttribute('aria-describedby')).textContent).toBe('1 이상이어야 합니다.')
      click(addButton())
      await settle()
      expect(calls()).toEqual(['GET /api/items'])
    })

    it('409 같은 이름은 이름 칸에 「이미 있는 항목 이름입니다.」, 400 상한은 서버 문구를 이름 칸에, 그 밖(403)은 안내 — 입력은 그대로', async () => {
      await renderTab(ok(ITEMS))
      fill('엔진오일', '6', '10000')
      queue.push(fail(409, 'CONFLICT', '이미 사용 중인 값입니다.'))
      click(addButton())
      await settle()
      await settle()
      expect(byId(byId('item-new-name').getAttribute('aria-describedby')).textContent).toBe('이미 있는 항목 이름입니다.')
      expect(byId('item-new-name').value).toBe('엔진오일')
      expect(document.activeElement).toBe(byId('item-new-name')) // 오류 칸으로 초점(빠지지 않음)

      type(byId('item-new-name'), '냉각수')
      expect(byId('item-new-name').getAttribute('aria-invalid')).toBeNull() // 고치면 서버 오류를 지운다
      queue.push(fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'name', reason: '항목은 12개까지 만들 수 있습니다.' }]))
      click(addButton())
      await settle()
      await settle()
      expect(byId(byId('item-new-name').getAttribute('aria-describedby')).textContent).toBe('항목은 12개까지 만들 수 있습니다.')

      type(byId('item-new-name'), '미션오일')
      queue.push(fail(403, 'FORBIDDEN', '이 기능을 사용할 권한이 없습니다.'))
      click(addButton())
      await settle()
      await settle()
      expect(document.querySelector('.item-cycle__add [role="alert"]').textContent).toContain('이 기능을 사용할 권한이 없습니다.')
      expect(byId('item-new-cycleKm').value).toBe('10000')
    })

    it('400 칸 오류(cycleMonths·cycleKm)는 틀린 첫 칸으로, 403 안내는 「항목 이름」으로 초점 (dyk816 리뷰)', async () => {
      await renderTab(ok(ITEMS))
      fill('냉각수', '24', '40000')
      queue.push(fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [
        { field: 'cycleKm', reason: '1 이상이어야 합니다.' },
        { field: 'cycleMonths', reason: '1 이상이어야 합니다.' },
      ]))
      click(addButton())
      await settle()
      await settle()
      expect(document.activeElement).toBe(byId('item-new-cycleMonths')) // 응답 순서와 관계없이 화면 순서의 첫 칸

      type(byId('item-new-cycleMonths'), '12')
      type(byId('item-new-cycleKm'), '10000')
      queue.push(fail(403, 'FORBIDDEN', '이 기능을 사용할 권한이 없습니다.'))
      click(addButton())
      await settle()
      await settle()
      expect(document.querySelector('.item-cycle__add [role="alert"]')).not.toBeNull()
      expect(document.activeElement).toBe(byId('item-new-name'))
    })

    it('항목이 이미 12개면 미리 알리고 칸·[추가]를 막는다', async () => {
      const twelve = Array.from({ length: 12 }, (_, i) => ({ ...ITEMS[0], itemId: i + 1, name: `항목${i + 1}`, sortOrder: i + 1 }))
      await renderTab(ok(twelve))
      expect(document.querySelector('.item-cycle__add-full').textContent).toBe('항목은 12개까지 만들 수 있습니다.')
      expect(addButton().disabled).toBe(true)
      expect(byId('item-new-name').disabled).toBe(true)
    })
  })
})
