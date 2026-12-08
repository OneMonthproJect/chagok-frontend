// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, keyDown, render } from '@/shared/lib/domTest'
import TargetsPage from './TargetsPage.jsx'

// S-04 P1 문자 초안·연락 결과 기록 (09 S-04, 04 F-CON-01·02, 08 28·29·07·22, chagok-frontend#114).
// fetch만 대역으로 바꾸고 client.ts의 실제 해석을 거친다.

let fetchMock
let location
let handlers

const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })

const TARGETS = {
  asOf: '2026-11-24',
  items: [
    {
      customerId: 1, customerName: '김민수', phone: '010-****-0001', vehicleId: 1, plateNumber: '12가0001',
      targetItems: [{ itemId: 1, name: '엔진오일', status: 'DUE', nextDueDate: '2026-11-17', baseDate: '2026-05-17', lastDecline: null, lastCaution: null }],
      activeReservation: null, contactedAt: null,
    },
  ],
}
const DRAFT = { customerId: 1, phone: '010-0000-0001', text: '[차곡카센터] 김민수 고객님 안내\n수신을 원하지 않으시면 02-0000-0001로 알려 주세요' }

beforeEach(() => {
  handlers = {
    targets: () => ok(TARGETS),
    draft: () => ok(DRAFT),
    contact: () => ok({ contactId: 7 }),
    customer: () => ok({ customerId: 1, name: '김민수', phone: '010-0000-0001', consent: true, version: 3, vehicles: [] }),
    patchCustomer: () => ok({ customerId: 1, name: '김민수', phone: '010-0000-0001', consent: false, version: 4 }),
  }
  fetchMock = vi.fn((url, init = {}) => {
    const method = init.method ?? 'GET'
    if (url === '/api/targets') return Promise.resolve(handlers.targets())
    if (url === '/api/targets/1/message-draft') return Promise.resolve(handlers.draft())
    if (url === '/api/contacts' && method === 'POST') return Promise.resolve(handlers.contact())
    if (url === '/api/customers/1' && method === 'GET') return Promise.resolve(handlers.customer())
    if (url === '/api/customers/1' && method === 'PATCH') return Promise.resolve(handlers.patchCustomer())
    if (url === '/api/items') return Promise.resolve(ok([]))
    if (url === '/api/me') return Promise.resolve(ok({ staffId: 2, name: '김정비', role: 'MECHANIC', shopId: 1, shopName: '차곡카센터' }))
    if (url === '/api/staff/assignees') return Promise.resolve(ok({ items: [{ staffId: 2, name: '김정비', role: 'MECHANIC', colorIndex: 1 }] }))
    return Promise.resolve(fail(404, 'NOT_FOUND', '찾을 수 없습니다.'))
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete navigator.clipboard
})

function LocationProbe() {
  location = useLocation()
  return null
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/targets']}>
      <Routes>
        <Route path="/targets" element={<TargetsPage />} />
        <Route path="/visits/new" element={<p>S-08</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const button = (text, root = document) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const row = () => document.querySelector('.target-row')
const dialog = () => document.querySelector('[role="dialog"]')
const calls = (url, method = 'GET') => fetchMock.mock.calls.filter(([u, init = {}]) => u === url && (init.method ?? 'GET') === method)

function setClipboard(writeText) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
}

async function recordResult(label) {
  click(button('결과 기록', row()))
  await settle()
  const option = Array.from(dialog().querySelectorAll('label')).find((l) => l.textContent.trim() === label)
  click(option.querySelector('input'))
  click(button('저장', dialog()))
  await settle()
}

describe('S-04 문자 초안 (F-CON-01, 08 28)', () => {
  it('PC: 전체 번호·서버 문장·보내는 시간 안내를 보이고 [복사]는 서버 text를 그대로 복사한다', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    setClipboard(writeText)
    renderPage()
    await settle()
    click(button('문자 초안', row()))
    await settle()
    expect(calls('/api/targets/1/message-draft')).toHaveLength(1)
    expect(dialog().textContent).toContain('010-0000-0001')
    expect(dialog().querySelector('textarea').value).toBe(DRAFT.text)
    expect(dialog().textContent).toContain('오후 9시~오전 8시에는 보내지 마세요')
    expect(dialog().querySelector('a[href^="sms:"]')).toBeNull()
    click(button('복사', dialog()))
    await settle()
    expect(writeText).toHaveBeenCalledWith(DRAFT.text)
    expect(dialog().textContent).toContain('복사했습니다.')
  })

  it('복사가 안 되면(권한·비보안 연결) 직접 복사 안내', async () => {
    setClipboard(vi.fn(() => Promise.reject(new Error('denied'))))
    renderPage()
    await settle()
    click(button('문자 초안', row()))
    await settle()
    click(button('복사', dialog()))
    await settle()
    expect(dialog().textContent).toContain('복사하지 못했습니다. 글을 직접 선택해 복사해 주세요.')
  })

  it('폰(Android): [복사] 대신 [문자 앱 열기] 링크(sms:번호?body=)', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14) Mobile')
    renderPage()
    await settle()
    click(button('문자 초안', row()))
    await settle()
    const link = dialog().querySelector('a[href^="sms:"]')
    expect(link.textContent).toBe('문자 앱 열기')
    expect(link.getAttribute('href')).toBe(`sms:01000000001?body=${encodeURIComponent(DRAFT.text)}`)
    expect(button('복사', dialog())).toBeUndefined()
  })

  it('404(동의 해제·대상 아님)면 안내하고, 닫으면 목록을 다시 불러온다', async () => {
    handlers.draft = () => fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
    renderPage()
    await settle()
    click(button('문자 초안', row()))
    await settle()
    expect(dialog().textContent).toContain('문자 초안을 만들 수 없는 고객입니다.')
    expect(calls('/api/targets')).toHaveLength(1)
    click(button('닫기', dialog()))
    await settle()
    expect(calls('/api/targets')).toHaveLength(2)
  })

  it('그 밖의 실패는 안내 + 사람이 누르는 다시 시도만', async () => {
    handlers.draft = () => fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    renderPage()
    await settle()
    click(button('문자 초안', row()))
    await settle()
    expect(dialog().textContent).toContain('문자 초안을 불러오지 못했습니다.')
    expect(calls('/api/targets/1/message-draft')).toHaveLength(1)
    handlers.draft = () => ok(DRAFT)
    click(button('다시 시도', dialog()))
    await settle()
    expect(dialog().querySelector('textarea').value).toBe(DRAFT.text)
  })
})

