// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import StaffAccountsTab from './StaffAccountsTab.jsx'
import { DEACTIVATE_ALREADY_MESSAGE, DEACTIVATE_HAS_RESERVATION_MESSAGE } from '../deactivateFlow'

// S-09 정비사 계정 탭의 비활성화 (09 S-09, 08 8.1 50, chagok-frontend#134 34-5-c). 실제 client.request를 가짜 fetch로 부른다.
// 시험 값은 07 7.1 시드를 따른 가상 값이다. 목록·추가·재발급은 StaffAccountsTab.test.jsx(#115)가 본다.
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => json(200, { success: true, data, error: null })
const fail = (status, code, message, details = null, fieldErrors = []) =>
  json(status, { success: false, data: null, error: { code, message, fieldErrors, details } })
const OWNER = { staffId: 1, loginId: 'owner_a', name: '박사장', role: 'OWNER' }
const MECH = { staffId: 2, loginId: 'mech_a', name: '김정비', role: 'MECHANIC' }
const LIST = [OWNER, MECH]

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const $ = (selector) => document.querySelector(selector)
const buttons = (text) => Array.from(document.querySelectorAll('button')).filter((b) => b.textContent.trim().startsWith(text))
const rowButton = (text) => buttons(text).find((b) => b.closest('table'))
const dialogButton = (text) => buttons(text).find((b) => b.closest('[role="dialog"]'))
const calls = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`)

let fetchMock
let queue

beforeEach(() => {
  queue = []
  fetchMock = vi.fn(() => Promise.resolve(queue.shift() ?? ok(LIST)))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function renderTab(...responses) {
  queue.push(ok(LIST), ...responses)
  render(
    <MemoryRouter>
      <StaffAccountsTab reservationHref={(id) => `/?reservation=${id}`} />
    </MemoryRouter>,
  )
  await settle()
}

describe('StaffAccountsTab — 비활성화 (50)', () => {
  it('[비활성화]는 정비사 줄에만 있고, 누르면 확인 대화상자(초점 [돌아가기]) — 아직 요청 없음', async () => {
    await renderTab()
    const rows = Array.from(document.querySelectorAll('tbody tr'))
    expect(rows[0].textContent).not.toContain('비활성화')
    expect(rows[1].textContent).toContain('비활성화')

    click(rowButton('비활성화'))
    await settle()
    expect($('[role="dialog"]').textContent).toContain('다시 활성화하는 기능은 없습니다')
    expect(document.activeElement?.textContent).toBe('돌아가기')
    expect(calls()).toEqual(['GET /api/staff'])
  })

  it('[돌아가기]면 아무 요청 없이 닫힌다', async () => {
    await renderTab()
    click(rowButton('비활성화'))
    await settle()
    click(dialogButton('돌아가기'))
    await settle()
    expect($('[role="dialog"]')).toBeNull()
    expect(calls()).toEqual(['GET /api/staff'])
  })

  it('확인하면 50(본문 없음) → 성공 안내 + 25 다시 읽기, 그 줄이 사라진다', async () => {
    await renderTab(ok({ staffId: 2, active: false }), ok([OWNER]))
    click(rowButton('비활성화'))
    await settle()
    click(dialogButton('비활성화'))
    await settle()
    await settle()

    expect(calls()).toEqual(['GET /api/staff', 'POST /api/staff/2/deactivate', 'GET /api/staff'])
    expect(fetchMock.mock.calls[1][1].body).toBeUndefined()
    expect($('[role="dialog"]')).toBeNull()
    expect(document.body.textContent).toContain('김정비 정비사를 비활성화했습니다.')
    expect(document.querySelectorAll('tbody tr')).toHaveLength(1)
  })

  it('409 HAS_ACTIVE_RESERVATION: 대화상자 안에 안내 + 그 예약(details.reservationId)을 S-02에서 여는 링크, 목록은 그대로', async () => {
    await renderTab(fail(409, 'HAS_ACTIVE_RESERVATION', '유효한 예약이 있어 처리할 수 없습니다.', { reservationId: 5 }))
    click(rowButton('비활성화'))
    await settle()
    click(dialogButton('비활성화'))
    await settle()

    const dialog = $('[role="dialog"]')
    expect(dialog.textContent).toContain(DEACTIVATE_HAS_RESERVATION_MESSAGE)
    expect(dialog.querySelector('a').getAttribute('href')).toBe('/?reservation=5')
    // 설명 → 안내 → 링크 순서 (#165 리뷰)
    const text = dialog.textContent
    expect(text.indexOf('다시 활성화하는 기능은 없습니다')).toBeLessThan(text.indexOf(DEACTIVATE_HAS_RESERVATION_MESSAGE))
    expect(text.indexOf(DEACTIVATE_HAS_RESERVATION_MESSAGE)).toBeLessThan(text.indexOf('담당 예약 열기'))
    expect(dialogButton('비활성화').disabled).toBe(true) // 같은 요청은 다시 성공할 수 없다
    expect(calls()).toEqual(['GET /api/staff', 'POST /api/staff/2/deactivate']) // 자동으로 다시 보내거나 다시 읽지 않음
  })

  it('409 INVALID_STATUS_TRANSITION(이미 비활성): 안내 + 25 다시 읽기 (08 8.1 50)', async () => {
    await renderTab(fail(409, 'INVALID_STATUS_TRANSITION', '지금 상태에서는 할 수 없는 변경입니다.'), ok([OWNER]))
    click(rowButton('비활성화'))
    await settle()
    click(dialogButton('비활성화'))
    await settle()
    await settle()

    expect($('[role="dialog"]').textContent).toContain(DEACTIVATE_ALREADY_MESSAGE)
    expect(calls()).toEqual(['GET /api/staff', 'POST /api/staff/2/deactivate', 'GET /api/staff'])
    expect(dialogButton('비활성화').disabled).toBe(true)
  })

  it('404(없는 계정)도 안내 + 25 다시 읽기 + [비활성화] 잠금', async () => {
    await renderTab(fail(404, 'NOT_FOUND', '찾을 수 없습니다.'), ok([OWNER]))
    click(rowButton('비활성화'))
    await settle()
    click(dialogButton('비활성화'))
    await settle()
    await settle()
    expect(calls()).toEqual(['GET /api/staff', 'POST /api/staff/2/deactivate', 'GET /api/staff'])
    expect(dialogButton('비활성화').disabled).toBe(true)
  })

  it('[비활성화]를 두 번 눌러도 요청은 한 번 (POL-120)', async () => {
    let resolve
    await renderTab()
    queue.length = 0
    fetchMock.mockImplementationOnce(() => new Promise((r) => { resolve = r }))
    click(rowButton('비활성화'))
    await settle()
    const button = dialogButton('비활성화')
    click(button)
    click(button)
    await settle()
    expect(calls().filter((c) => c.startsWith('POST'))).toHaveLength(1)
    resolve(ok({ staffId: 2, active: false }))
    await settle()
  })

  it('응답 없음은 공통 연결 문구, 다시 보내지 않고 [비활성화]를 다시 누를 수 있다 (POL-125)', async () => {
    await renderTab()
    queue.length = 0
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')))
    click(rowButton('비활성화'))
    await settle()
    click(dialogButton('비활성화'))
    await settle()

    expect($('[role="dialog"] .error-notice')).not.toBeNull()
    expect(dialogButton('비활성화').disabled).toBe(false)
    expect(calls()).toEqual(['GET /api/staff', 'POST /api/staff/2/deactivate'])
  })
})
