// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import InventoryPage from './InventoryPage.jsx'

// S-14 재고관리 (P2-E4 1단계, 계약 chagok-docs#335 issuecomment-7396500191). 실제 client.request를 가짜 fetch로 부른다.
// 목록 75(조건은 URL, 10개씩), 줄 → 상세 76·이력 82(`?part=`), 입출고 81의 재고 부족 409(수량 칸 안내·입력값 유지·자동 재전송 없음),
// 실패 → 다시 불러오기, 빈 상태. 시험 값은 가상 값이다.

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => json(200, { success: true, data, error: null })
const fail = (status, code, message, details = null) => json(status, { success: false, data: null, error: { code, message, fieldErrors: [], details } })

const part = (id, extra = {}) => ({
  partId: id, partNo: `P-${id}`, name: `부품${id}`, category: 'FILTER', manufacturer: '보쉬', spec: null, unit: 'EA',
  currentQuantity: 8, safetyQuantity: 4, stockStatus: 'OK', location: 'A-1', supplierName: null,
  lastInAt: null, lastUsedAt: null, active: true, version: 3, ...extra,
})
const pageOf = (items, totalElements = items.length, page = 0) => ({ items, page, size: 10, totalElements, totalPages: Math.ceil(totalElements / 10) })
const MOVE = { movementId: 1, type: 'INITIAL', delta: 8, beforeQuantity: 0, afterQuantity: 8, staffName: '박사장', vehicleId: null, plateNumber: null, visitKey: null, memo: null, createdAt: '2026-12-01T10:00:00' }

let fetchMock
let location
let handlers

function route(url, init) {
  const method = init?.method ?? 'GET'
  const path = url.split('?')[0]
  for (const [pattern, handler] of handlers) {
    if (pattern.test(`${method} ${path}`)) return handler(url, init)
  }
  return fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
}

