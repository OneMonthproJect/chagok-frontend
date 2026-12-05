// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import VehicleDetailPage from './VehicleDetailPage.jsx'

// S-07 차량 상세 (09 S-07·5장, 04 F-CUS-05, 08 09·10·11, #22 테스트):
// 차량·고객(전체 연락처, 고객명 → S-06), 점검 주기 표(상태 서버 값 그대로, "정상·불량" 표현 없음), 방문 이력(최신순·쪽 번호·"고객 진술"),
// 이력 없음 문구 + "방문 기록", 404(남의 차량 X2·X6) → 찾을 수 없음, 조회 실패 → 사람이 누르는 다시 불러오기,
// P0-나머지 #29: 점검 주기 표의 "지난 방문 거절"·"지난 점검 주의" 꼬리표(F-CYC-02), 이력의 출처(source)·점검 결과(F-MNT-03),
// [방문 기록] → S-08, [예약] → M-02(차량 채움), 연결 안 된 버튼(수정·비활성화) 없음

let fetchMock
let location
/** 경로 → 응답 (부를 때마다 새 Response) */
let routes

beforeEach(() => {
  routes = {}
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
const fail = (status, code, message) => () =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

/** 08 10 P0-나머지 꼬리표 — 기본은 없음 */
const NO_NOTE = { lastDecline: null, lastCaution: null }

const UNKNOWN = (itemId, code, name) => ({
  itemId, code, name, status: 'UNKNOWN', dueReason: null, baseRecord: null, nextDueDate: null, nextDueMileage: null, ...NO_NOTE,
})

/** 08 09 JSON 예시 */
const VEHICLE = {
  vehicleId: 4,
  plateNumber: '78라0004',
  model: 'K5',
  modelYear: 2020,
  latestMileage: 45000,
  customer: { customerId: 4, name: '최지은', phone: '010-0000-0004', consent: true },
}

/** 08 10 (주행거리 없이) — 상태 4가지가 모두 보이도록 */
const ITEM_STATUS = {
  vehicleId: 4,
  asOf: '2026-11-24',
  inputMileage: null,
  items: [
    {
      itemId: 1, code: 'ENGINE_OIL', name: '엔진오일', status: 'AHEAD', dueReason: null,
      baseRecord: { date: '2026-09-24', mileage: 45000, type: 'REPLACE' }, nextDueDate: '2027-03-24', nextDueMileage: 55000, ...NO_NOTE,
    },
    UNKNOWN(2, 'AIR_CLEANER', '에어클리너'),
    {
      itemId: 3, code: 'AC_FILTER', name: '에어컨필터', status: 'DUE', dueReason: 'DATE',
      baseRecord: { date: '2026-03-24', mileage: null, type: 'EXTERNAL' }, nextDueDate: '2026-09-24', nextDueMileage: null, ...NO_NOTE,
    },
    {
      itemId: 4, code: 'BRAKE_PAD', name: '브레이크패드', status: 'SOON', dueReason: null,
      baseRecord: { date: '2025-12-14', mileage: null, type: 'REPLACE' }, nextDueDate: '2026-12-14', nextDueMileage: null, ...NO_NOTE,
    },
    UNKNOWN(5, 'TIRE', '타이어 상태 점검'),
    UNKNOWN(6, 'BATTERY', '배터리'),
  ],
}

const visit = (n, visitDate, records, mileage = null) => ({
  visitKey: `5eed0000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  visitDate,
  mileage,
  staffName: '김정비',
  records,
})

// visitCount: 서버처럼 외부 기록만 있는 방문은 세지 않는다(08 11, POL-45, chagok-docs#317 ⑳)
const countVisits = (items) => items.filter((v) => v.records.some((r) => r.type !== 'EXTERNAL')).length
const VISITS_PAGE = (items, over = {}) => ({ items, page: 0, size: 20, totalElements: items.length, totalPages: items.length ? 1 : 0, visitCount: countVisits(items), ...over })

const HISTORY = [
  visit(9, '2026-10-24', [
    { recordId: 9, itemId: 3, itemName: '에어컨필터', type: 'EXTERNAL', date: '2026-10-01', memo: '다른 곳에서 교체했다고 함', source: 'CUSTOMER_STATEMENT', inspectResult: null, mileage: 41000 },
  ]),
  visit(5, '2026-09-24', [{ recordId: 5, itemId: 1, itemName: '엔진오일', type: 'REPLACE', date: '2026-09-24', memo: null, source: 'SHOP', inspectResult: null, mileage: 45000 }], 45000),
]

function serve({ vehicle = ok(VEHICLE), itemStatus = ok(ITEM_STATUS), visits = ok(VISITS_PAGE(HISTORY)), id = 4 } = {}) {
  routes[`/api/vehicles/${id}`] = vehicle
  routes[`/api/vehicles/${id}/item-status`] = itemStatus
  routes[`/api/vehicles/${id}/visits?page=0&size=10`] = visits
}

function LocationProbe() {
  location = useLocation()
  return null
}

function renderPage(entry = '/vehicles/4') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/vehicles/:vehicleId" element={<VehicleDetailPage />} />
        <Route path="/customers/:customerId" element={<p>S-06</p>} />
        <Route path="/customers" element={<p>S-05</p>} />
        <Route path="/" element={<p>S-02</p>} />
        <Route path="/visits/new" element={<p>S-08</p>} />
        <Route path="/vehicles/:vehicleId/visits/:visitKey" element={<p>S-11</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const tableRows = () => Array.from(document.querySelectorAll('.item-status-list__table tbody tr'))
const visitItems = () => Array.from(document.querySelectorAll('.visit-item'))
const calledPaths = () => fetchMock.mock.calls.map((call) => call[0])

describe('S-07 차량 상세', () => {
  it('09·10·11을 부르고 차량·고객(전체 연락처)을 보인다', async () => {
    serve()
    renderPage()
    expect(document.querySelector('[role="status"]')).not.toBeNull() // 불러오는 중
    await settle()

    // 03은 정비 이력 [수정] 활성 판단용(#34, 로그인 계정)
    expect(calledPaths().sort()).toEqual(['/api/me', '/api/vehicles/4', '/api/vehicles/4/item-status', '/api/vehicles/4/visits?page=0&size=10'])
    const header = document.querySelector('.vehicle-header')
    expect(header.querySelector('h2').textContent).toBe('78라0004')
    expect(header.textContent).toContain('K5 · 2020년식 · 최근 주행거리 45,000 km')
    expect(header.textContent).toContain('최지은 고객')
    expect(header.textContent).toContain('010-0000-0004')
  })

  it('연식·최근 주행거리가 비어 있으면 미입력 (08 09, 07 3.5)', async () => {
    serve({ vehicle: ok({ ...VEHICLE, modelYear: null, latestMileage: null }) })
    renderPage()
    await settle()
    expect(document.querySelector('.vehicle-header').textContent).toContain('K5 · 연식 미입력 · 최근 주행거리 미입력')
  })

  it('점검 주기 표: 6개 항목을 받은 순서대로, 상태는 서버 값 그대로 StatusBadge — 정상·불량 표현 없음', async () => {
    serve()
    renderPage()
    await settle()

    const headers = Array.from(document.querySelectorAll('.item-status-list__table thead th')).map((th) => th.textContent)
    expect(headers).toEqual(['항목', '상태', '기준 기록', '다음 정비일', '다음 정비 km'])
    const rows = tableRows()
    expect(rows.map((tr) => tr.querySelector('th').textContent)).toEqual([
      '엔진오일', '에어클리너', '에어컨필터', '브레이크패드', '타이어 상태 점검', '배터리',
    ])
    expect(rows.map((tr) => tr.querySelector('.status-badge').textContent)).toEqual(['여유', '미확인', '도래', '임박', '미확인', '미확인'])

    const cells = (tr) => Array.from(tr.querySelectorAll('td')).slice(1).map((td) => td.textContent)
    expect(cells(rows[0])).toEqual(['2026.09.24 · 45,000 km · 교체', '2027.03.24', '55,000 km'])
    expect(cells(rows[1])).toEqual(['—', '—', '—'])
    expect(cells(rows[2])).toEqual(['2026.03.24 · 외부(고객 진술)', '2026.09.24 (도래 근거)', '—'])

    const text = document.body.textContent
    expect(text).not.toMatch(/정상|불량/)
  })

  it('상태를 날짜로 다시 계산하지 않는다 — 다음 정비일이 지났어도 서버가 여유면 여유', async () => {
    const items = [{ ...ITEM_STATUS.items[0], nextDueDate: '2020-01-01' }, ...ITEM_STATUS.items.slice(1)]
    serve({ itemStatus: ok({ ...ITEM_STATUS, items }) })
    renderPage()
    await settle()
    expect(tableRows()[0].querySelector('.status-badge').textContent).toBe('여유')
  })

  it('방문 횟수는 서버 visitCount 그대로 — totalElements(묶음 수)로 세거나 화면에서 다시 세지 않는다 (chagok-docs#317 ⑳)', async () => {
    serve({ visits: ok(VISITS_PAGE([HISTORY[1]], { size: 1, totalElements: 3, totalPages: 3, visitCount: 2 })) })
    renderPage()
    await settle()

    expect(document.querySelector('.visit-history__meta').textContent).toBe('방문 단위 · 최신순 · 방문 2회')
  })

  it('정비 이력: 서버 순서(최신순) 그대로, 외부 기록은 "고객 진술"과 고객이 말한 날짜', async () => {
    serve()
    renderPage()
    await settle()

    // 목록은 묶음 2개(외부만 있는 방문 포함), 방문 횟수는 visitCount 1회(외부만 있는 방문 제외, chagok-docs#317 ⑳)
    expect(visitItems()).toHaveLength(2)
    expect(document.querySelector('.visit-history__meta').textContent).toBe('방문 단위 · 최신순 · 방문 1회')
    const [first, second] = visitItems()
    expect(first.querySelector('.visit-item__date').textContent).toBe('2026.10.24')
    expect(first.querySelector('.visit-item__meta').textContent).toBe('— · 김정비')
    expect(first.querySelector('.visit-record__type').textContent).toBe('외부')
    expect(first.querySelector('.visit-record__source').textContent).toBe('고객 진술')
    expect(first.querySelector('.visit-record__date').textContent).toBe('2026.10.01')
    expect(first.textContent).toContain('다른 곳에서 교체했다고 함')
    expect(first.querySelector('.visit-record__mileage').textContent).toBe('41,000 km') // 기록 주행거리(고객이 말한 값)가 있고 방문(—)과 다르면 기록 옆에 (chagok-docs#174)

    expect(second.querySelector('.visit-item__meta').textContent).toBe('45,000 km · 김정비')
    expect(second.querySelector('.visit-record__type').textContent).toBe('교체')
    expect(second.querySelector('.visit-record__source')).toBeNull() // 우리 정비소 기록은 고객 진술이 아님
    expect(second.querySelector('.visit-record__date')).toBeNull() // 방문일과 같으면 다시 쓰지 않음
    expect(second.querySelector('.visit-record__mileage')).toBeNull() // 방문 주행거리와 같으면 다시 쓰지 않음
  })

  it('정비 이력 타임라인(#110 19절): 맨 위 방문만 최신 점, 항목 이름 앞 아이콘(이름은 그대로)', async () => {
    serve()
    renderPage()
    await settle()
    expect(document.querySelector('.visit-history__list').classList.contains('visit-history__list--timeline')).toBe(true)
    const [first, second] = visitItems()
    expect(first.classList.contains('is-latest')).toBe(true)
    expect(second.classList.contains('is-latest')).toBe(false)
    const item = second.querySelector('.visit-record__item')
    expect(item.querySelector('svg.item-icon').getAttribute('aria-hidden')).toBe('true')
    expect(item.textContent).toBe('엔진오일')
  })

  it('방문 줄 머리 오른쪽 「상세보기 →」: 방문마다 S-11 주소 링크, 접근 이름에 방문일, 누르면 이동 (P1-보완 03-3, #314 ①)', async () => {
    serve()
    renderPage()
    await settle()
    const links = visitItems().map((v) => v.querySelector('.visit-item__head .visit-item__link'))
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/vehicles/4/visits/5eed0000-0000-4000-8000-000000000009',
      '/vehicles/4/visits/5eed0000-0000-4000-8000-000000000005',
    ])
    expect(links.map((a) => a.getAttribute('aria-label'))).toEqual(['2026.10.24 방문 상세보기', '2026.09.24 방문 상세보기'])
    expect(links[0].textContent).toBe('상세보기 →')
    // 줄 전체가 링크가 아니다 — 기록 줄은 링크 밖
    expect(visitItems()[0].querySelector('.visit-record').closest('a')).toBeNull()
    click(links[1])
    expect(location.pathname).toBe('/vehicles/4/visits/5eed0000-0000-4000-8000-000000000005')
  })

  it('S-08 저장 성공으로 왔을 때만 "정비 기록을 저장했습니다." (#110 21절), 화면 상태에서 표시를 지운다', async () => {
    serve()
    renderPage({ pathname: '/vehicles/4', state: { visitSaved: true } })
    await settle()
    const notice = document.querySelector('.error-notice--success')
    expect(notice.textContent).toContain('정비 기록을 저장했습니다.')
    expect(notice.getAttribute('role')).toBe('status')
    // 다른 작업(차량 수정)을 시작하면 앞 저장 안내는 닫힌다
    click(Array.from(document.querySelectorAll('.s07__actions button')).find((b) => b.textContent.trim() === '수정'))
    await settle()
    expect(document.querySelector('.error-notice--success')).toBeNull()
    cleanup()

    serve()
    renderPage('/vehicles/4')
    await settle()
    expect(document.querySelector('.error-notice--success')).toBeNull()
  })

  it('꼬리표: 지난 방문 거절(날짜)·지난 점검 주의(날짜, 메모)를 항목 이름 옆에 서버 값 그대로, 상태는 바꾸지 않는다 (F-CYC-02)', async () => {
    const items = ITEM_STATUS.items.map((i) =>
      i.itemId === 1
        ? { ...i, lastDecline: { date: '2026-10-24', memo: '다음에 하기로 함' } }
        : i.itemId === 5
          ? { ...i, lastCaution: { date: '2026-09-24', memo: '앞 타이어 마모' } }
          : i,
    )
    serve({ itemStatus: ok({ ...ITEM_STATUS, items }) })
    renderPage()
    await settle()

    const rows = tableRows()
    const tag = (tr) => tr.querySelector('.item-status-list__tag')?.textContent ?? null
    expect(tag(rows[0])).toBe('지난 방문 거절(2026.10.24)')
    expect(tag(rows[4])).toBe('지난 점검 주의(2026.09.24, 앞 타이어 마모)')
    expect(rows.filter((tr) => tag(tr) !== null)).toHaveLength(2)
    expect(rows[0].querySelector('.status-badge').textContent).toBe('여유')
    expect(rows[4].querySelector('.status-badge').textContent).toBe('미확인')
  })

  it('정비 이력: 출처는 서버 source 그대로(고객 진술만 표시), 점검 결과는 값이 있을 때만 (F-MNT-03)', async () => {
    const history = [
      visit(11, '2026-09-24', [
        { recordId: 11, itemId: 5, itemName: '타이어 상태 점검', type: 'INSPECT', date: '2026-09-24', memo: '앞 타이어 마모', source: 'SHOP', inspectResult: 'CAUTION' },
        { recordId: 12, itemId: 4, itemName: '브레이크패드', type: 'INSPECT', date: '2026-09-24', memo: null, source: 'SHOP', inspectResult: null },
        { recordId: 13, itemId: 1, itemName: '엔진오일', type: 'DECLINE', date: '2026-09-24', memo: null, source: 'SHOP', inspectResult: null },
      ]),
    ]
    serve({ visits: ok(VISITS_PAGE(history)) })
    renderPage()
    await settle()

    const lines = Array.from(visitItems()[0].querySelectorAll('.visit-record'))
    const result = (li) => li.querySelector('.visit-record__result')?.textContent ?? null
    expect(lines.map((li) => li.querySelector('.visit-record__type').textContent)).toEqual(['점검', '점검', '거절'])
    expect(lines.map(result)).toEqual(['주의', null, null])
    expect(visitItems()[0].querySelector('.visit-record__source')).toBeNull()
    expect(lines[0].textContent).toContain('앞 타이어 마모')
  })

  it('[전체 이력 상세보기] → 공통 정비 이력 대화상자(읽기 전용), 닫으면 버튼으로 초점이 돌아오고 화면 상태는 그대로 (P1-보완 03)', async () => {
    serve()
    renderPage()
    await settle()
    const open = button('전체 이력 상세보기')
    expect(open.closest('.visit-history__header')).not.toBeNull()
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    open.focus()
    click(open)
    await settle()
    await settle()
    // 대화상자가 도면 영역(key=vehicleId)과 같은 부모에 그려져도 key가 겹치지 않는다
    expect(consoleError.mock.calls.flat().join(' ')).not.toContain('same key')
    consoleError.mockRestore()

    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog.querySelector('h2').textContent).toBe('정비·점검 이력')
    expect(Array.from(dialog.querySelectorAll('.history-dialog__facts dd')).map((dd) => dd.textContent)).toEqual(['K5 · 2020년식', '45,000 km', '1회'])
    expect(dialog.querySelectorAll('.visit-item')).toHaveLength(2)
    expect(dialog.querySelector('.visit-record__edit')).toBeNull() // 읽기 전용
    // 화면과 대화상자에 정비 이력이 두 번 그려져도 제목 id가 겹치지 않는다
    const labelled = Array.from(document.querySelectorAll('.visit-history')).map((s) => s.getAttribute('aria-labelledby'))
    expect(labelled).toHaveLength(2)
    expect(new Set(labelled).size).toBe(2)
    labelled.forEach((id) => expect(document.getElementById(id).textContent).toBe('정비 이력'))

    click(dialog.querySelector('.modal__close'))
    await settle()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(open)
    expect(location.pathname).toBe('/vehicles/4')
    expect(visitItems()).toHaveLength(2)
  })

  it('이력이 없으면 [전체 이력 상세보기]를 보이지 않는다(빈 내용을 여는 버튼 없음)', async () => {
    serve({ visits: ok(VISITS_PAGE([])) })
    renderPage()
    await settle()
    expect(button('전체 이력 상세보기')).toBeUndefined()
  })

  it('이력이 없으면 "정비 이력이 없습니다." + "방문 기록" → S-08 (09 5장)', async () => {
    serve({ visits: ok(VISITS_PAGE([])) })
    renderPage()
    await settle()
    const historyBox = document.querySelector('.visit-history')
    expect(historyBox.textContent).toContain('정비 이력이 없습니다.')
    expect(visitItems()).toHaveLength(0)
    click(historyBox.querySelector('button'))
    expect(location.pathname).toBe('/visits/new')
    expect(location.search).toBe('?vehicleId=4')
  })

  it('머리 버튼은 [수정](#32)·[예약]·[방문 기록]만 — 비활성화(P1)는 없다 (09 S-07·0장)', async () => {
    serve()
    renderPage()
    await settle()
    const labels = Array.from(document.querySelectorAll('.s07__actions button')).map((b) => b.textContent.trim())
    expect(labels).toEqual(['수정', '예약', '방문 기록'])
    expect(button('비활성화')).toBeUndefined()
  })

  it('[방문 기록] → S-08 `/visits/new?vehicleId=4` (09 S-07 → S-08)', async () => {
    serve()
    renderPage()
    await settle()
    click(button('방문 기록'))
    await settle() // 공용 Button은 누른 뒤 한 번 비동기로 처리한다
    expect(location.pathname).toBe('/visits/new')
    expect(location.search).toBe('?vehicleId=4')
  })

  it('[예약] → M-02가 이 차량을 채워 열리고, 항목(08 13)은 열 때만 부른다. 닫으면 S-07 그대로', async () => {
    serve()
    routes['/api/items'] = ok([
      { itemId: 1, code: 'ENGINE_OIL', name: '엔진오일', cycleMonths: 6, cycleKm: 10000, active: true, sortOrder: 1 },
    ])
    renderPage()
    await settle()
    expect(calledPaths()).not.toContain('/api/items')

    click(button('예약'))
    await settle()
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog.textContent).toContain('예약 등록')
    expect(dialog.textContent).toContain('78라0004')
    expect(dialog.textContent).toContain('최지은')
    expect(calledPaths()).toContain('/api/items')
    expect(dialog.textContent).toContain('엔진오일')

    click(button('취소'))
    await settle()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(location.pathname).toBe('/vehicles/4')
  })

  it('쪽 번호(P1-보완 chagok-docs#317): 한 쪽 10개, 누를 때만 그 쪽을 받아 바꿔 보이고 범위 글은 「이력 n건 중 a–b」', async () => {
    serve({ visits: ok(VISITS_PAGE([HISTORY[0]], { size: 10, totalElements: 11, totalPages: 2 })) })
    routes['/api/vehicles/4/visits?page=1&size=10'] = ok(VISITS_PAGE([HISTORY[1]], { page: 1, size: 10, totalElements: 11, totalPages: 2 }))
    renderPage()
    await settle()
    expect(visitItems()).toHaveLength(1)
    expect(document.querySelector('.visit-history .pager__range').textContent).toBe('이력 11건 중 1–1')
    expect(button('이전 쪽').getAttribute('aria-disabled')).toBe('true')

    click(button('2'))
    await settle()
    expect(calledPaths()).toContain('/api/vehicles/4/visits?page=1&size=10')
    // 뒤에 붙이지 않고 그 쪽으로 바꾼다
    expect(visitItems().map((li) => li.querySelector('.visit-item__date').textContent)).toEqual(['2026.09.24'])
    expect(document.querySelector('.visit-history .pager__range').textContent).toBe('이력 11건 중 11–11')
    expect(button('2').getAttribute('aria-current')).toBe('page')
    expect(button('다음 쪽').getAttribute('aria-disabled')).toBe('true')
  })

  it('쪽 이동 실패: 보이던 쪽은 그대로, 다시 누를 때만 다시 부른다', async () => {
    serve({ visits: ok(VISITS_PAGE([HISTORY[0]], { size: 10, totalElements: 11, totalPages: 2 })) })
    routes['/api/vehicles/4/visits?page=1&size=10'] = fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    renderPage()
    await settle()
    click(button('다음 쪽'))
    await settle()
    expect(document.body.textContent).toContain('이력의 다른 쪽을 불러오지 못했습니다.')
    expect(visitItems().map((li) => li.querySelector('.visit-item__date').textContent)).toEqual(['2026.10.24'])
    expect(button('1').getAttribute('aria-current')).toBe('page')
    const before = fetchMock.mock.calls.length
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(fetchMock.mock.calls.length).toBe(before) // 자동 재시도 없음 (POL-125)

    routes['/api/vehicles/4/visits?page=1&size=10'] = ok(VISITS_PAGE([HISTORY[1]], { page: 1, size: 10, totalElements: 11, totalPages: 2 }))
    click(button('2'))
    await settle()
    expect(visitItems().map((li) => li.querySelector('.visit-item__date').textContent)).toEqual(['2026.09.24'])
    expect(document.body.textContent).not.toContain('이력의 다른 쪽을 불러오지 못했습니다.')
  })

  it('404(다른 정비소 차량·없는 차량, X2·X6): "찾을 수 없습니다." + 홈으로 — 차량 정보를 보이지 않는다', async () => {
    const notFound = fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
    serve({ id: 12, vehicle: notFound, itemStatus: notFound, visits: notFound })
    renderPage('/vehicles/12')
    await settle()
    expect(document.body.textContent).toContain('찾을 수 없습니다.')
    expect(document.querySelector('.vehicle-header')).toBeNull()
    expect(document.querySelector('.item-status-list')).toBeNull()
    expect(button('다시 불러오기')).toBeUndefined()
    expect(button('예약')).toBeUndefined() // 남의 차량에는 예약·방문 기록을 열지 않는다
    expect(button('방문 기록')).toBeUndefined()

    click(button('홈으로'))
    expect(location.pathname).toBe('/')
  })

  it('주소의 id가 양의 정수가 아니면 부르지 않고 찾을 수 없음', async () => {
    renderPage('/vehicles/abc')
    await settle()
    expect(fetchMock.mock.calls.map(([url]) => url).filter((url) => url !== '/api/me')).toEqual([]) // 03(로그인 계정, #34)만
    expect(document.body.textContent).toContain('찾을 수 없습니다.')
  })

  it('차량 조회 실패: 자동으로 다시 부르지 않고 사람이 누를 때만', async () => {
    let vehicleCalls = 0
    serve({
      vehicle: () => {
        vehicleCalls += 1
        return vehicleCalls === 1 ? Promise.reject(new TypeError('Failed to fetch')) : ok(VEHICLE)()
      },
    })
    renderPage()
    await settle()
    expect(document.body.textContent).toContain('불러오지 못했습니다.')
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(vehicleCalls).toBe(1)

    click(button('다시 불러오기'))
    await settle()
    expect(vehicleCalls).toBe(2)
    expect(document.querySelector('.vehicle-header h2').textContent).toBe('78라0004')
  })

  it('점검 주기·이력 조회 실패는 그 영역만 "불러오지 못했습니다." + 다시 불러오기', async () => {
    serve({ itemStatus: fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.') })
    renderPage()
    await settle()
    expect(document.querySelector('.vehicle-header')).not.toBeNull()
    expect(document.querySelector('.item-status-list')).toBeNull()
    expect(visitItems()).toHaveLength(2)

    serve()
    click(button('다시 불러오기'))
    await settle()
    expect(tableRows()).toHaveLength(6)
  })

  it('약식 도면(P1 #113, F-CUS-08): 점검 주기 표와 같은 10 응답 — 항목·상태가 표와 같고 10은 한 번만 부른다', async () => {
    serve()
    renderPage()
    await settle()

    const section = document.querySelector('section[aria-labelledby="s07-diagram-title"]')
    expect(section.querySelector('h2').textContent).toBe('약식 도면')
    const diagram = Array.from(section.querySelectorAll('.vd__callout')).map((li) => [
      li.querySelector('.vd__name').textContent,
      li.querySelector('.status-badge').textContent,
    ])
    const table = tableRows().map((tr) => [tr.querySelector('th').textContent, tr.querySelector('.status-badge').textContent])
    expect(diagram).toEqual(table)
    expect(calledPaths().filter((p) => p.startsWith('/api/vehicles/4/item-status'))).toHaveLength(1)
    expect(calledPaths()).not.toContain('/api/items') // 13을 따로 부르지 않는다
    // 읽기 전용: 누를 수 있는 것은 보기 전환 버튼 3개뿐, 도면 안에는 없다
    expect(Array.from(section.querySelectorAll('button')).map((b) => b.textContent)).toEqual(['기본점검', '상세도면', '함께 보기'])
    expect(section.querySelectorAll('.vd a, .vd input, .vd button, .vd [tabindex]')).toHaveLength(0)
  })

  it('약식 도면 보기 전환(chagok-docs#306): 처음은 기본점검, 상세도면·함께 보기로 바꿔도 요청이 늘지 않는다', async () => {
    serve()
    renderPage()
    await settle()
    const section = document.querySelector('section[aria-labelledby="s07-diagram-title"]')
    const viewButton = (label) => Array.from(section.querySelectorAll('.vd-views button')).find((b) => b.textContent === label)
    expect(viewButton('기본점검').getAttribute('aria-pressed')).toBe('true')
    expect(section.querySelector('.vd')).not.toBeNull()
    expect(section.querySelector('.vds')).toBeNull()
    const before = fetchMock.mock.calls.length

    click(viewButton('상세도면'))
    await settle()
    expect(viewButton('상세도면').getAttribute('aria-pressed')).toBe('true')
    expect(section.querySelector('.vd')).toBeNull()
    expect(section.querySelectorAll('.vds-panel')).toHaveLength(5)

    click(viewButton('함께 보기'))
    await settle()
    expect(section.querySelectorAll('.vd__callout .status-badge')).toHaveLength(6)
    expect(section.querySelectorAll('.vds-panel')).toHaveLength(5)
    expect(fetchMock.mock.calls.length).toBe(before) // 보기 전환은 요청을 만들지 않는다
    // 점검 주기 표는 그대로
    expect(tableRows()).toHaveLength(6)
  })

  it('약식 도면: 10 조회 실패여도 상세도면(정적 그림)은 보이고, 기본점검 자리에는 다시 불러오기', async () => {
    serve({ itemStatus: fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.') })
    renderPage()
    await settle()
    const section = document.querySelector('section[aria-labelledby="s07-diagram-title"]')
    click(Array.from(section.querySelectorAll('.vd-views button')).find((b) => b.textContent === '함께 보기'))
    await settle()
    expect(section.querySelectorAll('.vds-panel')).toHaveLength(5)
    expect(section.querySelector('.vd-both__part--basic').textContent).toContain('불러오지 못했습니다.')
  })

  it('약식 도면: 10 조회 실패면 도면 영역도 "불러오지 못했습니다." + 다시 불러오기(자동 재시도 없음), 누르면 표와 함께 돌아온다', async () => {
    let calls = 0
    serve({
      itemStatus: () => {
        calls += 1
        return calls === 1 ? fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')() : ok(ITEM_STATUS)()
      },
    })
    renderPage()
    await settle()
    const section = document.querySelector('section[aria-labelledby="s07-diagram-title"]')
    expect(section.textContent).toContain('불러오지 못했습니다.')
    expect(section.querySelector('.vd')).toBeNull()
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(calls).toBe(1)

    click(Array.from(section.querySelectorAll('button')).find((b) => b.textContent.trim() === '다시 불러오기'))
    await settle()
    expect(calls).toBe(2)
    expect(section.querySelectorAll('.vd__callout')).toHaveLength(6)
    expect(tableRows()).toHaveLength(6)
  })

  it('약식 도면: 다른 차량으로 바뀌면 이전 차량의 상태를 남기지 않는다(새 응답 전에는 불러오는 중)', async () => {
    let goTo
    function Nav() {
      goTo = useNavigate()
      return null
    }
    serve()
    routes['/api/vehicles/5'] = ok({ ...VEHICLE, vehicleId: 5, plateNumber: '99하0005' })
    routes['/api/vehicles/5/item-status'] = () => new Promise(() => {}) // 응답이 오지 않음
    routes['/api/vehicles/5/visits?page=0&size=10'] = ok(VISITS_PAGE([]))
    render(
      <MemoryRouter initialEntries={['/vehicles/4']}>
        <Routes>
          <Route path="/vehicles/:vehicleId" element={<VehicleDetailPage />} />
        </Routes>
        <Nav />
      </MemoryRouter>,
    )
    await settle()
    expect(document.querySelectorAll('.vd__callout')).toHaveLength(6)
    // 상세도면으로 바꿔 둔 뒤 다른 차량으로 가면 기본점검으로 돌아간다(보기는 저장하지 않음)
    click(Array.from(document.querySelectorAll('.vd-views button')).find((b) => b.textContent === '상세도면'))
    await settle()
    expect(document.querySelector('.vds')).not.toBeNull()

    act(() => goTo('/vehicles/5'))
    await settle()
    expect(document.querySelector('.vehicle-header h2').textContent).toBe('99하0005')
    expect(document.querySelector('.vd-views button[aria-pressed="true"]').textContent).toBe('기본점검')
    expect(document.querySelector('.vds')).toBeNull()
    expect(document.querySelectorAll('.vd__callout, .vd__marker')).toHaveLength(0)
    expect(document.querySelector('section[aria-labelledby="s07-diagram-title"] [role="status"]')).not.toBeNull()
  })

  it('고객명은 S-06으로, "고객·차량"은 S-05로 — 목록에서 왔으면 그때의 검색어·쪽을 넘긴다', async () => {
    serve()
    renderPage({ pathname: '/vehicles/4', state: { listSearch: '?q=%EC%B5%9C' } })
    await settle()

    const customerLink = document.querySelector('.vehicle-header__customer-link')
    expect(customerLink.getAttribute('href')).toBe('/customers/4')
    expect(document.querySelector('.s07__back').getAttribute('href')).toBe('/customers?q=%EC%B5%9C')

    click(customerLink)
    expect(location.pathname).toBe('/customers/4')
    expect(location.state).toEqual({ listSearch: '?q=%EC%B5%9C' })
  })
})
