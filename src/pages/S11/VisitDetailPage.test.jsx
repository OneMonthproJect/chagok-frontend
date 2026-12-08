// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import { todaySeoul } from '@/shared/lib/date'
import VisitDetailPage from './VisitDetailPage.jsx'

// S-11 방문 상세 (P1-보완 03-3, chagok-docs#317·#314, 08 55·09·11·13):
// 55로 방문 한 건(새로 고침·주소로도 열림), 방문 요약·기록 카드(메모 전체·기록 날짜·주행거리·담당), 항목별 지난 기록(11 첫 쪽 한 번, 최대 3건),
// 도면 재활용(이 방문에서 한 항목 = 구분 글자, 안 한 항목 = 「기록 없음」, 상태 색 없음), 404·주소 형식 → 찾을 수 없음,
// 기록 수정(M-03 37)·수정 이력(38)은 S-07과 같은 규칙 — 저장 뒤 55·11 다시, 409면 55만 다시. 「← 차량 상세」.
// P2-E4 2단계(chagok-frontend#223): 사용 부품(83) 목록, 「사용 부품 고치기」(84 — 권한·저장 뒤 83 다시·409 재고 부족 그 줄·403 안내·입력 유지).

const TODAY = todaySeoul()
const KEY = '5eed0000-0000-4000-8000-000000000015'
const OWNER = { staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '차곡카센터' }

const VEHICLE = {
  vehicleId: 10, plateNumber: '55차0010', model: '쏘나타', modelYear: 2018, latestMileage: 97000, version: 0, active: true,
  customer: { customerId: 10, name: '오세훈', phone: '010-0000-0010', consent: true },
}
const record = (over = {}) => ({
  recordId: 16, itemId: 1, itemName: '엔진오일', type: 'REPLACE', date: TODAY, memo: null, source: 'SHOP', inspectResult: null,
  version: 0, edited: false, staff: { staffId: 2, name: '김정비' }, mileage: 45000, ...over,
})
const VISIT = {
  visitKey: KEY, visitDate: TODAY, mileage: 50000, staffName: '김정비',
  records: [
    record({ memo: '엔진오일 누유 확인\n다음 방문 때 재확인' }),
    record({ recordId: 17, itemId: 5, itemName: '타이어 상태 점검', type: 'INSPECT', inspectResult: 'CAUTION', edited: true, version: 2 }),
  ],
}
const OLD = (n, date, records) => ({ visitKey: `5eed0000-0000-4000-8000-00000000000${n}`, visitDate: date, mileage: null, staffName: '김정비', records })
const HISTORY = {
  items: [
    { ...VISIT },
    OLD(3, '2026-08-01', [record({ recordId: 13, date: '2026-08-01', type: 'DECLINE' })]),
    OLD(2, '2026-05-01', [record({ recordId: 12, date: '2026-05-01' }), record({ recordId: 22, itemId: 5, itemName: '타이어 상태 점검', date: '2026-05-01', type: 'INSPECT', inspectResult: 'GOOD' })]),
    OLD(1, '2026-02-01', [record({ recordId: 11, date: '2026-02-01' })]),
    OLD(0, '2025-11-01', [record({ recordId: 10, date: '2025-11-01' })]),
  ],
  page: 0, size: 10, totalElements: 5, totalPages: 1, visitCount: 5, recordCount: 7,
}
const ITEMS = [
  { itemId: 1, code: 'ENGINE_OIL', name: '엔진오일', cycleMonths: 6, cycleKm: 10000, active: true, sortOrder: 1 },
  { itemId: 2, code: 'AIR_CLEANER', name: '에어클리너', cycleMonths: 12, cycleKm: 15000, active: true, sortOrder: 2 },
  { itemId: 5, code: 'TIRE', name: '타이어 상태 점검', cycleMonths: 6, cycleKm: 10000, active: true, sortOrder: 5 },
]

/** 83 (P2-E4 2단계 계약 Usage) */
const PARTS = {
  visitKey: KEY,
  parts: [
    { partId: 1, partNo: 'OIL-5W30', name: '엔진오일 5W-30', unit: 'L', quantity: 4, source: 'STOCK' },
    { partId: 8, partNo: 'WPR-600', name: '와이퍼 블레이드 600mm', unit: 'EA', quantity: 2, source: 'CUSTOMER' },
  ],
}
const MECHANIC = { staffId: 2, name: '김정비', role: 'MECHANIC', shopId: 1, shopName: '차곡카센터' }

