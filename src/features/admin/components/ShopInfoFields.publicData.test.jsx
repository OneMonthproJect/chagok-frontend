// @vitest-environment jsdom
import { act, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, keyDown, render } from '@/shared/lib/domTest'
import ShopInfoEditDialog from './ShopInfoEditDialog.jsx'
import ShopInfoFields from './ShopInfoFields.jsx'

// S-10 정비소 정보 칸의 외부 공공데이터 보조 동작 (API 59·60, P1-보완 02-2, chagok-docs#317):
// 주소 검색(검색어 검사·결과·쪽·선택·이용 불가·검색어 거부), 국세청 상태 확인(형식 오류는 부르지 않음·6종 표시·번호 바꾸면 다시 확인·실패 뒤 사람이 다시 시도),
// 둘 다 부모 폼(개설 32·수정 54)을 제출하지 않는다.

let fetchMock
let routes
let parentSubmit

beforeEach(() => {
  routes = {}
  parentSubmit = vi.fn()
  fetchMock = vi.fn((path, init) => {
    const key = `${init?.method ?? 'GET'} ${path.split('?')[0]}`
    const handler = routes[key]
    if (!handler) return Promise.reject(new Error(`unexpected ${key}`))
    return handler(path, init)
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const jsonResponse = (status, body) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message, fieldErrors = []) =>
  jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors, details: null } })

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const dialog = () => document.querySelector('[role="dialog"]')
const buttonIn = (root, text) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const input = (id) => document.getElementById(id)
const calls = (method, path) => fetchMock.mock.calls.filter(([p, init]) => p.split('?')[0] === path && (init?.method ?? 'GET') === method)

function type(element, value) {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function Harness({ initial = {} }) {
  const [values, setValues] = useState({ name: '', phone: '', brn: '', shopAddress: '', shopAddressDetail: '', ...initial })
  const [shown, setShown] = useState({})
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        parentSubmit()
      }}
    >
      <ShopInfoFields
        idPrefix="shop"
        values={values}
        errorOf={(field) => (shown[field] && field === 'brn' && values.brn.replaceAll('-', '').length !== 10 ? '사업자등록번호는 숫자 10자리로 입력해 주세요.' : undefined)}
        onChange={(field, value) => setValues((v) => ({ ...v, [field]: value }))}
        onBlur={(field) => setShown((s) => ({ ...s, [field]: true }))}
      />
    </form>
  )
}

const page = (items, pageNo = 0, total = items.length) => ({
  status: 'OK',
  items,
  page: pageNo,
  size: 10,
  totalElements: total,
  totalPages: Math.ceil(total / 10),
})
const addr = (n) => ({ roadAddress: `서울특별시 시연구 차곡로 ${n}`, jibunAddress: `서울특별시 시연구 차곡동 ${n}`, zipCode: `0000${n}` })

async function openSearch() {
  click(buttonIn(document, '주소 검색'))
  await settle()
  return dialog()
}

async function search(keyword) {
  type(dialog().querySelector('input[type="search"]'), keyword)
  click(buttonIn(dialog(), '검색'))
  await settle()
}

