// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import ShopAdminPage from './ShopAdminPage.jsx'

// S-10 정비소 관리 (09 S-10, 04 F-ADM-01·02, 08 31~35, #128 31-b): 목록 네 칸(연락처·사업자등록번호·주소 없음), 개설(blur 검사·409 아이디 칸·
// 성공 뒤 목록 다시), 정지·재개·재발급 확인 대화상자(요청 한 번, 409 뒤 목록 다시, 응답 없음은 다시 부르지 않음), 재발급 400은 대화상자 유지

let fetchMock
let routes

beforeEach(() => {
  routes = {}
  fetchMock = vi.fn((path, init) => {
    const handler = routes[`${init?.method ?? 'GET'} ${path}`]
    if (!handler) return Promise.reject(new Error(`unexpected ${init?.method} ${path}`))
    return handler(init)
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
const fail = (status, code, message, fieldErrors = []) => () =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors, details: null } })

/** 08 31 예시 (chagok-docs#288) */
const SHOPS = [
  { shopId: 1, name: '차곡카센터', status: 'ACTIVE', createdAt: '2026-11-01T09:00:00' },
  { shopId: 3, name: '새길카센터', status: 'SUSPENDED', createdAt: '2026-11-24T10:00:00' },
]

function renderPage() {
  render(
    <MemoryRouter>
      <ShopAdminPage />
    </MemoryRouter>,
  )
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const rowButton = (shopName, label) => document.querySelector(`button[aria-label="${shopName} ${label}"]`)
const dialog = () => document.querySelector('[role="dialog"]')
const dialogButton = (text) => Array.from(dialog().querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const calls = (method, path) => fetchMock.mock.calls.filter(([p, init]) => p === path && (init?.method ?? 'GET') === method)
const input = (id) => document.getElementById(id)

function type(element, value) {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
function blur(element) {
  act(() => {
    element.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  })
}

const FORM = {
  'shop-name': '새길카센터',
  'shop-phone': '02-0000-0003',
  'shop-brn': '123-45-67890',
  'shop-shopAddress': '서울시 새길구 새길로 1',
  'shop-owner.loginId': 'owner_new01',
  'shop-owner.name': '정사장',
  'shop-owner.temporaryPassword': 'Temp1234!',
}

describe('S-10 정비소 관리', () => {
  it('31 목록: 정비소 · 상태(글자) · 생성일, 상태로 정한 [정지]/[재개] + [사장 비밀번호 재발급]', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    renderPage()
    await settle()
    const rows = Array.from(document.querySelectorAll('tbody tr')).map((tr) => Array.from(tr.children).slice(0, 3).map((c) => c.textContent))
    expect(rows).toEqual([
      ['차곡카센터', '이용 중', '2026.11.01'],
      ['새길카센터', '정지', '2026.11.24'],
    ])
    expect(rowButton('차곡카센터', '정지')).not.toBeNull()
    expect(rowButton('새길카센터', '재개')).not.toBeNull()
    expect(rowButton('새길카센터', '사장 비밀번호 재발급')).not.toBeNull()
  })

  it('31 실패: 자동으로 다시 부르지 않고 [다시 불러오기]를 누를 때만', async () => {
    routes['GET /api/admin/shops'] = fail(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')
    renderPage()
    await settle()
    expect(document.body.textContent).toContain('불러오지 못했습니다.')
    expect(calls('GET', '/api/admin/shops')).toHaveLength(1)
    routes['GET /api/admin/shops'] = ok(SHOPS)
    click(button('다시 불러오기'))
    await settle()
    expect(calls('GET', '/api/admin/shops')).toHaveLength(2)
    expect(document.querySelectorAll('tbody tr')).toHaveLength(2)
  })

  it('개설: blur 오류(사업자등록번호 08 문구) → 빈 칸이면 보내지 않음 → 409 CONFLICT는 아이디 칸, 값 유지 → 성공하면 안내·목록 다시·폼 닫힘', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    renderPage()
    await settle()
    click(button('+ 정비소 개설'))
    await settle()

    type(input('shop-brn'), '123')
    blur(input('shop-brn'))
    expect(input('shop-brn').getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(input('shop-brn').getAttribute('aria-describedby').split(' ').at(-1)).textContent).toContain(
      '사업자등록번호는 숫자 10자리로 입력해 주세요.',
    )
    click(button('개설'))
    await settle()
    expect(calls('POST', '/api/admin/shops')).toHaveLength(0)

    for (const [id, value] of Object.entries(FORM)) type(input(id), value)
    routes['POST /api/admin/shops'] = fail(409, 'CONFLICT', '이미 사용 중인 값입니다.')
    click(button('개설'))
    await settle()
    expect(calls('POST', '/api/admin/shops')).toHaveLength(1)
    expect(JSON.parse(calls('POST', '/api/admin/shops')[0][1].body).owner.loginId).toBe('owner_new01')
    expect(input('shop-owner.loginId').getAttribute('aria-invalid')).toBe('true')
    expect(input('shop-owner.loginId').value).toBe('owner_new01')
    expect(input('shop-brn').value).toBe('123-45-67890') // 입력한 그대로(정규화는 서버)

    type(input('shop-owner.loginId'), 'owner_new02')
    routes['POST /api/admin/shops'] = ok({ shopId: 4, ownerStaffId: 5 })
    click(button('개설'))
    await settle()
    await settle()
    expect(document.body.textContent).toContain('새길카센터을(를) 개설했습니다.')
    expect(input('shop-owner.temporaryPassword')).toBeNull() // 폼이 닫혀 임시 비밀번호를 다시 보이지 않는다
    expect(calls('GET', '/api/admin/shops')).toHaveLength(2)
  })

  it('개설: 두 번 눌러도 요청 한 번, 409 아이디 칸 문구, 응답 없음은 값 유지·다시 보내지 않고 목록만 한 번 다시, 저장소에 비밀번호 없음, [취소]', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    renderPage()
    await settle()
    click(button('+ 정비소 개설'))
    await settle()
    for (const [id, value] of Object.entries(FORM)) type(input(id), value)

    let resolve
    routes['POST /api/admin/shops'] = () => new Promise((r) => (resolve = r))
    const form = document.querySelector('form.shop-form')
    act(() => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    act(() => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    await settle()
    expect(calls('POST', '/api/admin/shops')).toHaveLength(1) // POL-120
    resolve(new Response(JSON.stringify({ success: false, data: null, error: { code: 'CONFLICT', message: '이미 사용 중인 값입니다.', fieldErrors: [], details: null } }), { status: 409 }))
    await settle()
    await settle()
    expect(document.body.textContent).toContain('이미 사용 중인 아이디입니다.')

    routes['POST /api/admin/shops'] = () => Promise.reject(new TypeError('Failed to fetch'))
    type(input('shop-owner.loginId'), 'owner_new02')
    click(button('개설'))
    await settle()
    await settle()
    expect(calls('POST', '/api/admin/shops')).toHaveLength(2) // 자동으로 다시 보내지 않음
    expect(calls('GET', '/api/admin/shops')).toHaveLength(2) // 만들어졌는지 목록에서 확인하도록 한 번만
    expect(input('shop-owner.temporaryPassword').value).toBe('Temp1234!') // 값 유지(POL-121)

    const stored = JSON.stringify({ ...window.localStorage }) + JSON.stringify({ ...window.sessionStorage })
    expect(stored).not.toContain('Temp1234!') // POL-148
    click(button('취소'))
    await settle()
    expect(document.querySelector('form.shop-form')).toBeNull()
    expect(button('+ 정비소 개설')).toBeDefined()
  })

  it('[정지] → 확인 대화상자(초점 [돌아가기]) → 33 한 번 → 안내·목록 다시 / 409는 안내·목록 다시', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['POST /api/admin/shops/1/suspend'] = ok({ shopId: 1, status: 'SUSPENDED' })
    renderPage()
    await settle()
    click(rowButton('차곡카센터', '정지'))
    await settle()
    expect(dialog().textContent).toContain('이 정비소의 이용을 정지할까요?')
    expect(document.activeElement.textContent.trim()).toBe('돌아가기')
    click(dialogButton('정지'))
    await settle()
    await settle()
    expect(calls('POST', '/api/admin/shops/1/suspend')).toHaveLength(1)
    expect(document.body.textContent).toContain('정비소 이용을 정지했습니다.')
    expect(calls('GET', '/api/admin/shops')).toHaveLength(2)

    routes['POST /api/admin/shops/3/resume'] = fail(409, 'INVALID_STATUS_TRANSITION', '지금 상태에서는 할 수 없는 변경입니다.')
    click(rowButton('새길카센터', '재개'))
    await settle()
    click(dialogButton('재개'))
    await settle()
    await settle()
    expect(document.querySelector('.error-notice--warn').textContent).toContain('정비소 상태가 이미 바뀌었습니다.')
    expect(calls('GET', '/api/admin/shops')).toHaveLength(3)
  })

  it('[사장 비밀번호 재발급]: 규칙에 안 맞으면 보내지 않음 → 400 temporaryPassword는 대화상자를 닫지 않고 그 칸 → 성공하면 안내, 응답 없음은 목록을 다시 부르지 않음', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    renderPage()
    await settle()
    click(rowButton('새길카센터', '사장 비밀번호 재발급'))
    await settle()
    type(input('shop-reset-password'), 'short')
    click(dialogButton('재발급'))
    await settle()
    expect(calls('POST', '/api/admin/shops/3/owner-password-reset')).toHaveLength(0)
    expect(input('shop-reset-password').getAttribute('aria-invalid')).toBe('true')

    type(input('shop-reset-password'), 'Temp1234!')
    routes['POST /api/admin/shops/3/owner-password-reset'] = fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [
      { field: 'temporaryPassword', reason: '서버 규칙 문구' },
    ])
    click(dialogButton('재발급'))
    await settle()
    await settle()
    expect(dialog()).not.toBeNull()
    expect(input('shop-reset-password').value).toBe('Temp1234!')
    expect(dialog().textContent).toContain('서버 규칙 문구')

    routes['POST /api/admin/shops/3/owner-password-reset'] = ok(null)
    click(dialogButton('재발급'))
    await settle()
    await settle()
    expect(dialog()).toBeNull()
    expect(document.body.textContent).toContain('사장 임시 비밀번호를 재발급했습니다.')
    expect(JSON.parse(calls('POST', '/api/admin/shops/3/owner-password-reset')[1][1].body)).toEqual({ temporaryPassword: 'Temp1234!' })

    const listCalls = calls('GET', '/api/admin/shops').length
    routes['POST /api/admin/shops/1/suspend'] = () => Promise.reject(new TypeError('Failed to fetch'))
    click(rowButton('차곡카센터', '정지'))
    await settle()
    click(dialogButton('정지'))
    await settle()
    await settle()
    expect(document.body.textContent).toContain('처리됐는지 확인하지 못했습니다.')
    expect(calls('GET', '/api/admin/shops')).toHaveLength(listCalls)
    expect(calls('POST', '/api/admin/shops/1/suspend')).toHaveLength(1)
  })
})
