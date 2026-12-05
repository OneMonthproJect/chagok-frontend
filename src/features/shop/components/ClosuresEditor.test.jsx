// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import ClosuresEditor from './ClosuresEditor.jsx'

// 임시 휴무 (P2-E1 71·72, 계약 chagok-docs#335 issuecomment-7382745373): 지난 날짜는 보내지 않음, 추가 뒤 그날 예약은 안내만(자동 취소 없음),
// 같은 날짜 409는 서버 문구 그대로 + 입력 유지, 삭제는 확인 대화상자를 거쳐 72.

let fetchMock
let routes
const jsonResponse = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) => jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })
const settle = async () => { for (let i = 0; i < 4; i += 1) await act(() => new Promise((r) => setTimeout(r, 0))) }
const byText = (sel, text) => Array.from(document.querySelectorAll(sel)).find((el) => el.textContent.includes(text))
const calls = (method, path) => fetchMock.mock.calls.filter(([p, init]) => p === path && (init?.method ?? 'GET') === method)
const dateInput = () => document.querySelector('input[type="date"]')
function type(el, value) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

beforeEach(() => {
  routes = {}
  fetchMock = vi.fn((path, init) => {
    const handler = routes[`${init?.method ?? 'GET'} ${path}`]
    return handler ? handler(path, init) : fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('임시 휴무 편집 (P2-E1 71·72)', () => {
  it('지난 날짜는 보내지 않고 칸 오류 / 추가하면 그날 예약을 안내만(건수는 서버 conflictCount, 담당 null은 「담당 없음」)', async () => {
    const onChanged = vi.fn()
    routes['POST /api/shop/closures'] = (_, init) => ok({ ...JSON.parse(init.body), reason: null,
      conflicts: [{ reservationId: 101, reservedAt: '2026-12-10T10:00:00', vehicleId: 1, plateNumber: '12가0001', customerName: '김민수', assigneeName: null, reason: 'CLOSURE' }],
      conflictCount: 1 })
    render(<ClosuresEditor closures={[]} today="2026-12-04" onChanged={onChanged} />)
    type(dateInput(), '2026-12-03')
    click(byText('button[type="submit"]', '임시 휴무 추가'))
    await settle()
    expect(calls('POST', '/api/shop/closures')).toHaveLength(0)
    expect(document.body.textContent).toContain('오늘 이후 날짜를 골라 주세요.')
    type(dateInput(), '2026-12-10')
    click(byText('button[type="submit"]', '임시 휴무 추가'))
    await settle()
    expect(JSON.parse(calls('POST', '/api/shop/closures')[0][1].body)).toEqual({ date: '2026-12-10' })
    expect(onChanged).toHaveBeenCalledTimes(1)
    const conflicts = document.querySelector('.shop-conflicts')
    expect(conflicts.textContent).toContain('1건')
    expect(conflicts.textContent).toContain('예약은 자동으로 취소·변경되지 않습니다')
    expect(conflicts.textContent).toContain('임시 휴무 · 담당 없음')
    expect(conflicts.textContent).not.toContain('null')
  })

  it('같은 날짜 409 CONFLICT: 서버 문구 그대로, 입력 유지, 자동 재전송 없음', async () => {
    routes['POST /api/shop/closures'] = () => fail(409, 'CONFLICT', '이미 사용 중인 값입니다.')
    render(<ClosuresEditor closures={[{ date: '2026-12-10', reason: null }]} today="2026-12-04" onChanged={vi.fn()} />)
    type(dateInput(), '2026-12-10')
    click(byText('button[type="submit"]', '임시 휴무 추가'))
    await settle()
    expect(calls('POST', '/api/shop/closures')).toHaveLength(1)
    expect(document.body.textContent).toContain('이미 사용 중인 값입니다.')
    expect(dateInput().value).toBe('2026-12-10')
  })

  it('삭제는 확인 대화상자를 거쳐 72 — 취소하면 보내지 않는다', async () => {
    const onChanged = vi.fn()
    routes['DELETE /api/shop/closures/2026-12-10'] = () => ok({ date: '2026-12-10' })
    render(<ClosuresEditor closures={[{ date: '2026-12-10', reason: '설비 점검' }]} today="2026-12-04" onChanged={onChanged} />)
    const remove = document.querySelector('button[aria-label$="임시 휴무 삭제"]')
    const dialogButton = (text) => Array.from(document.querySelectorAll('[role="dialog"] button')).find((x) => x.textContent.trim() === text)
    click(remove)
    await settle()
    expect(byText('h2', '임시 휴무를 삭제할까요?')).toBeTruthy()
    click(dialogButton('돌아가기'))
    await settle()
    expect(fetchMock).not.toHaveBeenCalled()
    click(remove)
    await settle()
    click(dialogButton('삭제'))
    await settle()
    expect(calls('DELETE', '/api/shop/closures/2026-12-10')).toHaveLength(1)
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('추가 409 뒤 다른 날짜 삭제가 성공하면 앞의 오류 문구를 지운다', async () => {
    routes['POST /api/shop/closures'] = () => fail(409, 'CONFLICT', '이미 사용 중인 값입니다.')
    routes['DELETE /api/shop/closures/2026-12-11'] = () => ok({ date: '2026-12-11' })
    render(<ClosuresEditor closures={[{ date: '2026-12-10', reason: null }, { date: '2026-12-11', reason: null }]} today="2026-12-04" onChanged={vi.fn()} />)
    type(dateInput(), '2026-12-10')
    click(byText('button[type="submit"]', '임시 휴무 추가'))
    await settle()
    expect(document.body.textContent).toContain('이미 사용 중인 값입니다.')
    click(document.querySelectorAll('button[aria-label$="임시 휴무 삭제"]')[1])
    await settle()
    click(Array.from(document.querySelectorAll('[role="dialog"] button')).find((x) => x.textContent.trim() === '삭제'))
    await settle()
    expect(calls('DELETE', '/api/shop/closures/2026-12-11')).toHaveLength(1)
    expect(document.body.textContent).not.toContain('이미 사용 중인 값입니다.')
  })
})
