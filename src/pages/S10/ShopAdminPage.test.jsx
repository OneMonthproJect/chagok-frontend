// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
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

// 지금 주소·state를 읽는 탐침 (목록 /admin ↔ 개설 /admin/shops/new, #187)
function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location" data-state={JSON.stringify(location.state ?? null)}>{location.pathname}</output>
}
const pathname = () => document.querySelector('[data-testid="location"]').textContent
const navState = () => JSON.parse(document.querySelector('[data-testid="location"]').dataset.state)

// 앱과 같은 모양: S-10 라우트는 /admin/* (route.jsx), 안에서 목록·개설을 나눈다
function renderPage(entry = '/admin') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/admin/*" element={<ShopAdminPage />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
}
const heading = () => document.querySelector('h1')?.textContent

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
  'shop-shopAddressDetail': '2층',
  'shop-owner.loginId': 'owner_new01',
  'shop-owner.name': '정사장',
  'shop-owner.temporaryPassword': 'Temp1234!',
}

describe('S-10 정비소 관리', () => {
  it('31 목록(메인): 정비소 · 상태(글자) · 생성일, 기본은 최근 개설순, 상태로 정한 [정지]/[재개] + [사장 비밀번호 재발급]', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    renderPage()
    await settle()
    expect(heading()).toBe('정비소 관리')
    expect(document.querySelector('form.shop-form')).toBeNull() // 개설 폼은 목록 화면에 없다
    const rows = Array.from(document.querySelectorAll('tbody tr')).map((tr) => Array.from(tr.children).slice(0, 3).map((c) => c.textContent))
    expect(rows).toEqual([
      ['새길카센터', '정지', '2026.11.24'],
      ['차곡카센터', '이용 중', '2026.11.01'],
    ])
    expect(rowButton('차곡카센터', '정지')).not.toBeNull()
    expect(rowButton('새길카센터', '재개')).not.toBeNull()
    expect(rowButton('새길카센터', '사장 비밀번호 재발급')).not.toBeNull()
  })

  it('31 목록이 10곳을 넘으면 한 쪽 10곳 + 쪽 번호(31은 전부 주므로 화면에서 나눔, P1-보완), 같은 생성일은 큰 id 먼저', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ shopId: i + 1, name: `정비소${i + 1}`, status: 'ACTIVE', createdAt: '2026-11-01T09:00:00' }))
    routes['GET /api/admin/shops'] = ok(many)
    renderPage()
    await settle()
    const names = () => Array.from(document.querySelectorAll('tbody tr th')).map((th) => th.textContent)
    expect(names()).toHaveLength(10)
    expect(names()[0]).toBe('정비소12')
    expect(document.querySelector('.pager__range').textContent).toBe('12곳 중 1–10')
    click(button('다음 쪽'))
    await settle()
    expect(names()).toEqual(['정비소2', '정비소1'])
    expect(calls('GET', '/api/admin/shops')).toHaveLength(1)
  })

  it('2쪽에서 31 목록이 한 쪽으로 줄어 1쪽을 보인 뒤 다시 늘어도 1쪽에 머문다(옛 쪽으로 튀지 않음)', async () => {
    const shop = (i) => ({ shopId: i, name: `정비소${i}`, status: 'ACTIVE', createdAt: '2026-11-01T09:00:00' })
    const many = Array.from({ length: 11 }, (_, i) => shop(i + 1))
    let list = many
    routes['GET /api/admin/shops'] = () => ok(list)()
    routes['POST /api/admin/shops/1/suspend'] = ok({ shopId: 1, status: 'SUSPENDED' })
    routes['POST /api/admin/shops/11/suspend'] = ok({ shopId: 11, status: 'SUSPENDED' })
    renderPage()
    await settle()
    const names = () => Array.from(document.querySelectorAll('tbody tr th')).map((th) => th.textContent)
    click(button('다음 쪽'))
    await settle()
    expect(names()).toEqual(['정비소1'])

    // 다시 읽은 31이 10곳(한 쪽) → 1쪽
    list = many.slice(1, 11)
    click(rowButton('정비소1', '정지'))
    await settle()
    click(dialogButton('정지'))
    await settle()
    await settle()
    expect(document.querySelector('.pager__range').textContent).toBe('10곳 중 1–10')

    // 다시 11곳으로 늘어도 보던 1쪽 그대로
    list = [...many.slice(1, 11), shop(12)]
    click(rowButton('정비소11', '정지'))
    await settle()
    click(dialogButton('정지'))
    await settle()
    await settle()
    expect(calls('GET', '/api/admin/shops')).toHaveLength(3)
    expect(document.querySelector('.pager__range').textContent).toBe('11곳 중 1–10')
    expect(names()[0]).toBe('정비소12')
  })

  it('분류(개수)·이름 검색·정렬: 바꾸면 1쪽으로, 맞는 것이 없으면 안내, 다시 부르지 않음 (#187)', async () => {
    const many = [
      ...Array.from({ length: 11 }, (_, i) => ({ shopId: i + 1, name: `가나정비${i + 1}`, status: 'ACTIVE', createdAt: '2026-11-01T09:00:00' })),
      { shopId: 20, name: '바른 카센터', status: 'SUSPENDED', createdAt: '2026-11-24T10:00:00' },
    ]
    routes['GET /api/admin/shops'] = ok(many)
    renderPage()
    await settle()
    const names = () => Array.from(document.querySelectorAll('tbody tr th')).map((th) => th.textContent)
    const filter = (label) => Array.from(document.querySelectorAll('.shop-list__filter-btn')).find((b) => b.textContent.startsWith(label))
    expect(Array.from(document.querySelectorAll('.shop-list__filter-btn')).map((b) => b.textContent)).toEqual(['전체 12', '이용 중 11', '정지 1'])
    expect(filter('전체').getAttribute('aria-pressed')).toBe('true')

    click(button('다음 쪽'))
    await settle()
    click(filter('정지'))
    await settle()
    expect(filter('정지').getAttribute('aria-pressed')).toBe('true')
    expect(names()).toEqual(['바른 카센터'])
    expect(document.querySelector('.pager__range').textContent).toBe('1곳 중 1–1')

    click(filter('전체'))
    await settle()
    type(document.querySelector('.shop-list__search input'), '바른카')
    await settle()
    expect(names()).toEqual(['바른 카센터']) // 띄어쓰기 무시

    type(document.querySelector('.shop-list__search input'), '없는정비소')
    await settle()
    expect(document.body.textContent).toContain('조건에 맞는 정비소가 없습니다.')
    expect(document.querySelector('tbody')).toBeNull()

    type(document.querySelector('.shop-list__search input'), '')
    const sort = document.querySelector('.list-controls select')
    expect(sort.value).toBe('createdDesc')
    act(() => {
      sort.value = 'createdAsc'
      sort.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await settle()
    expect(names().slice(0, 2)).toEqual(['가나정비1', '가나정비2'])
    expect(calls('GET', '/api/admin/shops')).toHaveLength(1)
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

  it('개설: [+ 정비소 개설] → 개설 화면 → blur 오류(사업자등록번호 08 문구) → 빈 칸이면 보내지 않음 → 409 CONFLICT는 아이디 칸, 값 유지 → 성공하면 목록으로·안내(한 번)·목록 새로', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    renderPage()
    await settle()
    click(button('+ 정비소 개설'))
    await settle()
    expect(pathname()).toBe('/admin/shops/new')
    expect(heading()).toBe('정비소 개설')
    expect(document.querySelector('table.shop-list')).toBeNull() // 목록은 개설 화면에 없다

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
    // 상세주소는 주소 뒤에 공백 하나로 합쳐 shopAddress 한 칸으로(08 32 모양 그대로)
    const body = JSON.parse(calls('POST', '/api/admin/shops')[1][1].body)
    expect(body.shopAddress).toBe('서울시 새길구 새길로 1 2층')
    expect(body).not.toHaveProperty('shopAddressDetail')

    expect(pathname()).toBe('/admin')
    expect(heading()).toBe('정비소 관리')
    expect(document.body.textContent).toContain('새길카센터을(를) 개설했습니다.')
    expect(input('shop-owner.temporaryPassword')).toBeNull() // 개설 화면을 떠나 임시 비밀번호를 다시 보이지 않는다
    expect(calls('GET', '/api/admin/shops')).toHaveLength(2) // 목록으로 돌아오며 새로 불러옴
    expect(navState()).toBeNull() // 안내는 한 번만 — 기록의 state를 지웠다
  })

  it('(D-104) 개설 409 CONFLICT + fieldErrors brn: 아이디 칸이 아니라 사업자등록번호 칸에 서버 문구, 값 유지, 다시 보내지 않음', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    renderPage('/admin/shops/new')
    await settle()
    for (const [id, value] of Object.entries(FORM)) type(input(id), value)
    routes['POST /api/admin/shops'] = fail(409, 'CONFLICT', '이미 사용 중인 값입니다.', [
      { field: 'brn', reason: '다른 정비소에 등록된 사업자등록번호입니다.' },
    ])
    click(button('개설'))
    await settle()
    await settle()
    expect(calls('POST', '/api/admin/shops')).toHaveLength(1)
    expect(input('shop-brn').getAttribute('aria-invalid')).toBe('true')
    expect(document.body.textContent).toContain('다른 정비소에 등록된 사업자등록번호입니다.')
    expect(input('shop-owner.loginId').getAttribute('aria-invalid')).not.toBe('true')
    expect(input('shop-brn').value).toBe('123-45-67890')
    expect(pathname()).toBe('/admin/shops/new')
  })

  it('개설 중에는 두 묶음의 칸이 잠긴다 — 늦게 온 409 아이디 오류가 바꾼 값에 붙지 않게, 실패 뒤 다시 풀림 (CodeRabbit FE#163)', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    renderPage('/admin/shops/new')
    await settle()
    for (const [id, value] of Object.entries(FORM)) type(input(id), value)
    let answer
    routes['POST /api/admin/shops'] = () => new Promise((resolve) => { answer = resolve })
    click(button('개설'))
    await settle()
    expect(calls('POST', '/api/admin/shops')).toHaveLength(1)
    const groups = Array.from(document.querySelectorAll('form.shop-form fieldset'))
    expect(groups).toHaveLength(2)
    expect(groups.every((g) => g.disabled)).toBe(true)
    expect(input('shop-owner.loginId').matches(':disabled')).toBe(true)
    expect(input('shop-brn').matches(':disabled')).toBe(true)

    answer(new Response(JSON.stringify({ success: false, data: null, error: { code: 'CONFLICT', message: '이미 사용 중인 값입니다.', fieldErrors: [{ field: 'owner.loginId', reason: '이미 사용 중인 아이디입니다.' }], details: null } }), { status: 409, headers: { 'Content-Type': 'application/json' } }))
    await settle()
    await settle()
    expect(groups.every((g) => !g.disabled)).toBe(true)
    expect(input('shop-owner.loginId').value).toBe('owner_new01') // 보낸 값 그대로라 오류가 그 값에 붙는다
    expect(input('shop-owner.loginId').getAttribute('aria-invalid')).toBe('true')
  })

  it('개설 화면 주소로 바로 들어와도 열리고, [목록으로]는 요청 없이 목록, 모르는 하위 주소는 목록으로', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    renderPage('/admin/shops/new')
    await settle()
    expect(heading()).toBe('정비소 개설')
    expect(calls('GET', '/api/admin/shops')).toHaveLength(0) // 개설 화면은 31을 부르지 않는다
    click(button('목록으로'))
    await settle()
    expect(pathname()).toBe('/admin')
    expect(calls('GET', '/api/admin/shops')).toHaveLength(1)
    expect(calls('POST', '/api/admin/shops')).toHaveLength(0)

    cleanup()
    renderPage('/admin/unknown')
    await settle()
    expect(pathname()).toBe('/admin')
    expect(heading()).toBe('정비소 관리')
  })

  it('개설: 두 번 눌러도 요청 한 번, 409 아이디 칸 문구, 응답 없음은 값 유지·다시 보내지 않고 이 화면에서 31로 같은 이름 확인, 저장소에 비밀번호 없음, [취소]는 목록으로', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    renderPage('/admin/shops/new')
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
    // 응답 없음(POL-125): 32 [다시 시도]는 없고, 31을 한 번 불러 같은 이름(새길카센터)이 있다고 알린다. 화면은 그대로(입력 유지)
    const warn = () => document.querySelector('.error-notice--warn')
    expect(calls('GET', '/api/admin/shops')).toHaveLength(1)
    expect(warn().textContent).toContain('정비소가 만들어졌는지 확인하지 못했습니다.')
    expect(warn().textContent).toContain('목록에 「새길카센터」이(가) 있습니다.')
    expect(button('목록에서 보기')).toBeDefined()
    expect(button('다시 시도')).toBeUndefined()
    expect(document.querySelectorAll('.error-notice')).toHaveLength(1) // 안내는 하나
    expect(pathname()).toBe('/admin/shops/new')
    expect(input('shop-owner.temporaryPassword').value).toBe('Temp1234!') // 값 유지(POL-121)

    // 31도 실패하면 사람이 누르는 [다시 확인] → 이번엔 없음: 입력 그대로, [개설]을 다시 누르라고 안내(32는 그대로 3번)
    routes['GET /api/admin/shops'] = fail(500, 'INTERNAL_ERROR', '서버 오류')
    click(button('개설'))
    await settle()
    await settle()
    expect(calls('POST', '/api/admin/shops')).toHaveLength(3)
    expect(calls('GET', '/api/admin/shops')).toHaveLength(2)
    expect(warn().textContent).toContain('목록도 불러오지 못했습니다.')
    routes['GET /api/admin/shops'] = ok([])
    click(button('다시 확인'))
    await settle()
    await settle()
    expect(calls('GET', '/api/admin/shops')).toHaveLength(3)
    expect(warn().textContent).toContain('목록에 「새길카센터」이(가) 없습니다.')
    expect(warn().querySelector('button')).toBeNull()
    expect(calls('POST', '/api/admin/shops')).toHaveLength(3)
    expect(input('shop-shopAddressDetail').value).toBe('2층')

    const stored = JSON.stringify({ ...window.localStorage }) + JSON.stringify({ ...window.sessionStorage })
    expect(stored).not.toContain('Temp1234!') // POL-148
    expect(stored).not.toContain('owner_new02')
    click(button('취소'))
    await settle()
    expect(pathname()).toBe('/admin')
    expect(document.querySelector('form.shop-form')).toBeNull()
    expect(button('+ 정비소 개설')).toBeDefined()
    expect(calls('GET', '/api/admin/shops')).toHaveLength(4) // 목록에 와서 다시 부른다
  })

  it('개설 상세주소: 합친 주소가 200자를 넘으면 상세주소 칸을 벗어날 때 주소 칸에 오류, 줄이면 바로 사라짐, 32 보내지 않음 (#187)', async () => {
    renderPage('/admin/shops/new')
    await settle()
    for (const [id, value] of Object.entries(FORM)) type(input(id), value)
    type(input('shop-shopAddressDetail'), 'x'.repeat(190)) // 「서울시 새길구 새길로 1」 13 + 1 + 190 = 204자
    blur(input('shop-shopAddressDetail'))
    expect(input('shop-shopAddress').getAttribute('aria-invalid')).toBe('true')
    expect(document.body.textContent).toContain('200자 이하로 입력해 주세요.')
    click(button('개설'))
    await settle()
    expect(calls('POST', '/api/admin/shops')).toHaveLength(0)
    type(input('shop-shopAddressDetail'), '2층')
    expect(input('shop-shopAddress').getAttribute('aria-invalid')).not.toBe('true')
    expect(document.body.textContent).not.toContain('200자 이하로 입력해 주세요.')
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

// 정비소 정보 수정 (chagok-docs#301 53·54, D-70 예외 chagok-docs#296): 버튼 순서, 53으로 채우기, 변경 없으면 [저장] 잠금,
// 요청 한 번·네 칸 모두 전송, 400 칸 오류·응답 없음은 입력 유지·자동 재전송 없음, 404는 닫고 안내·목록 다시, 바뀐 채 닫으면 확인, 정지 정비소도 수정
describe('S-10 정비소 정보 수정', () => {
  const INFO_1 = { shopId: 1, name: '차곡카센터', phone: '02-0000-0001', brn: '0000000001', shopAddress: '서울특별시 시연구 차곡로 1', version: 0 }
  const INFO_3 = { shopId: 3, name: '새길카센터', phone: '02-0000-0003', brn: '', shopAddress: '', version: 0 } // V2 이전처럼 빈 값

  const dialogs = () => Array.from(document.querySelectorAll('[role="dialog"]'))
  const fields = () => {
    const [name, phone, brn, shopAddress, shopAddressDetail] = Array.from(dialogs()[0].querySelectorAll('input'))
    return { name, phone, brn, shopAddress, shopAddressDetail }
  }
  const saveButton = () => dialogButton('저장') ?? dialogButton('저장 중…')
  const buttonIn = (root, text) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
  const rowButtons = (shopName) =>
    Array.from(document.querySelectorAll(`button[aria-label^="${shopName} "]`)).map((b) => b.textContent.trim())

  async function openEdit(shopName = '차곡카센터') {
    renderPage()
    await settle()
    click(rowButton(shopName, '수정'))
    await settle()
  }

  it('관리 열 버튼 순서: 이용 중 수정 → 정지 → 재발급, 정지 수정 → 재개 → 재발급', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    renderPage()
    await settle()
    expect(rowButtons('차곡카센터')).toEqual(['수정', '정지', '사장 비밀번호 재발급'])
    expect(rowButtons('새길카센터')).toEqual(['수정', '재개', '사장 비밀번호 재발급'])
  })

  it('[수정] → 53 값으로 채움, 바뀐 것이 없으면 [저장] 잠금 → 고치면 열림 → 두 번 눌러도 54 한 번(네 칸 모두) → 안내·목록 다시·닫힘', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['GET /api/admin/shops/1'] = ok(INFO_1)
    let resolveSave
    routes['PATCH /api/admin/shops/1'] = () =>
      new Promise((resolve) => {
        resolveSave = () => resolve(jsonResponse(200, { success: true, data: { ...INFO_1, phone: '02-0000-0011' }, error: null }))
      })
    await openEdit()

    expect(dialogs()[0].textContent).toContain('정비소 정보 수정')
    expect(dialogs()[0].textContent).not.toContain('두 칸을 함께 입력해야') // 값이 다 있는 정비소는 안내 없음
    const f = fields()
    expect([f.name.value, f.phone.value, f.brn.value, f.shopAddress.value]).toEqual([
      '차곡카센터',
      '02-0000-0001',
      '0000000001',
      '서울특별시 시연구 차곡로 1',
    ])
    expect(saveButton().disabled).toBe(true)
    // 하이픈만 넣은 사업자등록번호·앞뒤 공백은 바뀐 것이 아니다
    type(f.brn, '000-00-00001')
    type(f.name, ' 차곡카센터 ')
    expect(saveButton().disabled).toBe(true)

    type(f.phone, '02-0000-0011')
    expect(saveButton().disabled).toBe(false)
    click(saveButton())
    click(saveButton())
    await settle()
    expect(calls('PATCH', '/api/admin/shops/1')).toHaveLength(1)
    const [, init] = calls('PATCH', '/api/admin/shops/1')[0]
    expect(JSON.parse(init.body)).toEqual({
      name: '차곡카센터',
      phone: '02-0000-0011',
      brn: '000-00-00001',
      shopAddress: '서울특별시 시연구 차곡로 1',
      version: 0,
    })

    resolveSave()
    await settle()
    await settle()
    expect(dialogs()).toHaveLength(0)
    expect(document.body.textContent).toContain('정비소 정보를 수정했습니다.')
    expect(calls('GET', '/api/admin/shops')).toHaveLength(2)
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0)
  })

  it('상세주소: 저장된 주소는 전부 주소 칸, 상세주소 칸은 비어 있다 → 상세주소만 채워도 [저장]이 열리고 합쳐서 54 (#187)', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['GET /api/admin/shops/1'] = ok(INFO_1)
    routes['PATCH /api/admin/shops/1'] = ok({ ...INFO_1, shopAddress: '서울특별시 시연구 차곡로 1 2층' })
    await openEdit()
    const f = fields()
    expect(f.shopAddress.value).toBe('서울특별시 시연구 차곡로 1')
    expect(f.shopAddressDetail.value).toBe('')
    expect(saveButton().disabled).toBe(true)
    type(f.shopAddressDetail, '2층')
    expect(saveButton().disabled).toBe(false)
    click(saveButton())
    await settle()
    await settle()
    expect(JSON.parse(calls('PATCH', '/api/admin/shops/1')[0][1].body).shopAddress).toBe('서울특별시 시연구 차곡로 1 2층')
    expect(document.body.textContent).toContain('정비소 정보를 수정했습니다.')
  })

  it('상세주소: 합친 주소가 200자를 넘으면 상세주소 칸을 벗어날 때 주소 칸에 오류 → 상세주소를 줄이면 바로 사라짐, 54 보내지 않음 (#187)', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['GET /api/admin/shops/1'] = ok(INFO_1)
    await openEdit()
    const f = fields()
    type(f.shopAddressDetail, 'x'.repeat(190)) // 15 + 공백 1 + 190 = 206자
    blur(f.shopAddressDetail)
    expect(f.shopAddress.getAttribute('aria-invalid')).toBe('true')
    expect(dialogs()[0].textContent).toContain('200자 이하로 입력해 주세요.')
    click(saveButton())
    await settle()
    expect(calls('PATCH', '/api/admin/shops/1')).toHaveLength(0)
    type(f.shopAddressDetail, '2층') // 칸을 벗어나지 않아도 바로 다시 검사
    expect(f.shopAddress.getAttribute('aria-invalid')).not.toBe('true')
    expect(dialogs()[0].textContent).not.toContain('200자 이하로 입력해 주세요.')
  })

  it('정지 정비소도 수정: V2 이전 빈 사업자등록번호·주소는 필수 문구 → 채우면 54(경로 shopId 3)', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['GET /api/admin/shops/3'] = ok(INFO_3)
    routes['PATCH /api/admin/shops/3'] = ok({ ...INFO_3, brn: '1234567890', shopAddress: '서울시 새길구 새길로 1' })
    await openEdit('새길카센터')
    expect(dialogs()[0].textContent).toContain('두 칸을 함께 입력해야 저장할 수 있습니다.')

    const f = fields()
    type(f.name, '새길카센터2')
    click(saveButton())
    await settle()
    expect(calls('PATCH', '/api/admin/shops/3')).toHaveLength(0)
    expect(dialogs()[0].textContent).toContain('필수 입력입니다.')

    type(f.brn, '123-45-67890')
    type(f.shopAddress, '서울시 새길구 새길로 1')
    click(saveButton())
    await settle()
    await settle()
    expect(calls('PATCH', '/api/admin/shops/3')).toHaveLength(1)
    expect(document.body.textContent).toContain('정비소 정보를 수정했습니다.')
  })

  it('실패: 400은 그 칸에(입력·모달 유지), 응답 없음은 안내만·자동 재전송 없음, 404는 닫고 안내·목록 다시', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['GET /api/admin/shops/1'] = ok(INFO_1)
    routes['PATCH /api/admin/shops/1'] = fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [
      { field: 'phone', reason: '숫자와 하이픈만 9~20자로 입력해 주세요.' },
    ])
    await openEdit()
    type(fields().phone, '02-0000-0099')
    click(saveButton())
    await settle()
    await settle()
    expect(dialogs()).toHaveLength(1)
    expect(dialogs()[0].textContent).toContain('숫자와 하이픈만 9~20자로 입력해 주세요.')
    expect(fields().phone.value).toBe('02-0000-0099')

    routes['PATCH /api/admin/shops/1'] = () => Promise.reject(new TypeError('Failed to fetch'))
    click(saveButton())
    await settle()
    await settle()
    await settle()
    expect(dialogs()).toHaveLength(1)
    expect(dialogs()[0].querySelector('.error-notice')).not.toBeNull()
    expect(fields().phone.value).toBe('02-0000-0099')
    expect(calls('PATCH', '/api/admin/shops/1')).toHaveLength(2)

    routes['PATCH /api/admin/shops/1'] = fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
    click(saveButton())
    await settle()
    await settle()
    expect(dialogs()).toHaveLength(0)
    expect(document.body.textContent).toContain('찾을 수 없는 정비소입니다.')
    expect(calls('GET', '/api/admin/shops')).toHaveLength(2)
  })

  it('(D-104) 54에 53의 version을 싣는다 — 다시 불러온 뒤에는 새 version', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['GET /api/admin/shops/1'] = ok({ ...INFO_1, version: 4 })
    routes['PATCH /api/admin/shops/1'] = ok({ ...INFO_1, name: '차곡모터스', version: 5 })
    await openEdit()
    type(fields().name, '차곡모터스')
    click(saveButton())
    await settle()
    await settle()
    expect(JSON.parse(calls('PATCH', '/api/admin/shops/1')[0][1].body).version).toBe(4)
  })

  it('(D-104) 409 CONCURRENT_MODIFICATION: 안내 + 53을 한 번 다시 부름(54는 다시 보내지 않음), 고친 칸은 그대로·손대지 않은 칸은 최신, 다음 저장은 새 version', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['GET /api/admin/shops/1'] = ok(INFO_1)
    routes['PATCH /api/admin/shops/1'] = fail(409, 'CONCURRENT_MODIFICATION', '다른 직원이 먼저 수정했습니다. 최신 내용을 다시 불러와 주세요.')
    await openEdit()
    type(fields().name, '차곡모터스')
    // 그사이 사장이 전화번호를 바꿨다(68) — 53을 다시 부르면 새 전화번호·version 1
    const latest = { ...INFO_1, phone: '02-0000-0077', version: 1 }
    click(saveButton())
    routes['GET /api/admin/shops/1'] = ok(latest)
    await settle()
    await settle()
    await settle()
    expect(dialogs()).toHaveLength(1)
    expect(dialogs()[0].textContent).toContain('다른 곳에서 정비소 정보가 먼저 바뀌었습니다.')
    expect(calls('PATCH', '/api/admin/shops/1')).toHaveLength(1)
    expect(calls('GET', '/api/admin/shops/1')).toHaveLength(2)
    expect(fields().name.value).toBe('차곡모터스')
    expect(fields().phone.value).toBe('02-0000-0077')

    routes['PATCH /api/admin/shops/1'] = ok({ ...latest, name: '차곡모터스', version: 2 })
    click(saveButton())
    await settle()
    await settle()
    expect(JSON.parse(calls('PATCH', '/api/admin/shops/1')[1][1].body)).toEqual({
      name: '차곡모터스',
      phone: '02-0000-0077',
      brn: '0000000001',
      shopAddress: '서울특별시 시연구 차곡로 1',
      version: 1,
    })
    expect(document.body.textContent).toContain('정비소 정보를 수정했습니다.')
  })

  it('(D-104) 409 뒤 53을 다시 부르는 동안 [저장] 잠금·Enter도 54 없음 → 실패(500)면 실패 안내 + 사람이 누르는 [다시 불러오기], 그동안 [저장] 잠금 → 누르면 최신 값으로 풀림', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['GET /api/admin/shops/1'] = ok(INFO_1)
    routes['PATCH /api/admin/shops/1'] = fail(409, 'CONCURRENT_MODIFICATION', '다른 직원이 먼저 수정했습니다. 최신 내용을 다시 불러와 주세요.')
    await openEdit()
    type(fields().name, '차곡모터스')
    let failReload
    routes['GET /api/admin/shops/1'] = () =>
      new Promise((resolve) => {
        failReload = () => resolve(jsonResponse(500, { success: false, data: null, error: { code: 'INTERNAL_ERROR', message: '일시적인 오류입니다.', fieldErrors: [], details: null } }))
      })
    click(saveButton())
    await settle()
    await settle()
    // 다시 부르는 중: 안내는 「불러오는 중」, [저장] 잠금, Enter 제출도 54를 보내지 않는다
    expect(dialogs()[0].textContent).toContain('최신 정보를 다시 불러오는 중입니다.')
    expect(dialogs()[0].textContent).not.toContain('최신 정보를 다시 불러왔습니다.')
    expect(saveButton().disabled).toBe(true)
    act(() => {
      dialogs()[0].querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await settle()
    expect(calls('PATCH', '/api/admin/shops/1')).toHaveLength(1)

    failReload()
    await settle()
    await settle()
    expect(dialogs()[0].textContent).toContain('최신 정보를 불러오지 못했습니다.')
    expect(saveButton().disabled).toBe(true)
    expect(fields().name.value).toBe('차곡모터스')
    expect(calls('GET', '/api/admin/shops/1')).toHaveLength(2) // 실패해도 다시 부르지 않음

    routes['GET /api/admin/shops/1'] = ok({ ...INFO_1, phone: '02-0000-0077', version: 1 })
    click(dialogButton('다시 불러오기'))
    await settle()
    await settle()
    expect(calls('GET', '/api/admin/shops/1')).toHaveLength(3)
    expect(dialogs()[0].textContent).toContain('최신 정보를 다시 불러왔습니다.')
    expect(fields().name.value).toBe('차곡모터스')
    expect(fields().phone.value).toBe('02-0000-0077')
    expect(saveButton().disabled).toBe(false)
    expect(calls('PATCH', '/api/admin/shops/1')).toHaveLength(1)
  })

  it('(D-104) 54 409 CONFLICT + fieldErrors brn: 위 안내가 아니라 사업자등록번호 칸에 서버 문구, 입력·모달 유지, 다시 보내지 않음', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['GET /api/admin/shops/1'] = ok(INFO_1)
    routes['PATCH /api/admin/shops/1'] = fail(409, 'CONFLICT', '이미 사용 중인 값입니다.', [
      { field: 'brn', reason: '다른 정비소에 등록된 사업자등록번호입니다.' },
    ])
    await openEdit()
    type(fields().brn, '000-00-00002')
    click(saveButton())
    await settle()
    await settle()
    expect(dialogs()).toHaveLength(1)
    expect(fields().brn.getAttribute('aria-invalid')).toBe('true')
    expect(dialogs()[0].textContent).toContain('다른 정비소에 등록된 사업자등록번호입니다.')
    expect(dialogs()[0].querySelector('.error-notice')).toBeNull()
    expect(fields().brn.value).toBe('000-00-00002')
    expect(calls('PATCH', '/api/admin/shops/1')).toHaveLength(1)
    expect(calls('GET', '/api/admin/shops/1')).toHaveLength(1)
  })

  it('53 실패: 안내 + [다시 불러오기]를 누를 때만 다시, 404면 닫고 안내·목록 다시', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['GET /api/admin/shops/1'] = fail(500, 'INTERNAL_ERROR', '일시적인 오류입니다.')
    await openEdit()
    await settle()
    expect(dialogs()[0].textContent).toContain('정비소 정보를 불러오지 못했습니다.')
    expect(calls('GET', '/api/admin/shops/1')).toHaveLength(1)
    routes['GET /api/admin/shops/1'] = ok(INFO_1)
    click(dialogButton('다시 불러오기'))
    await settle()
    expect(calls('GET', '/api/admin/shops/1')).toHaveLength(2)
    expect(fields().name.value).toBe('차곡카센터')
    click(dialogButton('취소'))
    await settle()

    routes['GET /api/admin/shops/1'] = fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
    click(rowButton('차곡카센터', '수정'))
    await settle()
    await settle()
    expect(dialogs()).toHaveLength(0)
    expect(document.body.textContent).toContain('찾을 수 없는 정비소입니다.')
    expect(calls('GET', '/api/admin/shops')).toHaveLength(2)
  })

  it('Esc: 바뀐 채 누르면 확인이 뜨고(수정 모달은 그대로), 확인 위에서 Esc는 확인만 닫는다', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['GET /api/admin/shops/1'] = ok(INFO_1)
    await openEdit()
    type(fields().name, '차곡모터스')
    const esc = () =>
      act(() => {
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      })
    esc()
    await settle()
    expect(dialogs()).toHaveLength(2)
    expect(dialogs()[1].textContent).toContain('수정한 내용을 저장하지 않고 닫을까요?')
    esc()
    await settle()
    expect(dialogs()).toHaveLength(1)
    expect(fields().name.value).toBe('차곡모터스')
  })

  it('닫기: 바뀐 것이 없으면 바로 닫고, 바뀐 채 닫으면 확인 — [계속 수정]은 입력 유지, [저장하지 않고 닫기]는 저장하지 않고 닫음', async () => {
    routes['GET /api/admin/shops'] = ok(SHOPS)
    routes['GET /api/admin/shops/1'] = ok(INFO_1)
    await openEdit()
    click(dialogButton('취소'))
    await settle()
    expect(dialogs()).toHaveLength(0)

    click(rowButton('차곡카센터', '수정'))
    await settle()
    type(fields().shopAddress, '서울특별시 시연구 차곡로 2')
    click(dialogButton('취소'))
    await settle()
    expect(dialogs()).toHaveLength(2)
    expect(dialogs()[1].textContent).toContain('수정한 내용을 저장하지 않고 닫을까요?')
    expect(document.activeElement.textContent.trim()).toBe('계속 수정')
    click(buttonIn(dialogs()[1], '계속 수정'))
    await settle()
    expect(dialogs()).toHaveLength(1)
    expect(fields().shopAddress.value).toBe('서울특별시 시연구 차곡로 2')

    click(dialogButton('취소'))
    await settle()
    click(buttonIn(dialogs()[1], '저장하지 않고 닫기'))
    await settle()
    expect(dialogs()).toHaveLength(0)
    expect(calls('PATCH', '/api/admin/shops/1')).toHaveLength(0)
  })
})
