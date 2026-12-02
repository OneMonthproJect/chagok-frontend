// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import VisitHistoryDialog from './VisitHistoryDialog.jsx'

// P1-보완 03 공통 「정비 이력」 대화상자 (chagok-docs#317): 08 11 이력 + 화면이 넘긴 차량 요약.
// 상태(불러오는 중·이력·없음·404·실패), 미입력과 불러오지 못함 구분, 읽기 전용(수정·방문 기록 버튼 없음),
// 방문 횟수 = 11 visitCount(외부만 있는 방문 제외), 재점검 대상 꼬리표, 쪽 번호, 닫기.

let fetchMock
let routes

/** 08 13 — 끈 항목(배터리) 포함 */
const ITEMS = [
  { itemId: 3, code: 'AC_FILTER', name: '에어컨필터', cycleMonths: 12, cycleKm: 20000, active: true, sortOrder: 3 },
  { itemId: 1, code: 'ENGINE_OIL', name: '엔진오일', cycleMonths: 6, cycleKm: 10000, active: true, sortOrder: 1 },
  { itemId: 6, code: 'BATTERY', name: '배터리', cycleMonths: 36, cycleKm: 60000, active: false, sortOrder: 6 },
]

beforeEach(() => {
  routes = { '/api/items': () => jsonResponse(200, { success: true, data: ITEMS, error: null }) }
  fetchMock = vi.fn((path) => {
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

const jsonResponse = (status, body) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
const ok = (data) => () => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) => () => jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [] } })
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const dialog = () => document.querySelector('[role="dialog"]')
const buttonIn = (root, text) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent.trim() === text)

const record = (over) => ({
  recordId: 1, itemId: 1, itemName: '엔진오일', type: 'REPLACE', date: '2026-10-24', memo: null,
  source: 'SHOP', inspectResult: null, version: 0, edited: false, staff: { staffId: 2, name: '김정비' }, mileage: null, ...over,
})
const visit = (n, visitDate, records, mileage = null) => ({
  visitKey: `5eed0000-0000-4000-8000-${String(n).padStart(12, '0')}`, visitDate, mileage, staffName: '김정비', records,
})
const HISTORY = [
  visit(2, '2026-10-24', [record({ recordId: 2 }), record({ recordId: 3, itemId: 5, itemName: '타이어 상태 점검', type: 'INSPECT', inspectResult: 'CAUTION', memo: '앞 타이어 마모' })], 52000),
  visit(1, '2026-06-01', [record({ recordId: 1, itemId: 3, itemName: '에어컨필터', type: 'EXTERNAL', date: '2026-06-01', source: 'CUSTOMER_STATEMENT' })]),
]
const page = (items, over = {}) => ({
  items, page: 0, size: 20, totalElements: items.length, totalPages: items.length ? 1 : 0, visitCount: 1,
  recordCount: items.reduce((n, v) => n + v.records.length, 0), ...over,
})
const visitCalls = () => fetchMock.mock.calls.map((c) => c[0]).filter((path) => path.startsWith('/api/vehicles/'))
const field = (label) => Array.from(dialog().querySelectorAll('.form-field')).find((f) => f.querySelector('label').textContent.startsWith(label))
const setValue = (el, value) => act(() => {
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
})

const READY = { status: 'ready', plateNumber: '78라0004', model: 'K5', modelYear: 2020, latestMileage: 45000, customerName: '최지은' }

function renderDialog(props = {}) {
  const onClose = props.onClose ?? vi.fn()
  render(<VisitHistoryDialog vehicleId={4} vehicle={READY} onClose={onClose} {...props} />)
  return onClose
}