describe('S-04 연락 결과 기록 (F-CON-02, 08 29)', () => {
  it('6개 값을 보이고, 고르기 전에는 [저장]이 잠겨 있다', async () => {
    renderPage()
    await settle()
    click(button('결과 기록', row()))
    await settle()
    expect(Array.from(dialog().querySelectorAll('label')).map((l) => l.textContent.trim())).toEqual([
      '예약함', '부재', '이미 정비함', '연락함', '번호 오류', '연락 거부',
    ])
    expect(button('저장', dialog()).disabled).toBe(true)
  })

  it('부재: 29에 { customerId, result }를 보내고 위에 완료 안내, 목록을 다시 불러 꼬리표를 서버 값으로, 이동 없음', async () => {
    renderPage()
    await settle()
    await recordResult('부재')
    const posts = calls('/api/contacts', 'POST')
    expect(posts).toHaveLength(1)
    expect(JSON.parse(posts[0][1].body)).toEqual({ customerId: 1, result: 'ABSENT' })
    expect(dialog()).toBeNull()
    expect(document.body.textContent).toContain('김민수 고객의 연락 결과를 기록했습니다(부재).')
    expect(calls('/api/targets')).toHaveLength(2)
    expect(location.pathname).toBe('/targets')
  })

  it('저장 실패면 대화상자와 고른 값을 그대로 두고 안내, 자동 재전송 없음', async () => {
    handlers.contact = () => fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    renderPage()
    await settle()
    await recordResult('연락함')
    expect(dialog().textContent).toContain('연락 결과를 저장하지 못했습니다.')
    const picked = Array.from(dialog().querySelectorAll('input')).find((i) => i.checked)
    expect(picked.value).toBe('CONTACTED')
    expect(calls('/api/contacts', 'POST')).toHaveLength(1)
  })

  it('저장 중에는 [취소]가 잠기고 Esc로도 닫히지 않는다(닫은 뒤 다음 일이 이어지지 않게)', async () => {
    let finish
    handlers.contact = () => new Promise((resolve) => { finish = () => resolve(ok({ contactId: 7 })) })
    renderPage()
    await settle()
    click(button('결과 기록', row()))
    await settle()
    const option = Array.from(dialog().querySelectorAll('label')).find((l) => l.textContent.trim() === '이미 정비함')
    click(option.querySelector('input'))
    click(button('저장', dialog()))
    await settle()
    expect(button('취소', dialog()).disabled).toBe(true)
    keyDown('Escape')
    await settle()
    expect(dialog()).not.toBeNull()
    finish()
    await settle()
    await settle()
    expect(location.pathname).toBe('/visits/new')
  })

  it('예약함 → 저장 뒤 M-02(차량 채움)', async () => {
    renderPage()
    await settle()
    await recordResult('예약함')
    await settle()
    expect(dialog().textContent).toContain('예약 등록')
    expect(dialog().querySelector('.rsv-form__vehicle').textContent).toContain('12가0001')
  })

  it('예약함 → M-02 등록 요청(16)에 저장한 연락 id를 contactLogId로 싣는다 (P2-E2 3단계, 연결 지표의 근거)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T00:10:00Z')) // 서울 09:10 — 오늘 10:00 칸을 고를 수 있다
    try {
      const base = fetchMock.getMockImplementation()
      fetchMock.mockImplementation((url, init = {}) => (url === '/api/reservations' && init.method === 'POST'
        ? Promise.resolve(ok({ reservationId: 9, status: 'RESERVED', reservedAt: '2026-12-03T10:00:00', vehicleId: 1, version: 0 }))
        : base(url, init)))
      renderPage()
      await settle()
      await recordResult('예약함')
      await settle()
      click(button('10:00', dialog()))
      click(button('등록', dialog()))
      await settle()
      await settle()
      const posts = calls('/api/reservations', 'POST')
      expect(posts).toHaveLength(1)
      expect(JSON.parse(posts[0][1].body).contactLogId).toBe(7)
    } finally {
      vi.useRealTimers()
    }
  })

  it('이미 정비함 → 저장 뒤 S-08(/visits/new?vehicleId=)', async () => {
    renderPage()
    await settle()
    await recordResult('이미 정비함')
    expect(location.pathname).toBe('/visits/new')
    expect(location.search).toBe('?vehicleId=1')
  })
})

