// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import CustomerDetailPage from './CustomerDetailPage.jsx'

// (P2-B5, chagok-frontend#200) S-06 「동의 이력」: API 66을 열 때만 부르고(열 때마다 새로), 최신순·동의/철회·시각·직원·경로를 서버 값 그대로 보인다.
// 이력 0건·조회 실패(사람이 누르는 다시 불러오기)·404(남의 고객)·닫았다 다시 열면 갱신. 로그인 계정은 정비사(사장 전용 버튼 없음) — 정비사도 본다.

let fetchMock

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', (url, init) =>
    url === '/api/me'
      ? Promise.resolve(new Response(JSON.stringify({ success: true, data: { staffId: 2, name: '김정비', role: 'MECHANIC', shopId: 1, shopName: '차곡카센터' }, error: null }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      : fetchMock(url, init),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

const OH = { customerId: 10, name: '오세훈', phone: '010-0000-0010', consent: true, vehicles: [] }
const HISTORY_URL = '/api/customers/10/consent-history'

// 서버가 최신순으로 준다 — 화면은 다시 정렬하지 않는다
const ENTRIES = [
  { consent: true, changedAt: '2026-11-20T15:20:00', source: 'UPDATE', changedByStaffId: 2, changedByName: '김정비' },
  { consent: false, changedAt: '2026-11-12T09:05:00', source: 'UPDATE', changedByStaffId: 1, changedByName: '박사장' },
  { consent: true, changedAt: '2026-11-01T10:00:00', source: 'REGISTER', changedByStaffId: 1, changedByName: '박사장' },
]

function route(historyResponses) {
  const queue = [...historyResponses]
  fetchMock.mockImplementation((url) => {
    if (url === '/api/customers/10') return Promise.resolve(ok(OH))
    if (url === HISTORY_URL) return Promise.resolve(queue.length > 1 ? queue.shift() : queue[0])
    return Promise.reject(new Error(`unexpected ${url}`))
  })
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/customers/10']}>
      <Routes>
        <Route path="/customers/:customerId" element={<CustomerDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const historyCalls = () => fetchMock.mock.calls.filter(([url]) => url === HISTORY_URL)
const dialog = () => document.querySelector('[role="dialog"]')
const openDialog = async () => {
  click(button('동의 이력'))
  await settle()
}

describe('S-06 동의 이력 (API 66)', () => {
  it('버튼을 누르기 전에는 66을 부르지 않는다 — 누르면 GET으로 부른다', async () => {
    route([ok(ENTRIES)])
    renderPage()
    await settle()
    expect(historyCalls()).toHaveLength(0)
    expect(dialog()).toBeNull()

    await openDialog()
    expect(historyCalls()).toHaveLength(1)
    expect(historyCalls()[0][1].method).toBe('GET')
    expect(dialog()).not.toBeNull()
  })

  it('이력 여러 건: 서버 순서(최신순) 그대로, 동의/철회·시각·직원 이름·경로를 글자로 보이고 「기록 시작 전」 안내가 있다', async () => {
    route([ok(ENTRIES)])
    renderPage()
    await settle()
    await openDialog()

    const rows = Array.from(dialog().querySelectorAll('.consent-history__row'))
    expect(rows).toHaveLength(3)
    expect(rows[0].textContent).toContain('동의')
    expect(rows[0].textContent).toContain('2026.11.20 15:20')
    expect(rows[0].textContent).toContain('김정비')
    expect(rows[0].textContent).toContain('정보 수정')
    expect(rows[1].textContent).toContain('철회')
    expect(rows[1].textContent).toContain('박사장')
    expect(rows[2].textContent).toContain('고객 등록')
    expect(dialog().textContent).toContain('기록 시작 전의 변경은 알 수 없습니다.')
  })

  it('이력 0건: 「기록된 동의 변경이 없습니다.」와 「기록 시작 전」 안내', async () => {
    route([ok([])])
    renderPage()
    await settle()
    await openDialog()

    expect(dialog().querySelector('.consent-history__row')).toBeNull()
    expect(dialog().textContent).toContain('기록된 동의 변경이 없습니다.')
    expect(dialog().textContent).toContain('기록 시작 전의 변경은 알 수 없습니다.')
  })

  it('조회 실패: 오류 안내 + 사람이 누르는 [다시 불러오기] — 자동으로 다시 부르지 않고, 누르면 다시 불러 목록을 보인다', async () => {
    route([fail(500, 'INTERNAL_ERROR', '서버 오류'), ok(ENTRIES)])
    renderPage()
    await settle()
    await openDialog()

    expect(dialog().textContent).toContain('불러오지 못했습니다.')
    expect(dialog().querySelector('.consent-history__row')).toBeNull()
    expect(historyCalls()).toHaveLength(1)

    click(Array.from(dialog().querySelectorAll('button')).find((b) => b.textContent.trim() === '다시 불러오기'))
    await settle()
    expect(historyCalls()).toHaveLength(2)
    expect(dialog().querySelectorAll('.consent-history__row')).toHaveLength(3)
  })

  it('404(남의 고객·없는 고객, X1 계열): 「찾을 수 없습니다.」, 이력은 보이지 않는다', async () => {
    route([fail(404, 'NOT_FOUND', '찾을 수 없습니다.')])
    renderPage()
    await settle()
    await openDialog()

    expect(dialog().textContent).toContain('찾을 수 없습니다.')
    expect(dialog().querySelector('.consent-history__row')).toBeNull()
  })

  it('닫았다 다시 열면 새로 불러온다 — 동의를 바꾼 직후에도 최신 이력이 보인다', async () => {
    route([ok([ENTRIES[1], ENTRIES[2]]), ok(ENTRIES)])
    renderPage()
    await settle()
    await openDialog()
    expect(dialog().querySelectorAll('.consent-history__row')).toHaveLength(2)

    click(dialog().querySelector('button[aria-label="닫기"]') ?? dialog().querySelector('button'))
    await settle()
    expect(dialog()).toBeNull()

    await openDialog()
    expect(historyCalls()).toHaveLength(2)
    expect(dialog().querySelectorAll('.consent-history__row')).toHaveLength(3)
  })

  it('익명화 고객도 「동의 이력」을 본다 — 이력은 보존되고 ANONYMIZE 경로는 「익명화」로 보인다(수정·차량 추가 버튼은 없음)', async () => {
    const anonymizedEntry = { consent: false, changedAt: '2026-11-25T09:00:00', source: 'ANONYMIZE', changedByStaffId: 1, changedByName: '박사장' }
    fetchMock.mockImplementation((url) => {
      if (url === '/api/customers/10') return Promise.resolve(ok({ ...OH, status: 'ANONYMIZED' }))
      if (url === HISTORY_URL) return Promise.resolve(ok([anonymizedEntry, ENTRIES[2]]))
      return Promise.reject(new Error(`unexpected ${url}`))
    })
    renderPage()
    await settle()
    expect(button('수정')).toBeUndefined()
    await openDialog()

    const rows = Array.from(dialog().querySelectorAll('.consent-history__row'))
    expect(rows).toHaveLength(2)
    expect(rows[0].textContent).toContain('철회')
    expect(rows[0].textContent).toContain('익명화')
  })
})