describe('주소 검색 (API 59)', () => {
  it('짧은 검색어는 보내지 않고 칸 오류, 검색 → 결과 → [선택]이면 도로명주소가 주소 칸에 들어가고 초점은 상세주소 칸, 부모 폼은 제출되지 않는다', async () => {
    routes['GET /api/admin/address-search'] = () => ok(page([addr(1), addr(2)]))
    render(<Harness />)

    await openSearch()
    await search('가')
    expect(calls('GET', '/api/admin/address-search')).toHaveLength(0)
    expect(dialog().textContent).toContain('2자 이상 입력해 주세요.')

    await search('차곡로')
    expect(calls('GET', '/api/admin/address-search')).toHaveLength(1)
    const url = new URL(calls('GET', '/api/admin/address-search')[0][0], 'http://localhost')
    expect(url.searchParams.get('keyword')).toBe('차곡로')
    expect(url.searchParams.get('page')).toBe('0')
    expect(dialog().textContent).toContain('서울특별시 시연구 차곡로 2')

    click(dialog().querySelector('button[aria-label="서울특별시 시연구 차곡로 2 선택"]'))
    await settle()
    expect(dialog()).toBeNull()
    expect(input('shop-shopAddress').value).toBe('서울특별시 시연구 차곡로 2')
    await settle()
    expect(document.activeElement).toBe(input('shop-shopAddressDetail'))
    expect(parentSubmit).not.toHaveBeenCalled()
  })

  it('상세주소 칸은 선택(필수 표시 없음)이고, 고른 주소를 다시 바꿔도 상세주소는 그대로', async () => {
    routes['GET /api/admin/address-search'] = () => ok(page([addr(1), addr(2)]))
    render(<Harness initial={{ shopAddressDetail: '3층' }} />)
    expect(input('shop-shopAddressDetail').getAttribute('aria-required')).not.toBe('true')
    expect(input('shop-shopAddressDetail').required).toBe(false)
    await openSearch()
    await search('차곡로')
    click(dialog().querySelector('button[aria-label="서울특별시 시연구 차곡로 1 선택"]'))
    await settle()
    expect(input('shop-shopAddress').value).toBe('서울특별시 시연구 차곡로 1')
    expect(input('shop-shopAddressDetail').value).toBe('3층')
  })

  it('쪽 번호를 누르면 같은 검색어로 그 쪽(0부터)을 부른다', async () => {
    routes['GET /api/admin/address-search'] = (path) => {
      const p = Number(new URL(path, 'http://localhost').searchParams.get('page'))
      return ok(page(p === 0 ? Array.from({ length: 10 }, (_, i) => addr(i + 1)) : [addr(11), addr(12)], p, 12))
    }
    render(<Harness />)
    await openSearch()
    await search('차곡로')

    click(dialog().querySelector('button[aria-label="2 쪽"]'))
    await settle()

    const last = new URL(calls('GET', '/api/admin/address-search').at(-1)[0], 'http://localhost')
    expect(last.searchParams.get('keyword')).toBe('차곡로')
    expect(last.searchParams.get('page')).toBe('1')
    expect(dialog().textContent).toContain('서울특별시 시연구 차곡로 12')
  })

  it('UNAVAILABLE은 「직접 입력」 안내, 0건은 결과 없음 안내, 외부가 거부한 검색어(400 keyword)는 검색어 칸 오류', async () => {
    render(<Harness />)
    await openSearch()

    routes['GET /api/admin/address-search'] = () => ok({ ...page([]), status: 'UNAVAILABLE' })
    await search('세종대로')
    expect(dialog().textContent).toContain('지금은 주소 검색을 쓸 수 없습니다. 직접 입력해 주세요.')

    routes['GET /api/admin/address-search'] = () => ok(page([]))
    await search('없는길')
    expect(dialog().textContent).toContain('검색 결과가 없습니다.')

    routes['GET /api/admin/address-search'] = () =>
      fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'keyword', reason: '검색어를 바꿔 입력해 주세요.' }])
    await search('세종%%')
    expect(dialog().textContent).toContain('검색어를 바꿔 입력해 주세요.')
    expect(dialog().querySelector('input[type="search"]').getAttribute('aria-invalid')).toBe('true')
  })

  it('500 실패는 안내 + 사람이 누를 때만 다시 시도(자동 재전송 없음)', async () => {
    routes['GET /api/admin/address-search'] = () => fail(500, 'INTERNAL_ERROR', '잠시 후 다시 시도해 주세요.')
    render(<Harness />)
    await openSearch()
    await search('세종대로')

    expect(dialog().textContent).toContain('주소를 검색하지 못했습니다.')
    await settle()
    expect(calls('GET', '/api/admin/address-search')).toHaveLength(1)

    routes['GET /api/admin/address-search'] = () => ok(page([addr(3)]))
    click(buttonIn(dialog(), '다시 시도'))
    await settle()
    expect(calls('GET', '/api/admin/address-search')).toHaveLength(2)
    expect(dialog().textContent).toContain('서울특별시 시연구 차곡로 3')
  })

  it('닫으면 칸 값은 그대로', async () => {
    render(<Harness initial={{ shopAddress: '직접 쓴 주소' }} />)
    await openSearch()
    click(buttonIn(dialog(), '닫기'))
    await settle()
    expect(dialog()).toBeNull()
    expect(input('shop-shopAddress').value).toBe('직접 쓴 주소')
  })
})