let fetchMock
let routes
let location

const jsonResponse = (status, body) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
const ok = (data) => () => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) => () =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

beforeEach(() => {
  routes = {
    '/api/me': ok(OWNER),
    '/api/vehicles/10': ok(VEHICLE),
    [`/api/vehicles/10/visits/${KEY}`]: ok(VISIT),
    '/api/vehicles/10/visits?page=0&size=10': ok(HISTORY),
    '/api/items': ok(ITEMS),
    '/api/staff/assignees': ok({ items: [{ staffId: 1, name: '박사장', role: 'OWNER', colorIndex: 0 }, { staffId: 2, name: '김정비', role: 'MECHANIC', colorIndex: 1 }] }),
    '/api/records/17/revisions': ok({ items: [] }),
    [`/api/vehicles/10/visits/${KEY}/parts`]: ok(PARTS),
  }
  fetchMock = vi.fn((path, init) => {
    const method = init?.method ?? 'GET'
    const handler = routes[`${method === 'GET' ? '' : `${method} `}${path}`]
    if (!handler) return Promise.reject(new Error(`unexpected ${path}`))
    return handler()
  })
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

function renderPage(entry = `/vehicles/10/visits/${KEY}`) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/vehicles/:vehicleId/visits/:visitKey" element={<VisitDetailPage />} />
        <Route path="/vehicles/:vehicleId" element={<p>S-07</p>} />
        <Route path="/" element={<p>S-02</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const calledPaths = () => fetchMock.mock.calls.map(([path]) => path)
const cards = () => Array.from(document.querySelectorAll('.record-card'))
const dialog = () => document.querySelector('[role="dialog"]')
const buttonIn = (root, text) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent.trim() === text)

describe('S-11 방문 상세', () => {
  it('55·09·11·13을 한 번씩 부르고 머리에 차량번호, 「← 차량 상세」는 S-07로', async () => {
    renderPage()
    await settle()
    expect(calledPaths().sort()).toEqual(
      ['/api/items', '/api/me', '/api/vehicles/10', '/api/vehicles/10/visits?page=0&size=10', `/api/vehicles/10/visits/${KEY}`, `/api/vehicles/10/visits/${KEY}/parts`].sort(),
    )
    expect(document.querySelector('h1').textContent).toBe('방문 상세')
    expect(document.querySelector('.s11__subtitle').textContent).toBe('55차0010 · 쏘나타')
    const back = document.querySelector('.s11__back')
    expect(back.getAttribute('href')).toBe('/vehicles/10')
    click(back)
    expect(location.pathname).toBe('/vehicles/10')
  })

  it('방문 요약: 방문일·주행거리·담당·기록 건수', async () => {
    renderPage()
    await settle()
    const dd = Array.from(document.querySelectorAll('.s11__summary dd')).map((d) => d.textContent)
    expect(dd).toEqual([TODAY.replaceAll('-', '.'), '50,000 km', '김정비', '2건'])
  })

  it('외부 기록이 있으면 요약에 「고객 진술 포함」, 카드에 「고객 진술」', async () => {
    routes[`/api/vehicles/10/visits/${KEY}`] = ok({
      ...VISIT, records: [record({ type: 'EXTERNAL', source: 'CUSTOMER_STATEMENT', date: '2026-06-01', mileage: null })],
    })
    renderPage()
    await settle()
    expect(document.querySelector('.s11__tag').textContent).toBe('고객 진술 포함')
    expect(cards()[0].querySelector('.visit-record__source').textContent).toBe('고객 진술')
    expect(cards()[0].textContent).toContain('2026.06.01')
  })

  it('기록 카드: 항목·구분·점검 결과, 기록 날짜·주행거리·담당·메모 전체', async () => {
    renderPage()
    await settle()
    const [oil, tire] = cards()
    expect(oil.querySelector('h3').textContent).toBe('엔진오일')
    expect(oil.querySelector('.visit-record__type').textContent).toBe('교체')
    const facts = Array.from(oil.querySelectorAll('.record-card__fact dd')).map((d) => d.textContent)
    expect(facts).toEqual([TODAY.replaceAll('-', '.'), '45,000 km', '김정비', '엔진오일 누유 확인\n다음 방문 때 재확인'])
    expect(tire.querySelector('.visit-record__result').textContent).toBe('주의')
    expect(Array.from(tire.querySelectorAll('.record-card__fact dd')).at(-1).textContent).toBe('—')
  })

  it('항목별 지난 기록: 11 첫 쪽에서 이 방문보다 오래된 같은 항목, 최신순 최대 3건(날짜·구분·결과)', async () => {
    renderPage()
    await settle()
    const [oil, tire] = cards()
    const lines = (card) => Array.from(card.querySelectorAll('.record-card__previous-list li')).map((li) => li.textContent)
    expect(lines(oil)).toEqual(['2026.08.01 · 거절', '2026.05.01 · 교체', '2026.02.01 · 교체'])
    expect(lines(tire)).toEqual(['2026.05.01 · 점검 · 양호'])
    expect(document.body.textContent).toContain('더 오래된 기록은 차량 상세의 정비 이력에서')
  })

  it('11 첫 쪽 밖의 방문(11번째 이후)은 「없다」 대신 차량 상세의 정비 이력에서 확인하라고 안내한다 (#192 PM 사후 리뷰 major 2)', async () => {
    const recent = Array.from({ length: 10 }, (_, i) =>
      OLD(i, `2026-1${i % 2}-0${i + 1}`, [record({ recordId: 100 + i, date: `2026-1${i % 2}-0${i + 1}` })]),
    )
    routes['/api/vehicles/10/visits?page=0&size=10'] = ok({ ...HISTORY, items: recent, totalElements: 15, totalPages: 2, visitCount: 15 })
    renderPage()
    await settle()
    for (const card of cards()) {
      expect(card.querySelector('.record-card__previous-note').textContent).toBe(
        '최근 방문 기록보다 오래된 방문이라 여기서는 지난 기록을 보여 주지 않습니다. 차량 상세의 정비 이력에서 확인하세요.',
      )
      expect(card.querySelector('.record-card__previous-list')).toBeNull()
    }
    // 11은 첫 쪽 한 번만 부른다(새 조회 없음)
    expect(calledPaths().filter((p) => p.startsWith('/api/vehicles/10/visits?'))).toEqual(['/api/vehicles/10/visits?page=0&size=10'])
  })

  it('지난 기록이 없으면 안내, 11 실패면 지난 기록만 실패 안내 + 다시 불러오기(본문은 그대로)', async () => {
    routes['/api/vehicles/10/visits?page=0&size=10'] = ok({ ...HISTORY, items: [VISIT], totalElements: 1 })
    renderPage()
    await settle()
    expect(cards()[0].querySelector('.record-card__previous-note').textContent).toBe('이전 방문의 같은 항목 기록이 없습니다.')

    // 11 쪽이 더 있으면(첫 쪽 10회만 봄) 「없다」고 단정하지 않는다
    cleanup()
    routes['/api/vehicles/10/visits?page=0&size=10'] = ok({ ...HISTORY, items: [VISIT], totalElements: 11, totalPages: 2 })
    renderPage()
    await settle()
    expect(cards()[0].querySelector('.record-card__previous-note').textContent).toBe('최근 방문 기록 안에는 같은 항목 기록이 없습니다.')

    cleanup()
    routes['/api/vehicles/10/visits?page=0&size=10'] = fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    renderPage()
    await settle()
    expect(cards()).toHaveLength(2)
    expect(cards()[0].querySelector('.record-card__previous-note').textContent).toBe('지난 기록을 불러오지 못했습니다.')
    routes['/api/vehicles/10/visits?page=0&size=10'] = ok(HISTORY)
    click(buttonIn(document, '다시 불러오기'))
    await settle()
    expect(cards()[0].querySelectorAll('.record-card__previous-list li')).toHaveLength(3)
  })

  it('도면 재활용: 13 순서대로, 이 방문에서 한 항목은 차콜 번호 + 구분 글자, 안 한 항목은 실버 번호 + 「기록 없음」(상태 색 없음)', async () => {
    renderPage()
    await settle()
    const callouts = Array.from(document.querySelectorAll('.vd__callout'))
    expect(callouts.map((c) => [c.dataset.code, c.querySelector('.vd__tag').textContent])).toEqual([
      ['ENGINE_OIL', '교체'], ['AIR_CLEANER', '기록 없음'], ['TIRE', '점검'],
    ])
    const markers = Array.from(document.querySelectorAll('.vd__marker'))
    expect(markers.map((m) => m.className)).toEqual([
      'vd__marker vd__marker--managed', 'vd__marker vd__marker--general', 'vd__marker vd__marker--managed',
    ])
    expect(document.querySelector('.status-badge')).toBeNull()
    expect(document.querySelector('.vd [tabindex], .vd button, .vd a')).toBeNull() // 읽기 전용
  })

  it('13 실패면 도면 자리만 실패 안내 + 다시 불러오기', async () => {
    routes['/api/items'] = fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    renderPage()
    await settle()
    expect(document.body.textContent).toContain('도면에 쓸 항목 정보를 불러오지 못했습니다.')
    expect(cards()).toHaveLength(2)
  })

  it('55가 404(없는 차량·남의 차량·그 차량에 없는 방문)면 찾을 수 없음 + 홈으로', async () => {
    routes[`/api/vehicles/10/visits/${KEY}`] = fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
    renderPage()
    await settle()
    expect(document.body.textContent).toContain('찾을 수 없습니다.')
    expect(cards()).toHaveLength(0)
    expect(document.querySelector('.s11__subtitle')).toBeNull()
    click(buttonIn(document, '홈으로'))
    expect(location.pathname).toBe('/')
  })

  it('주소 형식이 틀리면(visitKey가 UUID가 아님·vehicleId가 정수가 아님) 부르지 않고 찾을 수 없음', async () => {
    for (const entry of ['/vehicles/10/visits/not-a-key', `/vehicles/abc/visits/${KEY}`]) {
      cleanup()
      fetchMock.mockClear()
      renderPage(entry)
      await settle()
      expect(document.body.textContent).toContain('찾을 수 없습니다.')
      expect(calledPaths().filter((p) => p.startsWith('/api/vehicles'))).toEqual([])
    }
  })

  it('55 실패(500)는 다시 불러오기 — 자동으로 다시 부르지 않는다(POL-125)', async () => {
    routes[`/api/vehicles/10/visits/${KEY}`] = fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    renderPage()
    await settle()
    expect(calledPaths().filter((p) => p === `/api/vehicles/10/visits/${KEY}`)).toHaveLength(1)
    routes[`/api/vehicles/10/visits/${KEY}`] = ok(VISIT)
    click(buttonIn(document, '다시 불러오기'))
    await settle()
    expect(cards()).toHaveLength(2)
  })
})

describe('S-11 기록 수정·수정 이력 (S-07과 같은 규칙, 08 37·38)', () => {
  it('「수정됨」 → 수정 이력 패널(38)', async () => {
    renderPage()
    await settle()
    click(cards()[1].querySelector('.visit-record__edited'))
    await settle()
    expect(calledPaths()).toContain('/api/records/17/revisions')
    expect(dialog().textContent).toContain('타이어 상태 점검')
  })

  it('「수정」 → M-03, 저장하면 55·11을 다시 부른다', async () => {
    routes['PATCH /api/records/16'] = ok({ recordId: 16, vehicleId: 10, version: 1 })
    renderPage()
    await settle()
    click(cards()[0].querySelector('.visit-record__edit'))
    await settle()
    expect(dialog().textContent).toContain('55차0010')
    const memo = Array.from(dialog().querySelectorAll('textarea'))[0]
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
    act(() => {
      setter.call(memo, '바꾼 메모')
      memo.dispatchEvent(new Event('input', { bubbles: true }))
    })
    click(buttonIn(dialog(), '저장'))
    await settle()
    await settle()
    expect(dialog()).toBeNull()
    expect(calledPaths().filter((p) => p === `/api/vehicles/10/visits/${KEY}`)).toHaveLength(2)
    expect(calledPaths().filter((p) => p === '/api/vehicles/10/visits?page=0&size=10')).toHaveLength(2)
  })

  it('409면 55만 다시 불러 최신 version으로 바꾸고 모달·입력은 그대로', async () => {
    routes['PATCH /api/records/16'] = fail(409, 'CONCURRENT_MODIFICATION', '다른 사용자가 먼저 수정했습니다.')
    renderPage()
    await settle()
    click(cards()[0].querySelector('.visit-record__edit'))
    await settle()
    const memo = Array.from(dialog().querySelectorAll('textarea'))[0]
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
    act(() => {
      setter.call(memo, '바꾼 메모')
      memo.dispatchEvent(new Event('input', { bubbles: true }))
    })
    routes[`/api/vehicles/10/visits/${KEY}`] = ok({ ...VISIT, records: [record({ version: 3, memo: '남이 고친 메모' }), VISIT.records[1]] })
    click(buttonIn(dialog(), '저장'))
    await settle()
    await settle()
    expect(dialog()).not.toBeNull()
    expect(Array.from(dialog().querySelectorAll('textarea'))[0].value).toBe('바꾼 메모')
    expect(calledPaths().filter((p) => p === `/api/vehicles/10/visits/${KEY}`)).toHaveLength(2)
    expect(calledPaths().filter((p) => p === '/api/vehicles/10/visits?page=0&size=10')).toHaveLength(1)
  })

  it('409 뒤 55 다시 부르기가 실패해도 모달·입력은 그대로, 「최신 내용을 불러오지 못했습니다」 안내 (POL-124, 리뷰 major)', async () => {
    routes['PATCH /api/records/16'] = fail(409, 'CONCURRENT_MODIFICATION', '다른 사용자가 먼저 수정했습니다.')
    renderPage()
    await settle()
    click(cards()[0].querySelector('.visit-record__edit'))
    await settle()
    const memo = Array.from(dialog().querySelectorAll('textarea'))[0]
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
    act(() => {
      setter.call(memo, '바꾼 메모')
      memo.dispatchEvent(new Event('input', { bubbles: true }))
    })
    routes[`/api/vehicles/10/visits/${KEY}`] = fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    click(buttonIn(dialog(), '저장'))
    await settle()
    await settle()
    expect(dialog()).not.toBeNull()
    expect(Array.from(dialog().querySelectorAll('textarea'))[0].value).toBe('바꾼 메모')
    expect(dialog().textContent).toContain('최신 내용을 불러오지 못했습니다.')
  })

  it('409 뒤 55가 404(그사이 방문이 없어짐)면 모달·입력은 그대로 두되 「기록을 찾지 못했습니다」로 옛 version 저장을 막는다 (#192 PM 사후 리뷰 minor)', async () => {
    routes['PATCH /api/records/16'] = fail(409, 'CONCURRENT_MODIFICATION', '다른 사용자가 먼저 수정했습니다.')
    renderPage()
    await settle()
    click(cards()[0].querySelector('.visit-record__edit'))
    await settle()
    const memo = Array.from(dialog().querySelectorAll('textarea'))[0]
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
    act(() => {
      setter.call(memo, '바꾼 메모')
      memo.dispatchEvent(new Event('input', { bubbles: true }))
    })
    routes[`/api/vehicles/10/visits/${KEY}`] = fail(404, 'NOT_FOUND', '대상을 찾을 수 없습니다.')
    click(buttonIn(dialog(), '저장'))
    await settle()
    await settle()
    expect(dialog()).not.toBeNull()
    expect(Array.from(dialog().querySelectorAll('textarea'))[0].value).toBe('바꾼 메모')
    expect(dialog().textContent).toContain('최신 이력에서 이 기록을 찾지 못했습니다.')
    const patches = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH').length
    expect(patches()).toBe(1)
    click(buttonIn(dialog(), '저장'))
    await settle()
    expect(patches()).toBe(1) // 옛 version으로 다시 보내지 않는다
  })

  describe('사용 부품 (P2-E4 2단계, 83·84)', () => {
    const partsCard = () => document.querySelector('[aria-labelledby="s11-parts-title"]')
    const puts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT')
    function typeIn(el, value) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      act(() => {
        setter.call(el, value)
        el.dispatchEvent(new Event('input', { bubbles: true }))
      })
    }

    it('83 목록: 이름·품번·수량(단위)·출처, 기록 카드 아래', async () => {
      renderPage()
      await settle()
      const titles = Array.from(document.querySelectorAll('.s11 h2')).map((h) => h.textContent)
      expect(titles.indexOf('사용 부품')).toBe(titles.indexOf('이 방문의 기록') + 1)
      const rows = Array.from(partsCard().querySelectorAll('li')).map((li) => li.textContent)
      expect(rows).toEqual(['엔진오일 5W-30 OIL-5W304L · 정비소 재고', '와이퍼 블레이드 600mm WPR-6002개 · 고객 지참'])
      expect(buttonIn(partsCard(), '사용 부품 고치기').disabled).toBe(false)
    })

    it('사용 부품이 없으면 안내, 83 실패는 사람이 누르는 다시 불러오기', async () => {
      routes[`/api/vehicles/10/visits/${KEY}/parts`] = fail(500, 'INTERNAL_ERROR', '잠시 후 다시 시도해 주세요.')
      renderPage()
      await settle()
      expect(partsCard().textContent).toContain('사용 부품을 불러오지 못했습니다.')
      routes[`/api/vehicles/10/visits/${KEY}/parts`] = ok({ visitKey: KEY, parts: [] })
      click(buttonIn(partsCard(), '다시 불러오기'))
      await settle()
      expect(partsCard().textContent).toContain('기록된 사용 부품이 없습니다.')
    })

    it('정비사: 담당이 아닌 방문은 고치기 비활성 + 이유 (서버 403과 같은 규칙)', async () => {
      routes['/api/me'] = ok({ ...MECHANIC, staffId: 9 })
      renderPage()
      await settle()
      expect(buttonIn(partsCard(), '사용 부품 고치기').disabled).toBe(true)
      expect(partsCard().textContent).toContain('본인이 담당한 기록만 수정할 수 있습니다.')
    })

    it('고치기 → 수량 바꿔 저장: 84에 전체 목록(JSON 숫자)을 보내고 83을 다시 부른다', async () => {
      routes['/api/me'] = ok(MECHANIC) // 오늘 방문의 담당 정비사 → 켜짐
      routes[`PUT /api/vehicles/10/visits/${KEY}/parts`] = ok(PARTS)
      renderPage()
      await settle()
      click(buttonIn(partsCard(), '사용 부품 고치기'))
      await settle()
      typeIn(document.getElementById('s11-parts-1-quantity'), '3.5')
      click(buttonIn(partsCard(), '저장'))
      await settle()
      expect(puts()).toHaveLength(1)
      expect(JSON.parse(puts()[0][1].body)).toEqual({
        parts: [
          { partId: 1, quantity: 3.5, source: 'STOCK' },
          { partId: 8, quantity: 2, source: 'CUSTOMER' },
        ],
      })
      expect(calledPaths().filter((p) => p.endsWith('/parts'))).toHaveLength(3) // 83 → 84 → 83
      expect(buttonIn(partsCard(), '저장')).toBeUndefined() // 보기 모드로
    })

    it('모두 빼고 저장하면 빈 목록(전체 삭제)을 보낸다', async () => {
      routes[`PUT /api/vehicles/10/visits/${KEY}/parts`] = ok({ visitKey: KEY, parts: [] })
      renderPage()
      await settle()
      click(buttonIn(partsCard(), '사용 부품 고치기'))
      await settle()
      click(partsCard().querySelector('[aria-label="엔진오일 5W-30 빼기"]'))
      await settle()
      click(partsCard().querySelector('[aria-label="와이퍼 블레이드 600mm 빼기"]'))
      await settle()
      click(buttonIn(partsCard(), '저장'))
      await settle()
      expect(JSON.parse(puts()[0][1].body)).toEqual({ parts: [] })
    })

    it('화면 검사: EA 소수·0은 보내지 않고 그 줄에', async () => {
      renderPage()
      await settle()
      click(buttonIn(partsCard(), '사용 부품 고치기'))
      await settle()
      typeIn(document.getElementById('s11-parts-8-quantity'), '1.5')
      typeIn(document.getElementById('s11-parts-1-quantity'), '0')
      click(buttonIn(partsCard(), '저장'))
      await settle()
      expect(puts()).toHaveLength(0)
      expect(document.getElementById('s11-parts-8-quantity-error').textContent).toContain('0 이상의 정수로 입력해 주세요.')
      expect(document.getElementById('s11-parts-1-quantity-error').textContent).toContain('0보다 큰 수량을 입력해 주세요.')
    })

    it('409 INSUFFICIENT_STOCK → 그 줄 「현재고 n보다 많습니다.」, 입력값 유지·자동 재전송 없음', async () => {
      routes[`PUT /api/vehicles/10/visits/${KEY}/parts`] = () =>
        jsonResponse(409, {
          success: false, data: null,
          error: { code: 'INSUFFICIENT_STOCK', message: '재고가 부족합니다. 현재고를 확인해 주세요.', fieldErrors: [], details: { partId: 1, available: 2.5 } },
        })
      renderPage()
      await settle()
      click(buttonIn(partsCard(), '사용 부품 고치기'))
      await settle()
      typeIn(document.getElementById('s11-parts-1-quantity'), '9')
      click(buttonIn(partsCard(), '저장'))
      await settle()
      expect(document.getElementById('s11-parts-1-quantity-error').textContent).toContain('현재고 2.5L보다 많습니다.')
      expect(document.getElementById('s11-parts-1-quantity').value).toBe('9')
      expect(puts()).toHaveLength(1)
    })

    it('400 parts[i].partId(사용 안 함 부품)는 보낸 순서의 그 줄에', async () => {
      routes[`PUT /api/vehicles/10/visits/${KEY}/parts`] = () =>
        jsonResponse(400, {
          success: false, data: null,
          error: { code: 'INVALID_INPUT', message: '입력값을 확인해 주세요.', fieldErrors: [{ field: 'parts[1].partId', reason: '사용 안 함 부품은 새로 쓸 수 없습니다.' }], details: null },
        })
      renderPage()
      await settle()
      click(buttonIn(partsCard(), '사용 부품 고치기'))
      await settle()
      click(buttonIn(partsCard(), '저장'))
      await settle()
      const rows = partsCard().querySelectorAll('.part-usage__row')
      expect(rows[1].textContent).toContain('사용 안 함 부품은 새로 쓸 수 없습니다.')
      expect(rows[0].textContent).not.toContain('사용 안 함')
    })

    it('403(기간 지남)은 카드 위 안내, 입력은 그대로 고치는 중', async () => {
      routes[`PUT /api/vehicles/10/visits/${KEY}/parts`] = fail(403, 'EDIT_PERIOD_EXPIRED', '수정할 수 있는 기간이 지났습니다.')
      renderPage()
      await settle()
      click(buttonIn(partsCard(), '사용 부품 고치기'))
      await settle()
      typeIn(document.getElementById('s11-parts-1-quantity'), '5')
      click(buttonIn(partsCard(), '저장'))
      await settle()
      expect(partsCard().textContent).toContain('사용 부품을 저장하지 못했습니다.')
      expect(document.getElementById('s11-parts-1-quantity').value).toBe('5')
    })

    it('409 INVALID_STATUS_TRANSITION(익명화 고객)은 카드 위 안내, 입력 유지·자동 재전송 없음', async () => {
      routes[`PUT /api/vehicles/10/visits/${KEY}/parts`] = fail(409, 'INVALID_STATUS_TRANSITION', '삭제된 고객의 기록은 고칠 수 없습니다.')
      renderPage()
      await settle()
      click(buttonIn(partsCard(), '사용 부품 고치기'))
      await settle()
      typeIn(document.getElementById('s11-parts-1-quantity'), '5')
      click(buttonIn(partsCard(), '저장'))
      await settle()
      expect(partsCard().textContent).toContain('사용 부품을 저장하지 못했습니다.')
      expect(document.getElementById('s11-parts-1-quantity').value).toBe('5')
      expect(puts()).toHaveLength(1)
    })

    it('줄 칸 이름에 부품 이름을 넣는다(화면 읽기로 줄 구분)', async () => {
      renderPage()
      await settle()
      click(buttonIn(partsCard(), '사용 부품 고치기'))
      await settle()
      expect(document.querySelector('label[for="s11-parts-1-quantity"]').textContent).toContain('엔진오일 5W-30 수량(L)')
      expect(document.querySelector('label[for="s11-parts-8-source"]').textContent).toContain('와이퍼 블레이드 600mm 출처')
      expect(document.getElementById('s11-parts-search').getAttribute('maxlength')).toBe('50')
    })
  })
})
