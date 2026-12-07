// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import TargetsPage from './TargetsPage.jsx'

// S-04 재점검 대상 (09 S-04, 08 14, chagok-frontend#27 테스트): 목록·순서·예약 있음 이동·[예약 등록] → M-02(차량 채움)·빈 상태·실패
// fetch만 대역으로 바꾸고 client.ts의 실제 해석을 거친다.

let fetchMock
let location
let navigate
let handlers

const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

/** 08 14 JSON 예시 그대로 */
const EXAMPLE = {
  asOf: '2026-11-24',
  items: [
    {
      customerId: 2, customerName: '이영희', phone: '010-0000-0002', vehicleId: 2, plateNumber: '34나0002',
      targetItems: [{ itemId: 1, name: '엔진오일', status: 'DUE', nextDueDate: '2026-11-14', baseDate: '2026-05-14' }],
      activeReservation: { reservationId: 3, reservedAt: '2026-11-26T10:00:00' },
    },
    {
      customerId: 1, customerName: '김민수', phone: '010-0000-0001', vehicleId: 1, plateNumber: '12가0001',
      targetItems: [{ itemId: 1, name: '엔진오일', status: 'DUE', nextDueDate: '2026-11-17', baseDate: '2026-05-17' }],
      activeReservation: null,
    },
  ],
}