describe('국세청 상태 확인 (API 60)', () => {
  const statusOf = (status, extra = {}) => () =>
    ok({ brn: '1234567890', status, closedDate: null, checkedAt: '2026-12-03T10:15:00', ...extra })
  const result = () => document.querySelector('.brn-check__result')

  it('형식이 틀리면 부르지 않고 칸 오류를 보인다', async () => {
    render(<Harness initial={{ brn: '12345' }} />)
    click(buttonIn(document, '국세청 상태 확인'))
    await settle()
    expect(calls('POST', '/api/admin/business-status')).toHaveLength(0)
    expect(input('shop-brn').getAttribute('aria-invalid')).toBe('true')
  })

  it('ACTIVE는 확인됨, UNAVAILABLE은 확인 못 함(성공 모양 아님), 번호를 바꾸면 「다시 확인」. 부모 폼은 제출되지 않는다', async () => {
    routes['POST /api/admin/business-status'] = statusOf('ACTIVE')
    render(<Harness initial={{ brn: '123-45-67890' }} />)

    click(buttonIn(document, '국세청 상태 확인'))
    await settle()
    expect(JSON.parse(calls('POST', '/api/admin/business-status')[0][1].body)).toEqual({ brn: '123-45-67890' })
    expect(result().className).toContain('brn-check__result--ok')
    expect(result().textContent).toBe('영업 중(계속사업자) — 국세청 조회 2026.12.03 10:15')

    type(input('shop-brn'), '1234567891')
    expect(result().textContent).toBe('번호를 바꿨습니다. 다시 확인해 주세요.')
    expect(result().className).not.toContain('--ok')

    routes['POST /api/admin/business-status'] = statusOf('UNAVAILABLE', { brn: '1234567891' })
    click(buttonIn(document, '국세청 상태 확인'))
    await settle()
    expect(result().className).toContain('brn-check__result--unknown')
    expect(result().textContent).toBe('확인하지 못했습니다. 직접 확인해 주세요.')
    expect(parentSubmit).not.toHaveBeenCalled()
  })

  it('시연용 예외는 꼬리표와 함께 따로 보인다', async () => {
    routes['POST /api/admin/business-status'] = statusOf('DEMO_EXCEPTION', { brn: '0000000001' })
    render(<Harness initial={{ brn: '0000000001' }} />)
    click(buttonIn(document, '국세청 상태 확인'))
    await settle()
    expect(result().className).toContain('brn-check__result--demo')
    expect(result().querySelector('.brn-check__tag').textContent).toBe('시연용 예외')
  })

  it('실패하면 안내만 하고 사람이 누를 때만 다시 부른다', async () => {
    routes['POST /api/admin/business-status'] = () => fail(500, 'INTERNAL_ERROR', '잠시 후 다시 시도해 주세요.')
    render(<Harness initial={{ brn: '1234567890' }} />)
    click(buttonIn(document, '국세청 상태 확인'))
    await settle()
    await settle()
    expect(document.body.textContent).toContain('상태를 확인하지 못했습니다.')
    expect(result()).toBeNull()
    expect(calls('POST', '/api/admin/business-status')).toHaveLength(1)
  })
})