beforeEach(() => {
  handlers = [
    [/^GET \/api\/parts$/, () => ok(pageOf([part(1, { stockStatus: 'LOW', currentQuantity: 3 }), part(2, { unit: 'L', currentQuantity: 2.5, stockStatus: 'OUT' })], 12))],
    [/^GET \/api\/parts\/1$/, () => ok(part(1))],
    [/^GET \/api\/parts\/1\/movements$/, () => ok(pageOf([MOVE]))],
  ]
  fetchMock = vi.fn((url, init) => Promise.resolve(route(url, init)))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function LocationProbe() {
  location = useLocation()
  return null
}
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const calls = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`)
const buttonByText = (text, root = document) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent.trim().startsWith(text))
const topDialog = () => Array.from(document.querySelectorAll('[role="dialog"]')).at(-1)
function type(el, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function renderPage(entry = '/inventory') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/inventory" element={<InventoryPage />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
  await settle()
}

describe('S-14 재고관리 (P2-E4 1단계)', () => {
  it('75를 10개씩 부르고, 서버 재고 상태·단위 붙은 수량·쪽 범위를 보인다', async () => {
    await renderPage()
    expect(calls()).toEqual(['GET /api/parts?size=10'])
    expect(document.querySelector('h1').textContent).toBe('재고관리')
    const rows = document.querySelectorAll('.part-table tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0].textContent).toContain('3개')
    expect(rows[0].textContent).toContain('필터')
    expect(rows[0].querySelector('.stock-badge').textContent).toBe('부족')
    expect(rows[1].textContent).toContain('2.5L')
    expect(rows[1].querySelector('.stock-badge').textContent).toBe('품절')
    expect(document.querySelector('.pager__range').textContent).toBe('부품 12개 중 1–2')
  })

  it('재고 상태·검색·사용 안 함 보기·분류는 URL에 두고 그 조건으로 75를 다시 부른다(1쪽부터)', async () => {
    await renderPage('/inventory?page=2')
    expect(calls()).toEqual(['GET /api/parts?page=1&size=10'])
    click(buttonByText('부족'))
    await settle()
    expect(location.search).toBe('?stock=LOW')
    expect(calls().at(-1)).toBe('GET /api/parts?stock=LOW&size=10')
    type(document.getElementById('inventory-q'), ' 필터 ')
    act(() => { document.querySelector('form[role="search"]').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await settle()
    expect(new URLSearchParams(location.search).get('q')).toBe('필터')
    expect(calls().at(-1)).toBe('GET /api/parts?q=%ED%95%84%ED%84%B0&stock=LOW&size=10')
    click(document.querySelector('.inventory-toolbar__inactive input'))
    await settle()
    expect(calls().at(-1)).toBe('GET /api/parts?q=%ED%95%84%ED%84%B0&stock=LOW&active=false&size=10')
    const select = document.querySelector('.inventory-toolbar__category select')
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'BRAKE')
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await settle()
    expect(new URLSearchParams(location.search).get('category')).toBe('BRAKE')
    expect(calls().at(-1)).toBe('GET /api/parts?q=%ED%95%84%ED%84%B0&category=BRAKE&stock=LOW&active=false&size=10')
  })

  it('줄 → 상세(`?part=1`): 76·82를 부르고 현재고·이력 전후 수량을 보인다', async () => {
    await renderPage()
    click(buttonByText('부품1'))
    await settle()
    expect(location.search).toBe('?part=1')
    expect(calls()).toContain('GET /api/parts/1')
    expect(calls()).toContain('GET /api/parts/1/movements?size=10')
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog.querySelector('.part-detail__qty').textContent).toBe('8개')
    expect(dialog.querySelector('.part-table--history tbody tr').textContent).toContain('0개 → 8개')
    expect(dialog.querySelector('.part-table--history tbody tr').textContent).toContain('2026-12-01 10:00')
  })

  it('입출고 재고 부족 409 → 수량 칸에 현재고 안내, 입력값 유지, 다시 보내지 않는다', async () => {
    handlers.unshift([/^POST \/api\/parts\/1\/movements$/, () => fail(409, 'INSUFFICIENT_STOCK', '현재고가 부족합니다.', { partId: 1, available: 8 })])
    await renderPage('/inventory?part=1')
    click(buttonByText('입출고'))
    await settle()
    const dispose = Array.from(document.querySelectorAll('input[name="movement-type"]')).find((r) => r.value === 'DISPOSE')
    click(dispose)
    const qty = document.getElementById('movement-quantity')
    type(qty, '9')
    click(buttonByText('저장', document.querySelectorAll('[role="dialog"]')[1]))
    await settle()
    const posts = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')
    expect(posts).toHaveLength(1)
    expect(JSON.parse(posts[0][1].body)).toEqual({ type: 'DISPOSE', quantity: 9, memo: null, version: 3 })
    expect(document.getElementById('movement-quantity').value).toBe('9')
    expect(document.getElementById('movement-quantity').getAttribute('aria-invalid')).toBe('true')
    expect(document.body.textContent).toContain('현재고 8개보다 많습니다.')
  })

  it('입출고 동시 수정 409 → 상세(76)를 다시 읽고, 입력값을 둔 채 새 version으로 다시 저장할 수 있다 (POL-124)', async () => {
    let version = 3
    let posts = 0
    handlers.unshift([/^GET \/api\/parts\/1$/, () => ok(part(1, { version }))])
    handlers.unshift([/^POST \/api\/parts\/1\/movements$/, (url, init) => {
      posts += 1
      const sent = JSON.parse(init.body)
      if (sent.version !== version) return fail(409, 'CONCURRENT_MODIFICATION', '다른 직원이 먼저 수정했습니다. 최신 내용을 다시 불러와 주세요.')
      return ok({ part: part(1, { version: version + 1, currentQuantity: 10 }), movement: { ...MOVE, movementId: 2, type: 'PURCHASE_IN', delta: 2, beforeQuantity: 8, afterQuantity: 10 } })
    }])
    await renderPage('/inventory?part=1')
    version = 4 // 다른 직원이 먼저 바꿈
    click(buttonByText('입출고'))
    await settle()
    type(document.getElementById('movement-quantity'), '2')
    const save = () => buttonByText('저장', document.querySelectorAll('[role="dialog"]')[1])
    click(save())
    await settle()
    expect(posts).toBe(1)
    expect(calls().filter((c) => c === 'GET /api/parts/1')).toHaveLength(2)
    expect(document.body.textContent).toContain('다른 직원이 먼저 수정했습니다.')
    expect(document.getElementById('movement-quantity').value).toBe('2')
    click(save())
    await settle()
    expect(posts).toBe(2)
    expect(JSON.parse(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')[1][1].body).version).toBe(4)
    expect(document.body.textContent).toContain('구매 입고: 8개 → 10개')
  })

  it('입출고 상한 400(fieldErrors quantity) → 그 문구를 수량 칸에, 입력값 유지, 다시 보내지 않는다 (확정값 6)', async () => {
    const reason = '현재고와 합쳐 99,999.99를 넘을 수 없습니다.'
    handlers.unshift([/^POST \/api\/parts\/1\/movements$/, () => json(400, { success: false, data: null, error: { code: 'INVALID_INPUT', message: '입력값을 확인해 주세요.', fieldErrors: [{ field: 'quantity', reason }], details: null } })])
    await renderPage('/inventory?part=1')
    click(buttonByText('입출고'))
    await settle()
    type(document.getElementById('movement-quantity'), '5')
    click(buttonByText('저장', topDialog()))
    await settle()
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1)
    expect(document.getElementById('movement-quantity').value).toBe('5')
    expect(document.getElementById('movement-quantity').getAttribute('aria-invalid')).toBe('true')
    expect(topDialog().textContent).toContain(reason)
  })

  it('사용 안 함 부품: 정보 수정은 없고 「재고 정리」는 줄이는 유형만 (확정값 5)', async () => {
    handlers.unshift([/^GET \/api\/parts\/1$/, () => ok(part(1, { active: false }))])
    await renderPage('/inventory?part=1')
    const detail = document.querySelector('[role="dialog"]')
    expect(buttonByText('정보 수정', detail)).toBeUndefined()
    expect(buttonByText('입출고', detail)).toBeUndefined()
    click(buttonByText('재고 정리', detail))
    await settle()
    const types = Array.from(document.querySelectorAll('input[name="movement-type"]')).map((r) => r.value)
    expect(types).toEqual(['DISPOSE', 'SUPPLIER_RETURN', 'STOCKTAKE'])
  })

  it('정보 수정(78): 바뀐 칸만 + version, 동시 수정 409면 상세를 다시 읽고 입력값을 둔 채 다시 저장한다', async () => {
    let version = 3
    const patches = []
    handlers.unshift([/^GET \/api\/parts\/1$/, () => ok(part(1, { version }))])
    handlers.unshift([/^PATCH \/api\/parts\/1$/, (url, init) => {
      const sent = JSON.parse(init.body)
      patches.push(sent)
      if (sent.version !== version) return fail(409, 'CONCURRENT_MODIFICATION', '다른 직원이 먼저 수정했습니다. 최신 내용을 다시 불러와 주세요.')
      return ok(part(1, { version: version + 1, name: sent.name }))
    }])
    await renderPage('/inventory?part=1')
    version = 4 // 다른 직원이 먼저 바꿈
    click(buttonByText('정보 수정'))
    await settle()
    type(document.getElementById('part-name'), '오일 필터')
    click(buttonByText('저장', topDialog()))
    await settle()
    expect(patches).toEqual([{ name: '오일 필터', version: 3 }])
    expect(calls().filter((c) => c === 'GET /api/parts/1')).toHaveLength(2)
    expect(document.body.textContent).toContain('다른 직원이 먼저 수정했습니다.')
    expect(document.getElementById('part-name').value).toBe('오일 필터')
    click(buttonByText('저장', topDialog()))
    await settle()
    expect(patches).toHaveLength(2)
    expect(patches[1]).toEqual({ name: '오일 필터', version: 4 })
    expect(document.body.textContent).toContain('부품 정보를 저장했습니다.')
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1) // 수정 대화상자는 닫히고 상세만
    expect(document.querySelector('[role="dialog"]').textContent).toContain('오일 필터')
  })

  it('사용 안 함으로(79) 409 → 확인 버튼을 숨기고 상세를 다시 읽는다, 다시 쓰기(80) 성공 → 안내', async () => {
    let active = true
    handlers.unshift([/^GET \/api\/parts\/1$/, () => ok(part(1, { active }))])
    handlers.unshift([/^POST \/api\/parts\/1\/deactivate$/, () => fail(409, 'INVALID_STATUS_TRANSITION', '이미 상태가 바뀌었습니다.')])
    handlers.unshift([/^POST \/api\/parts\/1\/activate$/, (url, init) => ok(part(1, { active: true, version: JSON.parse(init.body).version + 1 }))])
    await renderPage('/inventory?part=1')
    active = false // 다른 직원이 먼저 사용 안 함으로 바꿈
    click(buttonByText('사용 안 함으로'))
    await settle()
    click(buttonByText('사용 안 함으로', topDialog()))
    await settle()
    expect(calls()).toContain('POST /api/parts/1/deactivate')
    expect(calls().filter((c) => c === 'GET /api/parts/1')).toHaveLength(2)
    expect(buttonByText('사용 안 함으로', topDialog())).toBeUndefined()
    expect(topDialog().textContent).toContain('이미 상태가 바뀌었습니다.')
    click(buttonByText('돌아가기', topDialog()))
    await settle()
    click(buttonByText('다시 쓰기'))
    await settle()
    click(buttonByText('다시 쓰기', topDialog()))
    await settle()
    expect(calls()).toContain('POST /api/parts/1/activate')
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(2)
    expect(document.body.textContent).toContain('다시 쓰는 부품으로 돌렸습니다.')
  })

  it('[부품 등록] → 77 성공이면 그 부품 상세를 연다, 품번 중복 409는 품번 칸', async () => {
    let conflict = true
    handlers.unshift([/^POST \/api\/parts$/, () => (conflict ? fail(409, 'CONFLICT', '이미 사용 중인 값입니다.') : ok(part(77, { partNo: 'NEW-1', name: '새 부품' })))])
    handlers.unshift([/^GET \/api\/parts\/77$/, () => ok(part(77, { partNo: 'NEW-1', name: '새 부품' }))])
    handlers.unshift([/^GET \/api\/parts\/77\/movements$/, () => ok(pageOf([MOVE]))])
    await renderPage()
    click(buttonByText('부품 등록'))
    await settle()
    type(document.getElementById('part-partNo'), 'NEW-1')
    type(document.getElementById('part-name'), '새 부품')
    click(buttonByText('등록', document.querySelector('[role="dialog"]')))
    await settle()
    expect(document.getElementById('part-partNo').getAttribute('aria-invalid')).toBe('true')
    expect(document.body.textContent).toContain('이미 등록된 품번입니다.')
    const sent = JSON.parse(fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')[1].body)
    expect(sent).toMatchObject({ partNo: 'NEW-1', name: '새 부품', category: 'ETC', unit: 'EA', initialQuantity: 0, safetyQuantity: 0 })
    conflict = false
    type(document.getElementById('part-partNo'), 'NEW-2')
    click(buttonByText('등록', document.querySelector('[role="dialog"]')))
    await settle()
    expect(location.search).toBe('?part=77')
    expect(document.querySelector('[role="dialog"] .part-detail__qty').textContent).toBe('8개')
  })

  it('주소의 쪽이 범위를 넘으면 마지막 쪽으로, 없는 부품(`?part=900`)은 「찾을 수 없음」+ 닫기만', async () => {
    handlers[0] = [/^GET \/api\/parts$/, (url) => (url.includes('page=8') ? ok({ ...pageOf([], 12), page: 8 }) : ok({ ...pageOf([part(11), part(12)], 12), page: 1 }))]
    await renderPage('/inventory?page=9&part=900')
    await settle()
    expect(new URLSearchParams(location.search).get('page')).toBe('2')
    expect(calls()).toContain('GET /api/parts?page=1&size=10')
    expect(document.body.textContent).toContain('찾을 수 없는 부품입니다.')
    expect(buttonByText('다시 불러오기', document.querySelector('[role="dialog"]'))).toBeUndefined()
  })

  it('75 실패 → 안내 + 다시 불러오기(누를 때만 한 번 더)', async () => {
    handlers[0] = [/^GET \/api\/parts$/, () => fail(500, 'INTERNAL_ERROR', '잠시 후 다시 시도해 주세요.')]
    await renderPage()
    expect(document.body.textContent).toContain('부품 목록을 불러오지 못했습니다.')
    expect(calls()).toHaveLength(1)
    handlers[0] = [/^GET \/api\/parts$/, () => ok(pageOf([part(1)]))]
    click(buttonByText('다시 불러오기'))
    await settle()
    expect(calls()).toHaveLength(2)
    expect(document.querySelectorAll('.part-table tbody tr')).toHaveLength(1)
  })

  it('부품이 하나도 없으면 등록 안내, 조건이 있으면 조건 안내', async () => {
    handlers[0] = [/^GET \/api\/parts$/, () => ok(pageOf([]))]
    await renderPage()
    expect(document.body.textContent).toContain('등록된 부품이 없습니다.')
    cleanup()
    await renderPage('/inventory?stock=OUT')
    expect(document.body.textContent).toContain('조건에 맞는 부품이 없습니다.')
  })
})