beforeEach(() => {
  handlers = { targets: () => ok(EXAMPLE) }
  fetchMock = vi.fn((url) => {
    if (url === '/api/targets') return Promise.resolve(handlers.targets())
    if (url === '/api/items') return Promise.resolve(ok([]))
    if (url === '/api/me') return Promise.resolve(ok({ staffId: 2, name: '김정비', role: 'MECHANIC', shopId: 1, shopName: '차곡카센터' }))
    if (url === '/api/staff/assignees') return Promise.resolve(ok({ items: [{ staffId: 1, name: '박사장', role: 'OWNER', colorIndex: 0 }, { staffId: 2, name: '김정비', role: 'MECHANIC', colorIndex: 1 }] }))
    return Promise.resolve(fail(404, 'NOT_FOUND', '찾을 수 없습니다.'))
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function LocationProbe() {
  location = useLocation()
  navigate = useNavigate()
  return null
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/targets']}>
      <Routes>
        <Route path="/targets" element={<TargetsPage />} />
        <Route path="/" element={<p>S-02</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const button = (text, root = document) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const rows = () => Array.from(document.querySelectorAll('.target-row'))

describe('S-04 재점검 대상', () => {
  it('행동 순서: [점검 이력] → 문자 초안 → 결과 기록 → 예약 → 펼치기 (P1-보완 03)', async () => {
    renderPage()
    await settle()
    const action = rows()[1].querySelector('.target-row__action')
    const labels = Array.from(action.querySelectorAll('button')).map((b) => b.textContent.trim() || b.getAttribute('aria-label'))
    expect(labels[0]).toBe('점검 이력')
    expect(labels.slice(-2)).toEqual(['예약 등록', '12가0001 대상 항목 펼치기'])
    expect(labels.indexOf('점검 이력')).toBeLessThan(labels.indexOf('예약 등록'))
    expect(action.querySelector('button').getAttribute('aria-label')).toBe('12가0001 점검 이력')
  })

  it('[점검 이력] → 그 차량의 공통 정비 이력(09로 차종·연식 채움, 재점검 대상 항목 꼬리표), 닫아도 펼침·위치 그대로 (P1-보완 03)', async () => {
    const extra = {
      '/api/vehicles/1': { vehicleId: 1, plateNumber: '12가0001', model: '아반떼', modelYear: 2019, latestMileage: 60000, version: 0, active: true, customer: { customerId: 1, name: '김민수', phone: '010-0000-0001', consent: true } },
      '/api/vehicles/1/visits?page=0&size=10': {
        items: [{
          visitKey: '5eed0000-0000-4000-8000-000000000001', visitDate: '2026-05-17', mileage: 52000, staffName: '김정비',
          records: [
            { recordId: 1, itemId: 1, itemName: '엔진오일', type: 'REPLACE', date: '2026-05-17', memo: null, source: 'SHOP', inspectResult: null, version: 0, edited: false, staff: { staffId: 2, name: '김정비' }, mileage: null },
            { recordId: 2, itemId: 2, itemName: '에어클리너', type: 'INSPECT', date: '2026-05-17', memo: null, source: 'SHOP', inspectResult: 'GOOD', version: 0, edited: false, staff: { staffId: 2, name: '김정비' }, mileage: null },
          ],
        }],
        page: 0, size: 20, totalElements: 1, totalPages: 1, visitCount: 1,
      },
    }
    const base = fetchMock.getMockImplementation()
    fetchMock.mockImplementation((url) => (url in extra ? Promise.resolve(ok(extra[url])) : base(url)))
    renderPage()
    await settle()

    click(rows()[0].querySelector('.target-row__toggle')) // 첫 줄을 펼쳐 둔다
    click(button('점검 이력', rows()[1]))
    await settle()
    await settle()

    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog.textContent).toContain('12가0001')
    expect(dialog.textContent).toContain('김민수')
    expect(dialog.textContent).not.toContain('010-0000-0001') // 대화상자에는 연락처를 넣지 않는다
    expect(Array.from(dialog.querySelectorAll('.history-dialog__facts dd')).map((dd) => dd.textContent)).toEqual(['아반떼 · 2019년식', '60,000 km', '1회'])
    const tagged = Array.from(dialog.querySelectorAll('.visit-record')).filter((li) => li.querySelector('.visit-record__target'))
    expect(tagged.map((li) => li.querySelector('.visit-record__item').textContent)).toEqual(['엔진오일'])
    expect(dialog.querySelector('.visit-record__edit')).toBeNull()

    click(dialog.querySelector('.modal__close'))
    await settle()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(location.pathname).toBe('/targets')
    expect(rows()[0].querySelector('.target-row__toggle').getAttribute('aria-expanded')).toBe('true')
    expect(rows()[1].querySelector('.target-row__toggle').getAttribute('aria-expanded')).toBe('false')
    // 대상 목록(14)은 다시 부르지 않는다 — 목록 순서·위치가 바뀌지 않음
    expect(fetchMock.mock.calls.filter((c) => c[0] === '/api/targets')).toHaveLength(1)
  })

  it('P0-나머지 꼬리표 (#29, F-CYC-02): 펼치면 항목 옆에 "지난 방문 거절"·"지난 점검 주의(메모)", 상태는 서버 값 그대로', async () => {
    const withNotes = structuredClone(EXAMPLE)
    withNotes.items[0].targetItems[0].lastDecline = { date: '2026-10-24', memo: null }
    withNotes.items[1].targetItems[0].lastCaution = { date: '2026-09-24', memo: '앞 타이어 마모' }
    handlers.targets = () => ok(withNotes)
    renderPage()
    await settle()
    for (const row of rows()) click(row.querySelector('.target-row__toggle'))
    await settle()
    const tags = Array.from(document.querySelectorAll('.target-row__detail .item-status-list__tag')).map((t) => t.textContent)
    expect(tags).toEqual(['지난 방문 거절(2026.10.24)', '지난 점검 주의(2026.09.24, 앞 타이어 마모)'])
    expect(rows()[0].querySelector('.target-row__detail').textContent).toContain('도래')
  })

  it('꼬리표 필드가 null·없음(P0-핵심 서버)이면 꼬리표 없음', async () => {
    renderPage()
    await settle()
    click(rows()[0].querySelector('.target-row__toggle'))
    await settle()
    expect(document.querySelectorAll('.target-row__detail .item-status-list__tag')).toHaveLength(0)
  })

  it('머리(기준일·대상 차량 수)와 줄을 서버 순서 그대로, 연락처는 받은 값 그대로', async () => {
    renderPage()
    await settle()
    expect(document.body.textContent).toContain('기준일 2026년 11월 24일 (화) · 대상 차량 2대')
    expect(rows().map((r) => r.querySelector('.target-row__vehicle .license-plate').textContent)).toEqual(['34나0002', '12가0001'])
    expect(rows()[0].textContent).toContain('010-0000-0002')
    expect(rows()[0].textContent).toContain('도래 1')
  })

  it('예약 있음이면 버튼 대신 일시, 누르면 S-02 패널(/?date=&reservation=)', async () => {
    renderPage()
    await settle()
    expect(button('예약 등록', rows()[0])).toBeUndefined()
    click(button('예약 있음 · 11/26 10:00', rows()[0]))
    expect(location.pathname).toBe('/')
    expect(location.search).toBe('?date=2026-11-26&reservation=3')
  })

  it('[예약 등록] → M-02가 차량을 채워 열린다(차량 검색 없음, 담당 기본값 = 로그인 계정 #37)', async () => {
    renderPage()
    await settle()
    click(button('예약 등록', rows()[1]))
    await settle()
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog.textContent).toContain('예약 등록')
    expect(dialog.querySelector('.rsv-form__vehicle').textContent).toContain('12가0001')
    expect(dialog.querySelector('.rsv-form__vehicle').textContent).toContain('김민수')
    expect(dialog.querySelector('input[type="search"]')).toBeNull()
    expect(dialog.querySelector('select[id$="-assignee"]').value).toBe('2')
  })

  it('[예약 등록] → 점검 대상 항목(이름·상태·다음 정비일)을 차량 아래에 보이고 예약 목적에서 강조만 한다(체크 안 함, #110 10절)', async () => {
    fetchMock.mockImplementation((url) => {
      if (url === '/api/targets') return Promise.resolve(ok(EXAMPLE))
      if (url === '/api/items') return Promise.resolve(ok([
        { itemId: 1, code: 'ENGINE_OIL', name: '엔진오일', cycleMonths: 6, cycleKm: 10000, active: true, sortOrder: 1 },
        { itemId: 6, code: 'BATTERY', name: '배터리', cycleMonths: 36, cycleKm: 60000, active: true, sortOrder: 6 },
      ]))
      if (url === '/api/me') return Promise.resolve(ok({ staffId: 2, name: '김정비', role: 'MECHANIC', shopId: 1, shopName: '차곡카센터' }))
      if (url === '/api/staff/assignees') return Promise.resolve(ok({ items: [{ staffId: 2, name: '김정비', role: 'MECHANIC', colorIndex: 1 }] }))
      return Promise.resolve(fail(404, 'NOT_FOUND', '찾을 수 없습니다.'))
    })
    renderPage()
    await settle()
    click(button('예약 등록', rows()[1]))
    await settle()
    const dialog = document.querySelector('[role="dialog"]')
    const targets = dialog.querySelector('.rsv-form__targets')
    expect(targets.textContent).toContain('점검 대상 항목')
    expect(targets.textContent).toContain('엔진오일')
    expect(targets.textContent).toContain('도래')
    expect(targets.textContent).toContain('2026.11.17')
    const chips = Array.from(dialog.querySelectorAll('.purpose-chip'))
    const oil = chips.find((c) => c.textContent.includes('엔진오일'))
    const battery = chips.find((c) => c.textContent.includes('배터리'))
    expect(oil.classList.contains('is-target')).toBe(true)
    expect(oil.textContent).toContain('점검 대상')
    expect(oil.querySelector('input').checked).toBe(false) // 자동으로 체크하지 않는다
    expect(battery.classList.contains('is-target')).toBe(false)
    click(oil.querySelector('input'))
    expect(oil.querySelector('input').checked).toBe(true) // 사람이 고른다
  })

  it('펼치면 대상 항목의 다음 정비일·기준 기록일', async () => {
    renderPage()
    await settle()
    click(rows()[1].querySelector('.target-row__toggle'))
    expect(rows()[1].textContent).toContain('2026.11.17')
    expect(rows()[1].textContent).toContain('2026.05.17')
  })

  it('대상이 없으면 "지금 연락할 고객이 없습니다."', async () => {
    handlers.targets = () => ok({ asOf: '2026-11-24', items: [] })
    renderPage()
    await settle()
    expect(document.body.textContent).toContain('지금 연락할 고객이 없습니다.')
  })

  it('실패하면 안내 + 사람이 누르는 다시 시도만(자동 재요청 없음)', async () => {
    handlers.targets = () => fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    renderPage()
    await settle()
    const targetCalls = () => fetchMock.mock.calls.filter(([url]) => url === '/api/targets')
    expect(document.body.textContent).toContain('재점검 대상을 불러오지 못했습니다.')
    expect(targetCalls()).toHaveLength(1)
    handlers.targets = () => ok(EXAMPLE)
    click(button('다시 시도'))
    await settle()
    expect(targetCalls()).toHaveLength(2)
    expect(rows()).toHaveLength(2)
  })
})

// chagok-frontend#257: 검색·필터 2개·정렬·표시 개수·아래 쪽 넘김 — 값은 주소, 바꾸면 1쪽부터
describe('S-04 목록 도구 (#257)', () => {
  const many = Array.from({ length: 12 }, (_, i) => ({
    customerId: i + 1, customerName: `고객${String(i + 1).padStart(2, '0')}`, phone: `010-****-${String(i + 1).padStart(4, '0')}`,
    vehicleId: i + 1, plateNumber: `${10 + i}가${String(i + 1).padStart(4, '0')}`,
    targetItems: [{ itemId: i % 2 === 0 ? 1 : 4, name: i % 2 === 0 ? '엔진오일' : '브레이크패드', status: i < 6 ? 'DUE' : 'SOON', nextDueDate: `2026-11-${String(28 - i).padStart(2, '0')}`, baseDate: '2026-05-20' }],
    activeReservation: null, contactedAt: null,
  }))
  const setValue = (el, value) => act(() => {
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  })
  const select = (label) => Array.from(document.querySelectorAll('.list-controls__field')).find((f) => f.querySelector('span').textContent === label).querySelector('select')
  const names = () => rows().map((r) => r.querySelector('.target-row__customer b').textContent)
  const header = () => document.querySelector('.targets-page__header p').textContent
  const search = () => document.querySelector('input[type="search"]')
  /** 검색 멈춤(0.3초) + 주소 반영까지(#284, S-05 시험과 같은 방식) */
  const waitSearch = () => act(() => new Promise((resolve) => setTimeout(resolve, 400)))

  function renderAt(entry) {
    render(
      <MemoryRouter initialEntries={[entry]}>
        <Routes><Route path="/targets" element={<TargetsPage />} /></Routes>
        <LocationProbe />
      </MemoryRouter>,
    )
  }

  it('10대씩 쪽 넘김(아래), 검색 → 1쪽부터·「검색 결과 n대」, 필터 2개, 정렬, 결과 없음', async () => {
    handlers.targets = () => ok({ asOf: '2026-11-24', items: many })
    renderAt('/targets')
    await settle()
    expect(rows()).toHaveLength(10)
    expect(document.querySelector('.pager__range').textContent).toBe('12대 중 1–10')
    click(document.querySelector('[aria-label="2 쪽"]'))
    expect(location.search).toBe('?page=2')
    expect(names()).toEqual(['고객11', '고객12'])

    setValue(search(), '고객0')
    expect(search().value).toBe('고객0')
    expect(location.search).toBe('?page=2') // 치는 동안은 주소를 바꾸지 않는다(#284)
    await waitSearch()
    expect(new URLSearchParams(location.search).get('q')).toBe('고객0')
    expect(new URLSearchParams(location.search).get('page')).toBeNull()
    expect(rows()).toHaveLength(9)
    expect(header()).toContain('대상 차량 12대(도래 6대) · 검색 결과 9대')

    setValue(search(), '')
    await waitSearch()
    setValue(select('상태'), 'SOON')
    expect(names()).toEqual(['고객07', '고객08', '고객09', '고객10', '고객11', '고객12'])
    setValue(select('정비 항목'), '4')
    expect(location.search).toBe('?filter=SOON&item=4')
    expect(names()).toEqual(['고객08', '고객10', '고객12'])
    // 다음 정비일은 뒤 차량일수록 이르다 → 기본(서버 순서)과 거꾸로
    setValue(select('정렬'), 'nextDue')
    expect(location.search).toBe('?filter=SOON&item=4&sort=nextDue')
    expect(names()).toEqual(['고객12', '고객10', '고객08'])
    setValue(select('정렬'), 'server')
    expect(location.search).toBe('?filter=SOON&item=4')
    expect(names()).toEqual(['고객08', '고객10', '고객12'])

    setValue(search(), '없는고객')
    await waitSearch()
    expect(document.body.textContent).toContain('조건에 맞는 대상 차량이 없습니다.')
    expect(document.querySelector('.pager')).toBeNull()
  })

  it('검색어는 멈춘 뒤 주소 ?q=로 옮기고, 뒤로 가기·주소 변경이면 검색창도 주소 값 (#284)', async () => {
    handlers.targets = () => ok({ asOf: '2026-11-24', items: many })
    renderAt('/targets?q=%EA%B3%A0%EA%B0%9D01')
    await settle()
    expect(search().value).toBe('고객01')
    expect(names()).toEqual(['고객01'])

    setValue(search(), '고객1')
    setValue(search(), '고객12')
    expect(new URLSearchParams(location.search).get('q')).toBe('고객01')
    await waitSearch()
    expect(new URLSearchParams(location.search).get('q')).toBe('고객12')
    expect(names()).toEqual(['고객12'])

    // 메뉴 다시 누름처럼 같은 라우트로 이동 — 검색창도 비고, 비운 검색창이 옛 검색어를 주소로 되돌리지 않는다
    act(() => navigate('/targets'))
    await waitSearch()
    expect(search().value).toBe('')
    expect(location.search).toBe('')
    expect(rows()).toHaveLength(10)

    act(() => navigate(-1))
    await waitSearch()
    expect(search().value).toBe('고객12')
    expect(names()).toEqual(['고객12'])
  })

  it('선택지에 없는 ?item=(직접 입력·항목이 빠짐)이면 필터를 걸지 않는다 — 선택창 「전체 항목」과 목록이 같다', async () => {
    handlers.targets = () => ok({ asOf: '2026-11-24', items: many })
    renderAt('/targets?item=99')
    await settle()
    expect(select('정비 항목').value).toBe('')
    expect(rows()).toHaveLength(10)
    expect(header()).not.toContain('검색 결과')
  })

  it('주소로 바로 열면 같은 조건 — 범위를 넘는 쪽은 마지막 쪽', async () => {
    handlers.targets = () => ok({ asOf: '2026-11-24', items: many })
    renderAt('/targets?item=1&size=20&page=9')
    await settle()
    expect(select('정비 항목').value).toBe('1')
    expect(select('표시 개수').value).toBe('20')
    expect(names()).toEqual(['고객01', '고객03', '고객05', '고객07', '고객09', '고객11'])
  })
})