describe('지적 보완 (PR 자가 점검)', () => {
  it('새 검색어가 실패하면 이전 검색어의 결과를 비운다(고를 수 없음)', async () => {
    routes['GET /api/admin/address-search'] = () => ok(page([addr(1)]))
    render(<Harness />)
    await openSearch()
    await search('차곡로')
    expect(dialog().querySelector('.address-search__item')).not.toBeNull()

    routes['GET /api/admin/address-search'] = () => fail(500, 'INTERNAL_ERROR', '잠시 후 다시 시도해 주세요.')
    await search('바른로')
    expect(dialog().textContent).toContain('주소를 검색하지 못했습니다.')
    expect(dialog().querySelector('.address-search__item')).toBeNull()
  })

  it('상태 확인 중에 번호를 바꾸면 늦게 온 결과를 바뀐 번호의 것으로 보이지 않는다', async () => {
    let release
    routes['POST /api/admin/business-status'] = () =>
      new Promise((resolve) => {
        release = () => resolve(ok({ brn: '1234567890', status: 'ACTIVE', closedDate: null, checkedAt: '2026-12-03T10:15:00' }))
      }).then((r) => r)
    render(<Harness initial={{ brn: '1234567890' }} />)
    click(buttonIn(document, '국세청 상태 확인'))
    await settle()

    type(input('shop-brn'), '1234567891')
    await act(async () => release())
    await settle()

    const result = document.querySelector('.brn-check__result')
    expect(result.textContent).toBe('번호를 바꿨습니다. 다시 확인해 주세요.')
    expect(result.className).not.toContain('--ok')
  })

  it('같은 번호를 다시 확인하는 동안에는 이전 결과 줄을 남기지 않는다 (PM 리뷰 #203 4)', async () => {
    routes['POST /api/admin/business-status'] = () =>
      ok({ brn: '1234567890', status: 'ACTIVE', closedDate: null, checkedAt: '2026-12-03T10:15:00' })
    render(<Harness initial={{ brn: '1234567890' }} />)
    click(buttonIn(document, '국세청 상태 확인'))
    await settle()
    expect(document.querySelector('.brn-check__result').className).toContain('--ok')

    let release
    routes['POST /api/admin/business-status'] = () =>
      new Promise((resolve) => {
        release = () => resolve(ok({ brn: '1234567890', status: 'CLOSED', closedDate: '2025-01-31', checkedAt: '2026-12-03T10:20:00' }))
      }).then((r) => r)
    click(buttonIn(document, '국세청 상태 확인'))
    await settle()
    expect(document.querySelector('.brn-check__result')).toBeNull()

    await act(async () => release())
    await settle()
    expect(document.querySelector('.brn-check__result').className).not.toContain('--ok')
  })

  it('정보 수정 모달(54) 안에서 연 주소 검색은 겹친 대화상자: Esc는 위만 닫고 54 저장 요청이 없다', async () => {
    const info = { shopId: 3, name: '새길카센터', phone: '02-0000-0003', brn: '1234567890', shopAddress: '서울시 새길구 새길로 1' }
    routes['GET /api/admin/shops/3'] = () => ok(info)
    routes['GET /api/admin/address-search'] = () => ok(page([addr(5)]))
    render(<ShopInfoEditDialog shop={{ shopId: 3, name: '새길카센터' }} onSaved={vi.fn()} onGone={vi.fn()} onClose={vi.fn()} />)
    await settle()

    click(buttonIn(document, '주소 검색'))
    await settle()
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(2)
    const top = Array.from(document.querySelectorAll('[role="dialog"]')).at(-1)
    type(top.querySelector('input[type="search"]'), '차곡로')
    click(buttonIn(top, '검색'))
    await settle()
    expect(calls('GET', '/api/admin/address-search')).toHaveLength(1)

    keyDown('Escape')
    await settle()
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
    expect(input(document.querySelector('[role="dialog"] input[type="text"]').id)).not.toBeNull()
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(0)
  })
})
