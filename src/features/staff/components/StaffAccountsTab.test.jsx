// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import StaffAccountsTab from './StaffAccountsTab.jsx'
import { LOGIN_ID_ERROR, LOGIN_ID_TAKEN } from '../staffForm'

// S-09 정비사 계정 탭 (09 S-09, 08 25·26·51, chagok-frontend#115). 실제 client.request를 가짜 fetch로 부른다.
// 시험 값은 08 8.1 26 예시·07 7.1 시드를 따른 가상 값이다(임시 비밀번호는 규칙에 맞는 시험용 문자열).
const TEMP = 'Temp#2026a'
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => json(200, { success: true, data, error: null })
const fail = (status, code, message, fieldErrors = []) => json(status, { success: false, data: null, error: { code, message, fieldErrors, details: null } })
const LIST = [
  { staffId: 1, loginId: 'owner_a', name: '박사장', role: 'OWNER' },
  { staffId: 2, loginId: 'mech_a', name: '김정비', role: 'MECHANIC' },
]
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
const describedText = (el) => (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => byId(id)?.textContent ?? '').join(' ')
const buttonByText = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim().startsWith(text))
const calls = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`)
const bodyOf = (n) => JSON.parse(fetchMock.mock.calls[n][1].body)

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
  queue.push(...responses)
  render(<StaffAccountsTab />)
  await settle()
}

function fillCreate({ loginId = 'mech_kim01', name = '이정비', temporaryPassword = TEMP } = {}) {
  type(byId('staff-loginId'), loginId)
  type(byId('staff-name'), name)
  type(byId('staff-temporaryPassword'), temporaryPassword)
}

describe('StaffAccountsTab — 목록 (25)', () => {
  it('활성 계정을 역할과 함께 보이고, 재발급 버튼은 정비사 줄에만', async () => {
    await renderTab(ok(LIST))
    const rows = Array.from(document.querySelectorAll('tbody tr')).map((tr) => tr.textContent)
    expect(rows[0]).toContain('박사장')
    expect(rows[0]).toContain('사장')
    expect(rows[0]).not.toContain('재발급')
    expect(rows[1]).toContain('김정비')
    expect(rows[1]).toContain('임시 비밀번호 재발급')
    expect(calls()).toEqual(['GET /api/staff'])
  })

  it('조회 실패면 안내와 [다시 불러오기], 자동으로 다시 부르지 않는다 (POL-125)', async () => {
    await renderTab(fail(500, 'INTERNAL_ERROR', '일시적인 오류'))
    expect(document.body.textContent).toContain('계정 목록을 불러오지 못했습니다.')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    click(buttonByText('다시 불러오기'))
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(document.querySelectorAll('tbody tr')).toHaveLength(2)
  })

  it('정비사 토큰의 403 FORBIDDEN은 안내만 (막는 것은 서버)', async () => {
    await renderTab(fail(403, 'FORBIDDEN', '권한이 없습니다.'))
    expect(document.body.textContent).toContain('권한이 없습니다.')
    expect(document.querySelector('tbody')).toBeNull()
  })

  it('11명 이상이면 한 쪽 10명 + 쪽 번호(25는 전부 주므로 화면에서 나눔, P1-보완), 요청은 한 번', async () => {
    const many = [LIST[0], ...Array.from({ length: 10 }, (_, i) => ({ staffId: 10 + i, loginId: `mech_${i}`, name: `정비${i}`, role: 'MECHANIC' }))]
    await renderTab(ok(many))
    expect(document.querySelectorAll('.staff-table tbody tr')).toHaveLength(10)
    expect(document.querySelector('.pager__range').textContent).toBe('11명 중 1–10')
    click(Array.from(document.querySelectorAll('.pagination button')).find((b) => b.textContent === '2'))
    await settle()
    expect(Array.from(document.querySelectorAll('.staff-table tbody td:first-child')).map((td) => td.textContent)).toEqual(['정비9'])
    expect(calls()).toEqual(['GET /api/staff'])
  })

  it('마지막 쪽의 마지막 계정을 비활성화해 25를 다시 읽으면 앞 쪽을 보인다', async () => {
    const many = [LIST[0], ...Array.from({ length: 10 }, (_, i) => ({ staffId: 10 + i, loginId: `mech_${i}`, name: `정비${i}`, role: 'MECHANIC' }))]
    await renderTab(ok(many), ok({ staffId: 19, active: false }), ok(many.slice(0, 10)))
    click(Array.from(document.querySelectorAll('.pagination button')).find((b) => b.textContent === '2'))
    await settle()
    click(buttonByText('비활성화'))
    await settle()
    click(Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.textContent.trim() === '비활성화'))
    await settle()
    expect(calls()).toEqual(['GET /api/staff', 'POST /api/staff/19/deactivate', 'GET /api/staff'])
    expect(document.querySelectorAll('.staff-table tbody tr')).toHaveLength(10)
    expect(document.querySelector('.pagination')).toBeNull()
    expect(document.querySelector('.pager__range').textContent).toBe('10명 중 1–10')
  })

  it('2쪽에서 목록이 한 쪽으로 줄어 1쪽을 보인 뒤 다시 늘어도 1쪽에 머문다(옛 쪽으로 튀지 않음)', async () => {
    const many = [LIST[0], ...Array.from({ length: 10 }, (_, i) => ({ staffId: 10 + i, loginId: `mech_${i}`, name: `정비${i}`, role: 'MECHANIC' }))]
    await renderTab(ok(many), ok({ staffId: 19, active: false }), ok(many.slice(0, 10)))
    click(Array.from(document.querySelectorAll('.pagination button')).find((b) => b.textContent === '2'))
    await settle()
    click(buttonByText('비활성화'))
    await settle()
    click(Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.textContent.trim() === '비활성화'))
    await settle()
    expect(document.querySelector('.pager__range').textContent).toBe('10명 중 1–10')

    // 정비사를 추가해 다시 11명 → 보던 1쪽 그대로
    fillCreate()
    queue.push(ok({ staffId: 30 }), ok([...many.slice(0, 10), { staffId: 30, loginId: 'mech_kim01', name: '이정비', role: 'MECHANIC' }]))
    act(() => { buttonByText('정비사 추가').closest('form').requestSubmit() })
    await settle()
    await settle()
    expect(calls().slice(-2)).toEqual(['POST /api/staff', 'GET /api/staff'])
    expect(document.querySelector('.pager__range').textContent).toBe('11명 중 1–10')
    expect(document.querySelector('.pagination [aria-current="page"]').textContent).toBe('1')
  })
})

describe('StaffAccountsTab — 추가 (26)', () => {
  it('처음엔 [정비사 추가] 비활성, 세 칸이 맞으면 켜진다. 전달 안내가 보인다', async () => {
    await renderTab(ok(LIST))
    expect(buttonByText('정비사 추가').disabled).toBe(true)
    expect(document.body.textContent).toContain('정비사에게 별도 채널로 직접 전달해 주세요.')
    fillCreate()
    expect(buttonByText('정비사 추가').disabled).toBe(false)
  })

  it('아이디 형식 오류는 blur 때 보이고, 고치면 입력하는 순간 사라진다 (S-01과 같은 blur 검사)', async () => {
    await renderTab(ok(LIST))
    const id = byId('staff-loginId')
    type(id, 'Mech')
    expect(id.getAttribute('aria-invalid')).toBeNull()
    blur(id)
    expect(id.getAttribute('aria-invalid')).toBe('true')
    expect(describedText(id)).toContain(LOGIN_ID_ERROR)
    type(id, 'mech_kim01')
    expect(id.getAttribute('aria-invalid')).toBeNull()
  })

  it('성공: 아이디·이름은 앞뒤 공백을 잘라 보내고, 칸을 모두 비우고(임시 비밀번호 재표시 없음) 목록을 다시 읽는다', async () => {
    await renderTab(ok(LIST))
    fillCreate({ loginId: ' mech_kim01 ', name: ' 이정비 ' })
    queue.push(ok({ staffId: 4 }), ok([...LIST, { staffId: 4, loginId: 'mech_kim01', name: '이정비', role: 'MECHANIC' }]))
    act(() => { buttonByText('정비사 추가').closest('form').requestSubmit() })
    await settle()
    await settle()

    expect(calls()).toEqual(['GET /api/staff', 'POST /api/staff', 'GET /api/staff'])
    expect(bodyOf(1)).toEqual({ loginId: 'mech_kim01', name: '이정비', temporaryPassword: TEMP })
    expect(byId('staff-loginId').value).toBe('')
    expect(byId('staff-name').value).toBe('')
    expect(byId('staff-temporaryPassword').value).toBe('')
    expect(document.body.textContent).toContain('이정비 정비사 계정을 추가했습니다.')
    expect(document.body.textContent).not.toContain(TEMP)
    expect(JSON.stringify({ ...localStorage })).not.toContain(TEMP)
    expect(document.querySelectorAll('tbody tr')).toHaveLength(3)
  })

  it('409 CONFLICT는 아이디 칸 오류, 입력값은 그대로 (POL-121)', async () => {
    await renderTab(ok(LIST))
    fillCreate({ loginId: 'mech_a' })
    queue.push(fail(409, 'CONFLICT', '이미 사용 중인 아이디입니다.'))
    act(() => { buttonByText('정비사 추가').closest('form').requestSubmit() })
    await settle()

    const id = byId('staff-loginId')
    expect(id.getAttribute('aria-invalid')).toBe('true')
    expect(describedText(id)).toContain(LOGIN_ID_TAKEN)
    expect(id.value).toBe('mech_a')
    expect(byId('staff-name').value).toBe('이정비')
    expect(calls()).toEqual(['GET /api/staff', 'POST /api/staff'])
  })

  it('추가 중에는 세 칸이 잠겨 보낸 값과 화면 값이 같다 — 409 뒤 풀리고 오류는 보낸 아이디에 붙는다 (#313)', async () => {
    await renderTab(ok(LIST))
    fillCreate({ loginId: 'mech_a' })
    let answer
    queue.push(new Promise((resolve) => { answer = resolve }))
    act(() => { buttonByText('정비사 추가').closest('form').requestSubmit() })
    await settle()
    expect(calls()).toEqual(['GET /api/staff', 'POST /api/staff'])
    const fields = ['staff-loginId', 'staff-name', 'staff-temporaryPassword'].map(byId)
    expect(fields.every((f) => f.disabled)).toBe(true)

    answer(fail(409, 'CONFLICT', '이미 사용 중인 아이디입니다.'))
    await settle()
    await settle()
    expect(fields.every((f) => !f.disabled)).toBe(true)
    const id = byId('staff-loginId')
    expect(id.value).toBe('mech_a') // 보낸 값 그대로라 오류가 그 값에 붙는다
    expect(id.getAttribute('aria-invalid')).toBe('true')
  })

  it('두 번 눌러도 요청은 한 번 (POL-120)', async () => {
    await renderTab(ok(LIST))
    fillCreate()
    let resolve
    queue.push(new Promise((r) => { resolve = r }))
    fetchMock.mockImplementationOnce(() => queue.shift())
    const form = buttonByText('정비사 추가').closest('form')
    act(() => { form.requestSubmit() })
    act(() => { form.requestSubmit() })
    expect(calls().filter((c) => c === 'POST /api/staff')).toHaveLength(1)
    resolve(ok({ staffId: 4 }))
    await settle()
  })
})

describe('StaffAccountsTab — 재발급 (51)', () => {
  it('확인 대화상자: 취소하면 요청이 없다', async () => {
    await renderTab(ok(LIST))
    click(buttonByText('임시 비밀번호 재발급'))
    expect(document.querySelector('[role="dialog"]').textContent).toContain('김정비 (mech_a)')
    click(buttonByText('취소'))
    await settle() // Button은 onClick을 잠금(submitGuard) 뒤 다음 차례에 부른다
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(calls()).toEqual(['GET /api/staff'])
  })

  it('규칙에 맞는 새 임시 비밀번호로 재발급하면 51을 부르고, 대화상자를 닫고 완료 안내', async () => {
    await renderTab(ok(LIST))
    click(buttonByText('임시 비밀번호 재발급'))
    const input = byId('staff-reset-password')
    type(input, 'short')
    expect(buttonByText('재발급').disabled).toBe(true)
    type(input, TEMP)
    queue.push(ok(null))
    click(buttonByText('재발급'))
    await settle()

    expect(calls()).toEqual(['GET /api/staff', 'POST /api/staff/2/password-reset'])
    expect(bodyOf(1)).toEqual({ temporaryPassword: TEMP })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.body.textContent).toContain('김정비 정비사의 임시 비밀번호를 재발급했습니다.')
    expect(document.body.textContent).not.toContain(TEMP)
    expect(JSON.stringify({ ...localStorage })).not.toContain(TEMP) // 브라우저 저장소에도 남지 않는다 (D-60 A03)
  })

  it('재발급 중에는 비밀번호 칸이 잠겨 보낸 값과 화면 값이 같다 — 실패하면 다시 풀린다 (CodeRabbit FE#163)', async () => {
    await renderTab(ok(LIST))
    click(buttonByText('임시 비밀번호 재발급'))
    const input = byId('staff-reset-password')
    type(input, TEMP)
    let answer
    queue.push(new Promise((resolve) => { answer = resolve }))
    click(buttonByText('재발급'))
    await settle()
    expect(calls()).toEqual(['GET /api/staff', 'POST /api/staff/2/password-reset'])
    expect(input.disabled).toBe(true)

    answer(fail(500, 'INTERNAL_ERROR', '잠시 후 다시 시도해 주세요.'))
    await settle()
    await settle()
    expect(input.disabled).toBe(false)
    expect(input.value).toBe(TEMP) // 실패해도 입력값은 그대로 (POL-121)
  })

  it('비활성 정비사(400 staffId)는 대화상자 안에 그 이유를 보이고, 대화상자는 열린 채 (08 8.1 51)', async () => {
    await renderTab(ok(LIST))
    click(buttonByText('임시 비밀번호 재발급'))
    type(byId('staff-reset-password'), TEMP)
    queue.push(fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'staffId', reason: '비활성화된 계정입니다.' }]))
    click(buttonByText('재발급'))
    await settle()
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog.querySelector('[role="alert"]').textContent).toContain('비활성화된 계정입니다.')
  })
})