describe('S-04 「연락함(날짜)」 꼬리표 (04 F-CON-02, 08 14 contactedAt)', () => {
  it('contactedAt이 있으면 고객명 아래 「연락함(11/21)」, null이면 없음 — 30일 판정은 서버 값 그대로', async () => {
    const two = structuredClone(TARGETS)
    two.items.push({ ...structuredClone(TARGETS.items[0]), vehicleId: 9, plateNumber: '99가0009', contactedAt: '2026-11-21' })
    handlers.targets = () => ok(two)
    renderPage()
    await settle()
    const tags = Array.from(document.querySelectorAll('.target-row')).map((r) => r.querySelector('.target-row__contacted')?.textContent ?? null)
    expect(tags).toEqual([null, '연락함(11/21)'])
  })
})

describe('S-04 연락 거부 → 동의 해제 확인 (04 F-CON-02, POL-112·35)', () => {
  it('확인 대화상자가 뜨고 [해제 안 함]이면 고객을 바꾸지 않는다(자동 해제 아님)', async () => {
    renderPage()
    await settle()
    await recordResult('연락 거부')
    expect(dialog().textContent).toContain('안내 수신 동의를 해제할까요?')
    expect(calls('/api/customers/1', 'PATCH')).toHaveLength(0)
    click(button('해제 안 함', dialog()))
    await settle()
    expect(dialog()).toBeNull()
    expect(calls('/api/customers/1', 'PATCH')).toHaveLength(0)
  })

  it('[동의 해제]: 07에서 읽은 version으로 22에 consent false만 보내고, 목록을 다시 불러온다', async () => {
    renderPage()
    await settle()
    await recordResult('연락 거부')
    click(button('동의 해제', dialog()))
    await settle()
    await settle()
    const patches = calls('/api/customers/1', 'PATCH')
    expect(patches).toHaveLength(1)
    expect(JSON.parse(patches[0][1].body)).toEqual({ version: 3, consent: false })
    expect(dialog()).toBeNull()
    expect(calls('/api/targets')).toHaveLength(3) // 처음 + 기록 뒤 + 해제 뒤
  })

  it('409 동시 수정이면 대화상자에 안내하고 그대로 둔다(자동 재전송 없음)', async () => {
    handlers.patchCustomer = () => fail(409, 'CONCURRENT_MODIFICATION', '다른 사람이 먼저 수정했습니다.')
    renderPage()
    await settle()
    await recordResult('연락 거부')
    click(button('동의 해제', dialog()))
    await settle()
    await settle()
    expect(dialog().textContent).toContain('동의를 해제하지 못했습니다.')
    expect(dialog().textContent).toContain('다른 사람이 먼저 수정했습니다.')
    expect(calls('/api/customers/1', 'PATCH')).toHaveLength(1)
    expect(calls('/api/targets')).toHaveLength(2) // 처음 + 기록 뒤(해제 실패로는 다시 부르지 않음)
  })
})