describe('공통 정비 이력 대화상자 (P1-보완 03)', () => {
  it('차량 요약·방문 횟수(visitCount)·과거 기록 안내, 이력은 읽기 전용(수정·방문 기록 없음)', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page(HISTORY))
    renderDialog()
    expect(dialog().querySelector('[role="status"]')).not.toBeNull() // 불러오는 중
    await settle()

    const d = dialog()
    expect(d.querySelector('h2').textContent).toBe('정비·점검 이력')
    expect(d.textContent).toContain('최지은')
    const facts = Array.from(d.querySelectorAll('.history-dialog__facts dd')).map((dd) => dd.textContent)
    // 방문 횟수는 묶음 수(2)가 아니라 visitCount(1) — 외부만 있는 방문 제외(POL-45)
    expect(facts).toEqual(['K5 · 2020년식', '45,000 km', '1회'])
    expect(d.querySelector('.history-dialog__note').textContent).toContain('지금의 점검 주기·다음 정비일은 차량 상세')
    // 이력: 목록 제목은 모달 제목(h2) 아래 h3, 방문 2개, 외부 기록은 「고객 진술」
    expect(d.querySelector('.visit-history h3').textContent).toBe('정비 이력')
    expect(d.querySelectorAll('.visit-item')).toHaveLength(2)
    expect(d.textContent).toContain('고객 진술')
    expect(d.textContent).toContain('앞 타이어 마모')
    // 읽기 전용
    expect(d.querySelector('.visit-record__edit')).toBeNull()
    expect(buttonIn(d, '방문 기록')).toBeUndefined()
    expect(d.querySelector('.visit-item__link')).toBeNull() // 대화상자 안에는 S-11 「상세보기 →」를 두지 않는다(#314 ①)
    expect(visitCalls()).toEqual(['/api/vehicles/4/visits?page=0&size=10'])
    expect(d.querySelector('.history-dialog__result').textContent).toBe('전체 기록 3건') // 방문(묶음)과 기록 건수를 나눠 보인다
  })

  it('연식·주행거리가 비어 있으면 「미입력」 — 불러오지 못한 것과 구분', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page([]))
    renderDialog({ vehicle: { ...READY, modelYear: null, latestMileage: null } })
    await settle()
    const facts = Array.from(dialog().querySelectorAll('.history-dialog__facts dd')).map((dd) => dd.textContent)
    expect(facts).toEqual(['K5 · 연식 미입력', '미입력', '1회'])
    expect(dialog().textContent).not.toContain('불러오지 못했습니다')
  })

  it('이력이 없으면 「정비 이력이 없습니다.」, 방문 기록 버튼은 없다(읽기 전용)', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page([], { visitCount: 0 }))
    renderDialog()
    await settle()
    expect(dialog().textContent).toContain('정비 이력이 없습니다.')
    expect(buttonIn(dialog(), '방문 기록')).toBeUndefined()
  })

  it('차량 정보를 불러오는 중·실패는 요약 자리에서 따로 안내하고, 실패면 사람이 누를 때만 다시 불러온다', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page(HISTORY))
    const onRetry = vi.fn()
    renderDialog({ vehicle: { status: 'error', plateNumber: '78라0004', customerName: '최지은', onRetry } })
    await settle()
    const summary = dialog().querySelector('.history-dialog__summary')
    expect(summary.textContent).toContain('차량 정보를 불러오지 못했습니다.')
    expect(summary.querySelector('.history-dialog__facts')).toBeNull()
    expect(onRetry).not.toHaveBeenCalled()
    click(buttonIn(summary, '다시 불러오기'))
    await settle() // Button은 중복 클릭 방지(submitGuard)를 거쳐 onClick을 부른다
    expect(onRetry).toHaveBeenCalledTimes(1)
    // 이력은 따로 보인다
    expect(dialog().querySelectorAll('.visit-item')).toHaveLength(2)
  })

  it('404(없는 차량·다른 정비소 차량)는 「차량을 찾을 수 없습니다.」', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
    renderDialog()
    await settle()
    expect(dialog().textContent).toContain('차량을 찾을 수 없습니다.')
    expect(dialog().querySelectorAll('.visit-item')).toHaveLength(0)
  })

  it('조회 실패는 자동으로 다시 부르지 않고, 다시 불러오기를 누르면 그때 부른다', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = fail(500, 'INTERNAL_ERROR', '잠시 후 다시 시도해 주세요.')
    renderDialog()
    await settle()
    expect(dialog().textContent).toContain('정비 이력을 불러오지 못했습니다.')
    expect(visitCalls()).toHaveLength(1)

    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page(HISTORY))
    click(buttonIn(dialog(), '다시 불러오기'))
    await settle()
    expect(visitCalls()).toHaveLength(2)
    expect(dialog().querySelectorAll('.visit-item')).toHaveLength(2)
  })

  it('재점검 대상 항목(highlightItemIds)의 기록에만 「재점검 대상」 꼬리표', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page(HISTORY))
    renderDialog({ highlightItemIds: [1] })
    await settle()
    const tagged = Array.from(dialog().querySelectorAll('.visit-record')).filter((li) => li.querySelector('.visit-record__target'))
    expect(tagged).toHaveLength(1)
    expect(tagged[0].textContent).toContain('엔진오일')
    expect(tagged[0].querySelector('.visit-record__target').textContent).toBe('재점검 대상')
  })

  it('쪽 번호(P1-보완): 한 쪽 10개, 누를 때만 그 쪽을 받아 바꿔 보인다', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page([HISTORY[0]], { size: 10, totalElements: 11, totalPages: 2 }))
    routes['/api/vehicles/4/visits?page=1&size=10'] = ok(page([HISTORY[1]], { page: 1, size: 10, totalElements: 11, totalPages: 2 }))
    renderDialog()
    await settle()
    expect(dialog().querySelectorAll('.visit-item')).toHaveLength(1)
    expect(dialog().querySelector('.pager__range').textContent).toBe('이력 11건 중 1–1')
    click(buttonIn(dialog(), '2'))
    await settle()
    expect(dialog().querySelectorAll('.visit-item')).toHaveLength(1)
    expect(dialog().querySelector('.pager__range').textContent).toBe('이력 11건 중 11–11')
    expect(buttonIn(dialog(), '다음 쪽').getAttribute('aria-disabled')).toBe('true')
  })

  it('필터(03-2) 항목 선택지: 13 전체를 정렬 순서로, 끈 항목은 「(사용 안 함)」 — 지난 이력에 남아 있으므로', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page(HISTORY))
    renderDialog()
    await settle()
    const options = Array.from(field('항목').querySelectorAll('option')).map((o) => o.textContent)
    expect(options).toEqual(['전체 항목', '엔진오일', '에어컨필터', '배터리 (사용 안 함)'])
  })

  it('필터는 [조회]를 눌러야 요청하고, 서버가 거른 결과·건수를 그대로 보인다(방문 횟수는 필터와 무관)', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page(HISTORY))
    routes['/api/vehicles/4/visits?page=0&size=10&itemId=3&from=2026-01-01&to=2026-06-30'] = ok(page([HISTORY[1]], { visitCount: 1 }))
    renderDialog()
    await settle()

    setValue(field('항목').querySelector('select'), '3')
    setValue(field('시작일').querySelector('input'), '2026-01-01')
    setValue(field('종료일').querySelector('input'), '2026-06-30')
    expect(visitCalls()).toEqual(['/api/vehicles/4/visits?page=0&size=10']) // 입력하는 동안은 부르지 않는다
    click(buttonIn(dialog(), '조회'))
    await settle()

    expect(visitCalls()).toEqual(['/api/vehicles/4/visits?page=0&size=10', '/api/vehicles/4/visits?page=0&size=10&itemId=3&from=2026-01-01&to=2026-06-30'])
    expect(dialog().querySelectorAll('.visit-item')).toHaveLength(1)
    expect(dialog().querySelector('.history-dialog__result').textContent).toBe('조건에 맞는 방문 1건 · 기록 1건')
    expect(Array.from(dialog().querySelectorAll('.history-dialog__facts dd')).map((dd) => dd.textContent)[2]).toBe('1회')
    expect(dialog().querySelector('.history-dialog__result').getAttribute('role')).toBe('status')
  })

  it('시작일 > 종료일이면 요청하지 않고 시작일 칸에 서버와 같은 문구', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page(HISTORY))
    renderDialog()
    await settle()
    setValue(field('시작일').querySelector('input'), '2026-12-31')
    setValue(field('종료일').querySelector('input'), '2026-01-01')
    click(buttonIn(dialog(), '조회'))
    await settle()
    expect(visitCalls()).toEqual(['/api/vehicles/4/visits?page=0&size=10'])
    expect(field('시작일').textContent).toContain('시작일은 종료일보다 늦을 수 없습니다.')
    expect(field('시작일').querySelector('input').getAttribute('aria-invalid')).toBe('true')
    expect(field('종료일').querySelector('input').value).toBe('2026-01-01') // 입력값 유지(POL-121)
  })

  it('조건에 맞는 이력이 없으면 「조건에 맞는 이력이 없습니다.」 + [필터 초기화] → 필터 없이 다시 받고 칸도 비운다', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page(HISTORY))
    routes['/api/vehicles/4/visits?page=0&size=10&itemId=6'] = ok(page([]))
    renderDialog()
    await settle()
    setValue(field('항목').querySelector('select'), '6')
    click(buttonIn(dialog(), '조회'))
    await settle()

    expect(dialog().textContent).toContain('조건에 맞는 이력이 없습니다.')
    expect(dialog().textContent).not.toContain('정비 이력이 없습니다.') // 전체 이력 없음과 섞지 않는다
    expect(dialog().querySelector('.history-dialog__result').textContent).toBe('조건에 맞는 방문 0건 · 기록 0건')
    const resets = Array.from(dialog().querySelectorAll('button')).filter((b) => b.textContent.trim() === '필터 초기화')
    expect(resets).toHaveLength(2) // 필터 줄 · 빈 결과 안내
    click(resets[1])
    await settle()

    expect(visitCalls().at(-1)).toBe('/api/vehicles/4/visits?page=0&size=10')
    expect(field('항목').querySelector('select').value).toBe('')
    expect(dialog().querySelectorAll('.visit-item')).toHaveLength(2)
    expect(buttonIn(dialog(), '필터 초기화')).toBeUndefined() // 적용 중이 아니면 보이지 않는다
  })

  it('필터 중 쪽 이동은 같은 필터로 그 쪽을 받고, 필터를 바꾸면 1쪽부터(받은 쪽만 화면에서 거르지 않음)', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page(HISTORY))
    routes['/api/vehicles/4/visits?page=0&size=10&itemId=1'] = ok(page([HISTORY[0]], { size: 10, totalElements: 11, totalPages: 2 }))
    routes['/api/vehicles/4/visits?page=1&size=10&itemId=1'] = ok(page([HISTORY[1]], { page: 1, size: 10, totalElements: 11, totalPages: 2 }))
    renderDialog()
    await settle()
    setValue(field('항목').querySelector('select'), '1')
    click(buttonIn(dialog(), '조회'))
    await settle()
    click(buttonIn(dialog(), '2'))
    await settle()
    expect(visitCalls().at(-1)).toBe('/api/vehicles/4/visits?page=1&size=10&itemId=1')
    expect(dialog().querySelectorAll('.visit-item')).toHaveLength(1)
    // 필터를 초기화하면 1쪽부터 다시
    click(buttonIn(dialog(), '필터 초기화'))
    await settle()
    expect(visitCalls().at(-1)).toBe('/api/vehicles/4/visits?page=0&size=10')
  })

  it('닫기(×)는 onClose만 부른다', async () => {
    routes['/api/vehicles/4/visits?page=0&size=10'] = ok(page(HISTORY))
    const onClose = renderDialog()
    await settle()
    click(dialog().querySelector('.modal__close'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
