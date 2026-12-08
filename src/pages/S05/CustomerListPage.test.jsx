// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import CustomerListPage from './CustomerListPage.jsx'

// S-05 (09 S-05·5장, FRONTEND_STRUCTURE 2장): 목록·건수, 검색어·쪽은 URL ?q=&page=, 검색 결과 없음 → 검색어를 채워 M-01,
// 조회 실패 → 사람이 누르는 다시 불러오기

let fetchMock
let location

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const listBody = (items, totalElements = items.length, page = 0) => ({
  success: true,
  data: { items, page, size: 10, totalElements, totalPages: Math.ceil(totalElements / 10) },
  error: null,
})

const KIM = { customerId: 1, name: '김민수', phone: '010-0000-0001', consent: true, vehicles: [{ vehicleId: 1, plateNumber: '12가0001' }] }
const OH = {
  customerId: 10,
  name: '오세훈',
  phone: '010-0000-0010',
  consent: false,
  vehicles: [
    { vehicleId: 10, plateNumber: '55차0010' },
    { vehicleId: 11, plateNumber: '66카0011' },
  ],
}

let navigate

function LocationProbe() {
  location = useLocation()
  navigate = useNavigate()
  return null
}

function renderPage(entry = '/customers') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <CustomerListPage />
      <LocationProbe />
    </MemoryRouter>,
  )
}

/** 대기 중인 Promise·상태 갱신을 끝까지 */
const settle = () => act(async () => {})

/** 검색 멈춤(0.3초) + URL 반영 + 응답까지 */
const waitSearch = () => act(() => new Promise((resolve) => setTimeout(resolve, 400)))

/** React 제어 입력에 사람이 친 것처럼 값 넣기 */
function typeInto(input, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

const typeSearch = (value) => typeInto(document.querySelector('input[type="search"]'), value)

const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)

describe('S-05 고객·차량 목록', () => {
  it('고객명·연락처·동의·차량번호들과 건수를 보인다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([OH, KIM]))))
    renderPage()
    await waitSearch()

    expect(fetchMock.mock.calls[0][0]).toBe('/api/customers?page=0&size=10')
    const rows = document.querySelectorAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0].textContent).toContain('오세훈')
    expect(rows[0].textContent).toContain('010-0000-0010')
    expect(rows[0].querySelector('.customer-consent').textContent).toBe('미동의')
    expect(rows[0].textContent).toContain('55차0010')
    expect(rows[0].textContent).toContain('66카0011')
    expect(rows[0].textContent).toContain('2대')
    expect(rows[1].querySelector('.customer-consent').textContent).toBe('동의')
    expect(rows[0].querySelector('button')).toBeNull()
    expect(document.body.textContent).toContain('등록 고객 2명')
    expect(document.body.textContent).toContain('2명 중 1–2')
  })

  it('줄을 누르면 S-06 — 고객명은 링크(키보드), 줄 어디를 눌러도 같은 곳, 지금 검색어·쪽을 state로 (#20)', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([OH, KIM], 41, 1))))
    renderPage('/customers?q=%EC%98%A4&page=2')
    await waitSearch()

    const rows = document.querySelectorAll('tbody tr')
    const nameLink = rows[0].querySelector('a')
    expect(nameLink.textContent).toBe('오세훈')
    expect(nameLink.getAttribute('href')).toBe('/customers/10')

    click(rows[1].querySelector('.customer-row__phone')) // 링크 밖(연락처 칸)을 눌러도 이동
    expect(location.pathname).toBe('/customers/1')
    expect(location.state).toEqual({ listSearch: '?q=%EC%98%A4&page=2' })
  })

  it('고객명 링크를 누르면 한 번만 이동한다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([OH]))))
    renderPage()
    await waitSearch()
    click(document.querySelector('tbody tr a'))
    expect(location.pathname).toBe('/customers/10')
    // 링크와 줄 클릭이 둘 다 이동하면 기록이 두 번 쌓여, 뒤로 한 번으로는 목록에 돌아오지 못한다
    act(() => navigate(-1))
    expect(location.pathname).toBe('/customers')
  })

  it('검색어는 멈춘 뒤 URL ?q= 로 옮기고, 결과가 없으면 검색어를 채워 M-01을 연다', async () => {
    fetchMock.mockImplementation((url) => Promise.resolve(jsonResponse(200, url.includes('q=') ? listBody([]) : listBody([KIM]))))
    renderPage()
    await waitSearch()
    typeSearch('홍길동')
    await waitSearch() // 0.3초 멈춤 → URL
    await waitSearch() // URL → 05 요청·응답

    expect(new URLSearchParams(location.search).get('q')).toBe('홍길동')
    expect(fetchMock.mock.calls.at(-1)[0]).toBe(`/api/customers?q=${encodeURIComponent('홍길동')}&page=0&size=10`)
    expect(document.body.textContent).toContain('검색 결과가 없습니다.')
    click(button('‘홍길동’로 신규 등록'))
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog.textContent).toContain('신규 고객·차량 등록')
    expect(dialog.querySelector('input[placeholder="예) 홍길동"]').value).toBe('홍길동')
  })

  it('URL의 q·page(1부터)로 시작한다 — 뒤로 와도 검색이 유지', async () => {
    // 서버처럼 요청한 쪽을 그대로 돌려준다(P2-E5부터 화면은 응답 page가 요청과 다르면 서버가 맞춘 쪽으로 본다)
    fetchMock.mockImplementation((url) =>
      Promise.resolve(jsonResponse(200, listBody([KIM], 41, Number(new URL(url, 'http://x').searchParams.get('page'))))))
    renderPage('/customers?q=%EA%B9%80&page=2')
    await waitSearch()
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/customers?q=${encodeURIComponent('김')}&page=1&size=10`)
    expect(document.querySelector('input[type="search"]').value).toBe('김')

    click(button('3'))
    await waitSearch()
    expect(new URLSearchParams(location.search).get('page')).toBe('3')
    expect(fetchMock.mock.calls.at(-1)[0]).toBe(`/api/customers?q=${encodeURIComponent('김')}&page=2&size=10`)
  })

  it('주소의 쪽이 범위를 넘으면 마지막 쪽으로 옮기고 그 쪽을 다시 부른다 — 고객이 있는데 빈 목록·등록 안내가 남지 않는다 (F6)', async () => {
    fetchMock.mockImplementation((url) => {
      const p = Number(new URL(url, 'http://x').searchParams.get('page'))
      return Promise.resolve(jsonResponse(200, p >= 3 ? listBody([], 25, p) : listBody([KIM], 25, p)))   // 25명 = 3쪽(0·1·2)
    })
    renderPage('/customers?page=999')
    await waitSearch()
    await waitSearch()
    expect(fetchMock.mock.calls[0][0]).toBe('/api/customers?page=998&size=10')
    expect(new URLSearchParams(location.search).get('page')).toBe('3')
    expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/customers?page=2&size=10')
    expect(document.body.textContent).toContain('김민수')

    // 고객이 1쪽뿐이면 ?page를 빼고 첫 쪽으로
    cleanup()
    fetchMock.mockReset()
    fetchMock.mockImplementation((url) => {
      const p = Number(new URL(url, 'http://x').searchParams.get('page'))
      return Promise.resolve(jsonResponse(200, p >= 1 ? listBody([], 3, p) : listBody([KIM], 3, 0)))
    })
    renderPage('/customers?page=4')
    await waitSearch()
    await waitSearch()
    expect(location.search).toBe('')
    expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/customers?page=0&size=10')
  })

  it('검색 중 메뉴로 /customers 를 다시 열면 검색창도 비고 전체 목록 (#122)', async () => {
    fetchMock.mockImplementation((url) => Promise.resolve(jsonResponse(200, url.includes('q=') ? listBody([]) : listBody([KIM, OH]))))
    renderPage('/customers?q=abc')
    await waitSearch()
    expect(document.querySelector('input[type="search"]').value).toBe('abc')

    // 사이드바 NavLink(to="/customers")와 같은 이동 — 같은 라우트라 화면은 다시 마운트되지 않는다
    act(() => navigate('/customers'))
    await waitSearch()

    expect(document.querySelector('input[type="search"]').value).toBe('')
    expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/customers?page=0&size=10')
    expect(document.querySelector('.s05__count').textContent).toBe('등록 고객 2명')
    expect(location.search).toBe('') // 비운 검색창이 옛 검색어를 URL로 되돌리지 않는다
  })

  it('뒤로 가기로 이전 검색 주소에 오면 검색창도 그 검색어 (#122)', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([KIM]))))
    renderPage('/customers?q=%EA%B9%80')
    await waitSearch()
    act(() => navigate('/customers?q=%EC%98%A4'))
    await waitSearch()
    expect(document.querySelector('input[type="search"]').value).toBe('오')

    const calls = fetchMock.mock.calls.length
    act(() => navigate(-1))
    await waitSearch()
    expect(document.querySelector('input[type="search"]').value).toBe('김')
    // 30초 안에 같은 조건으로 돌아오면 서버 상태 캐시에서 바로 보인다 — 다시 부르지 않는다 (개선가이드 프론트_2 06, shared/api/queryClient)
    expect(fetchMock.mock.calls.length).toBe(calls)
    expect(document.querySelector('.s05__count').textContent).toContain('1명')
  })

  it('입력이 멈춰 URL로 옮긴 뒤에도 사람이 친 값(끝 공백·더 친 글자)은 그대로 둔다 (#122)', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([KIM]))))
    renderPage()
    await waitSearch()
    typeSearch('김 ')
    await waitSearch() // 0.3초 멈춤 → URL q=김
    expect(new URLSearchParams(location.search).get('q')).toBe('김')
    expect(document.querySelector('input[type="search"]').value).toBe('김 ')
    typeSearch('김 민')
    expect(document.querySelector('input[type="search"]').value).toBe('김 민')
    await waitSearch()
    await waitSearch()
    expect(new URLSearchParams(location.search).get('q')).toBe('김 민')
    expect(document.querySelector('input[type="search"]').value).toBe('김 민')
  })

  it('M-01 같은 연락처 기존 고객 → "이 고객에 차량 추가": M-01을 닫고 S-06으로, 차량 추가를 연 채 (09 M-01 ①, #21)', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([OH]))))
    renderPage('/customers?q=%EC%98%A4')
    await waitSearch()
    click(button('+ 신규 고객·차량 등록'))
    await settle() // Button은 두 번 눌림을 막으려고 onClick을 한 틱 뒤에 부른다
    const phone = document.querySelector('[role="dialog"] input[placeholder="010-0000-0000"]')
    typeInto(phone, '010-0000-0010')
    act(() => phone.dispatchEvent(new FocusEvent('focusout', { bubbles: true })))
    await waitSearch()

    expect(document.body.textContent).toContain('이미 있는 고객이면 고르세요')
    expect(button('차량 보기')).toBeUndefined() // 목록에서는 차량 추가만 연결(09 M-01)
    click(button('이 고객에 차량 추가'))
    await settle()
    expect(location.pathname).toBe('/customers/10')
    expect(location.state).toEqual({ listSearch: '?q=%EC%98%A4', openAddVehicle: true })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('M-01 같은 연락처 기존 고객 → "기존 고객 수정": M-01을 닫고 S-06으로, 고객 수정을 연 채 (09 M-01 ③, #32)', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([OH]))))
    renderPage('/customers?q=%EC%98%A4')
    await waitSearch()
    click(button('+ 신규 고객·차량 등록'))
    await settle()
    const phone = document.querySelector('[role="dialog"] input[placeholder="010-0000-0000"]')
    typeInto(phone, '010-0000-0010')
    act(() => phone.dispatchEvent(new FocusEvent('focusout', { bubbles: true })))
    await waitSearch()

    click(button('기존 고객 수정'))
    await settle()
    expect(location.pathname).toBe('/customers/10')
    expect(location.state).toEqual({ listSearch: '?q=%EC%98%A4', openEdit: true })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('연락처는 05가 준 값 그대로 — 서버가 가린 값을 다시 가리거나 풀지 않는다 (08 0.5, F-CUS-07)', async () => {
    const masked = { ...KIM, phone: '010-****-0001' }
    const seoul = { ...OH, phone: '02-***-4567' }
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([masked, seoul]))))
    renderPage()
    await waitSearch()
    const text = document.querySelector('.s05__card').textContent
    expect(text).toContain('010-****-0001')
    expect(text).toContain('02-***-4567')
  })

  it('등록된 고객이 없으면 "등록된 고객이 없습니다."', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([]))))
    renderPage()
    await waitSearch()
    expect(document.body.textContent).toContain('등록된 고객이 없습니다.')
  })

  it('조회 실패: "불러오지 못했습니다." — 자동으로 다시 부르지 않고 사람이 누를 때만', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([KIM]))))
    renderPage()
    await waitSearch()
    expect(document.body.textContent).toContain('불러오지 못했습니다.')
    await waitSearch()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    click(button('다시 불러오기'))
    await waitSearch()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(document.querySelectorAll('tbody tr')).toHaveLength(1)
  })

  it('(A5 FE-2) 다른 쪽을 부르다 실패하면 보이던 쪽의 목록·건수·쪽 번호는 둔 채 오류를 안내하고, 「다시 불러오기」로 그 쪽을 부른다 (09 0장)', async () => {
    let failNext = false
    fetchMock.mockImplementation((url) => {
      if (failNext) {
        failNext = false
        return Promise.reject(new TypeError('Failed to fetch'))
      }
      return Promise.resolve(jsonResponse(200, listBody([KIM], 45, Number(new URL(url, 'http://x').searchParams.get('page')))))
    })
    renderPage('/customers')
    await waitSearch()
    const countBefore = document.querySelector('.s05__count').textContent
    failNext = true
    click(button('2'))
    await waitSearch()

    expect(document.body.textContent).toContain('불러오지 못했습니다.')
    expect(document.querySelectorAll('.customer-table tbody tr')).toHaveLength(1) // 1쪽 목록 그대로
    expect(document.querySelector('.s05__count')?.textContent).toBe(countBefore)
    expect(button('2')).toBeTruthy() // 쪽 번호도 그대로
    expect(fetchMock).toHaveBeenCalledTimes(2) // 자동 재전송 없음(POL-125)

    // 다시 불러오는 동안에도 표를 Skeleton으로 바꾸지 않는다
    let release
    fetchMock.mockImplementationOnce((url) => new Promise((resolve) => {
      release = () => resolve(jsonResponse(200, listBody([KIM], 45, Number(new URL(url, 'http://x').searchParams.get('page')))))
    }))
    click(button('다시 불러오기'))
    await settle()
    expect(document.querySelectorAll('.customer-table tbody tr')).toHaveLength(1)
    await act(async () => { release() })
    await waitSearch()
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(new URL(fetchMock.mock.calls[2][0], 'http://x').searchParams.get('page')).toBe('1')
    expect(document.body.textContent).not.toContain('불러오지 못했습니다.')
  })

  it('(A5 FE-2) 실패한 쪽 번호를 다시 누르면 그 쪽을 다시 부른다(주소가 같아도, 사람이 누를 때만)', async () => {
    let failNext = false
    fetchMock.mockImplementation((url) => {
      if (failNext) {
        failNext = false
        return Promise.reject(new TypeError('Failed to fetch'))
      }
      return Promise.resolve(jsonResponse(200, listBody([KIM], 45, Number(new URL(url, 'http://x').searchParams.get('page')))))
    })
    renderPage('/customers')
    await waitSearch()
    failNext = true
    click(button('2'))
    await waitSearch()
    expect(document.body.textContent).toContain('불러오지 못했습니다.')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    click(button('2'))
    await waitSearch()
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(new URL(fetchMock.mock.calls[2][0], 'http://x').searchParams.get('page')).toBe('1')
    expect(document.body.textContent).not.toContain('불러오지 못했습니다.')
  })

  // ---------------------------------------------------------------- P2-E5 정렬·표시 개수 (chagok-frontend#224)

  function choose(label, value) {
    const select = Array.from(document.querySelectorAll('label')).find((l) => l.textContent.includes(label)).querySelector('select')
    act(() => {
      select.value = value
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }

  it('(P2-E5) 정렬을 바꾸면 URL ?sort=와 05 sort로 다시 부르고 1쪽부터, 기본(최근 등록순)으로 돌리면 URL에서 뺀다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([KIM], 41, 0))))
    renderPage('/customers?page=3')
    await waitSearch()
    choose('정렬', 'lastVisitDate,desc')
    await waitSearch()
    expect(new URLSearchParams(location.search).get('sort')).toBe('lastVisitDate,desc')
    expect(new URLSearchParams(location.search).get('page')).toBeNull()
    expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/customers?page=0&size=10&sort=lastVisitDate%2Cdesc')

    const before = fetchMock.mock.calls.length
    choose('정렬', 'createdAt,desc')
    await waitSearch()
    expect(new URLSearchParams(location.search).get('sort')).toBeNull()
    // 기본 정렬 1쪽은 처음(3쪽 주소가 마지막 쪽으로 옮겨질 때)에 이미 받은 조건이면 캐시에서, 아니면 서버에서 — 어느 쪽이든
    // 기본으로 돌린 뒤의 요청에는 sort가 없고, 서버에서 받았다면 그 주소는 sort 없는 1쪽이다
    const after = fetchMock.mock.calls.slice(before).map((c) => c[0])
    expect(after.filter((url) => url.includes('sort='))).toEqual([])
    after.forEach((url) => expect(url).toBe('/api/customers?page=0&size=10'))
    expect(fetchMock.mock.calls.map((c) => c[0])).toContain('/api/customers?page=0&size=10')
  })

  it('(P2-E5) 표시 개수 20·50: URL ?size=와 05 size, URL에 없는 값(30)이면 기본 10', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([KIM], 41, 0))))
    renderPage('/customers?size=30&sort=name,asc')
    await waitSearch()
    expect(fetchMock.mock.calls[0][0]).toBe('/api/customers?page=0&size=10&sort=name%2Casc')
    choose('표시 개수', '50')
    await waitSearch()
    expect(new URLSearchParams(location.search).get('size')).toBe('50')
    expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/customers?page=0&size=50&sort=name%2Casc')
  })

  it('(P2-E5) 줄 → S-06으로 넘기는 목록 주소에 정렬·개수가 들어 있어 돌아와도 그대로', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([KIM], 1, 0))))
    renderPage('/customers?sort=name,asc&size=20')
    await waitSearch()
    click(document.querySelector('a[href="/customers/1"]'))
    await settle()
    expect(location.pathname).toBe('/customers/1')
    expect(location.state.listSearch).toBe('?sort=name,asc&size=20')
  })

  it('(P2-E5) 서버가 범위 밖 쪽을 마지막 쪽으로 맞춰 주면 URL 쪽도 그 쪽으로', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, listBody([KIM], 25, 2)))) // 25명 = 3쪽, 서버가 2쪽으로
    renderPage('/customers?page=9')
    await waitSearch()
    expect(fetchMock.mock.calls[0][0]).toBe('/api/customers?page=8&size=10')
    expect(new URLSearchParams(location.search).get('page')).toBe('3')
    expect(document.body.textContent).toContain('김민수')
  })

  it('(P2-E5) 검색 중 건수는 「전체 N명 중 … 검색 결과 M명」(totalAll)', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse(200, { success: true, data: { items: [KIM], page: 0, size: 10, totalElements: 1, totalPages: 1, totalAll: 30 }, error: null })))
    renderPage('/customers?q=%EA%B9%80')
    await waitSearch()
    expect(document.querySelector('.s05__count').textContent).toBe('전체 30명 중 ‘김’ 검색 결과 1명')
  })

  it('(P2-E5) 정상 쪽 이동(1→2→3쪽, 응답이 늦게 와도)에는 URL 쪽을 고치지 않는다', async () => {
    const pending = []
    fetchMock.mockImplementation((url) => new Promise((resolve) => {
      pending.push(() => resolve(jsonResponse(200, listBody([KIM], 45, Number(new URL(url, 'http://x').searchParams.get('page'))))))
    }))
    renderPage('/customers')
    await settle()
    pending.shift()()
    await settle()
    click(button('2'))
    await settle()
    expect(new URLSearchParams(location.search).get('page')).toBe('2') // 2쪽 응답이 오기 전(이전 data는 0쪽)
    pending.shift()()
    await settle()
    click(button('3'))
    await settle()
    pending.shift()()
    await settle()
    expect(new URLSearchParams(location.search).get('page')).toBe('3')
    expect(fetchMock.mock.calls.map(([u]) => new URL(u, 'http://x').searchParams.get('page'))).toEqual(['0', '1', '2'])
  })

  const SONATA = {
    vehicleId: 10, plateNumber: '55차0010', model: '쏘나타', modelYear: 2018, latestMileage: 97000, active: false,
    customerId: 10, customerName: '오세훈', customerStatus: 'ACTIVE', phone: '010-****-0010', lastVisitDate: '2026-05-01', visitCount: 3, nextDueDate: null,
  }
  const vehicleBody = (items, totalElements = items.length, page = 0, totalAll = totalElements) => ({
    success: true,
    data: { items, page, size: 10, totalElements, totalPages: Math.ceil(totalElements / 10), totalAll },
    error: null,
  })

  it('(P2-E5) 「차량」 보기: URL ?view=vehicles, 차량 목록 API를 부르고 05는 부르지 않는다. 정렬·쪽은 처음으로, 검색어·비활성 포함은 그대로', async () => {
    fetchMock.mockImplementation((url) =>
      Promise.resolve(jsonResponse(200, url.startsWith('/api/vehicles') ? vehicleBody([SONATA], 1, 0, 11) : listBody([KIM], 1, 0))))
    renderPage('/customers?q=%EC%98%A4&sort=name,asc&page=2&includeInactive=true')
    await waitSearch()
    const before = fetchMock.mock.calls.length
    click(button('차량'))
    await waitSearch()
    const params = new URLSearchParams(location.search)
    expect(params.get('view')).toBe('vehicles')
    expect(params.get('sort')).toBeNull()
    expect(params.get('page')).toBeNull()
    expect(params.get('q')).toBe('오')
    expect(params.get('includeInactive')).toBe('true')
    const after = fetchMock.mock.calls.slice(before).map(([u]) => u)
    expect(after).toEqual([`/api/vehicles?q=${encodeURIComponent('오')}&page=0&size=10&includeInactive=true`])
    expect(button('차량').getAttribute('aria-pressed')).toBe('true')
    expect(document.querySelector('.s05__count').textContent).toBe('전체 11대 중 ‘오’ 검색 결과 1대')
    const text = document.body.textContent
    for (const value of ['55차0010', '쏘나타', '2018', '97,000km', '오세훈', '010-****-0010', '2026.05.01', '3회', '비활성']) {
      expect(text).toContain(value)
    }
    expect(text).not.toContain('2026-05-01') // FE2-11: 날짜는 고객 보기와 같은 「2026.05.01」
  })

  it('(P2-E5) 「차량」 보기 정렬은 차량 정렬 값, 차량번호 → S-07(목록 주소를 listSearch로), 「고객」으로 돌아오면 view가 빠진다', async () => {
    fetchMock.mockImplementation((url) =>
      Promise.resolve(jsonResponse(200, url.startsWith('/api/vehicles') ? vehicleBody([SONATA]) : listBody([KIM]))))
    renderPage('/customers?view=vehicles&sort=name,asc')
    await waitSearch()
    // 고객 정렬 값(name)은 차량 보기에서 모르는 값 → 기본(보내지 않음)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/vehicles?page=0&size=10')
    choose('정렬', 'nextDueDate,asc')
    await waitSearch()
    expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/vehicles?page=0&size=10&sort=nextDueDate%2Casc')

    click(document.querySelector('a[href="/vehicles/10"]'))
    await settle()
    expect(location.pathname).toBe('/vehicles/10')
    expect(location.state.listSearch).toBe('?view=vehicles&sort=nextDueDate%2Casc')
  })

  it('(P2-E5) 「차량」 보기 「비활성」 꼬리표: 차량이 비활성이거나 고객이 비활성(04 F-CUS-10)이면 붙고, 방문이 없으면 「—」 + 읽기용 「방문 기록 없음」', async () => {
    const ofInactiveCustomer = { ...SONATA, vehicleId: 11, plateNumber: '66카0011', active: true, customerStatus: 'INACTIVE' }
    const activeNoVisit = { ...SONATA, vehicleId: 12, plateNumber: '77타0012', active: true, lastVisitDate: null, visitCount: 0 }
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, vehicleBody([SONATA, ofInactiveCustomer, activeNoVisit]))))
    renderPage('/customers?view=vehicles&includeInactive=true')
    await waitSearch()
    const rows = [...document.querySelectorAll('.vehicle-table tbody tr')]
    expect(rows.map((r) => r.querySelector('.customer-inactive')?.textContent ?? null)).toEqual(['비활성', '비활성', null])
    const visitCell = rows[2].children[6]
    expect(visitCell.querySelector('[aria-hidden="true"]').textContent).toBe('—')
    expect(visitCell.querySelector('.visually-hidden').textContent).toBe('방문 기록 없음')
    expect(rows[2].children[7].textContent).toBe('0회')
  })

  it('(P2-E5) 「차량」 보기 조회 실패: 「불러오지 못했습니다.」 — 자동으로 다시 부르지 않고 「다시 불러오기」를 누를 때만(POL-125)', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, vehicleBody([SONATA]))))
    renderPage('/customers?view=vehicles')
    await waitSearch()
    expect(document.body.textContent).toContain('불러오지 못했습니다.')
    await waitSearch()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    click(button('다시 불러오기'))
    await waitSearch()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/vehicles?page=0&size=10')
    expect(document.querySelectorAll('.vehicle-table tbody tr')).toHaveLength(1)
  })

  it('(A5 FE-2) 「차량」 보기도 다른 쪽을 부르다 실패하면 보이던 쪽의 목록·건수·쪽 번호를 둔 채 안내한다', async () => {
    let failNext = false
    fetchMock.mockImplementation((url) => {
      if (failNext) {
        failNext = false
        return Promise.reject(new TypeError('Failed to fetch'))
      }
      return Promise.resolve(jsonResponse(200, vehicleBody([SONATA], 45, Number(new URL(url, 'http://x').searchParams.get('page')))))
    })
    renderPage('/customers?view=vehicles')
    await waitSearch()
    const countBefore = document.querySelector('.s05__count').textContent
    failNext = true
    click(button('2'))
    await waitSearch()

    expect(document.body.textContent).toContain('불러오지 못했습니다.')
    expect(document.querySelectorAll('.vehicle-table tbody tr')).toHaveLength(1)
    expect(document.querySelector('.s05__count')?.textContent).toBe(countBefore)
    expect(button('2')).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('(P2-E5) 「차량」 보기에서 「고객」을 누르면 view·sort가 빠지고 05를 다시 부른다, 차량이 없으면 「등록된 차량이 없습니다.」', async () => {
    fetchMock.mockImplementation((url) =>
      Promise.resolve(jsonResponse(200, url.startsWith('/api/vehicles') ? vehicleBody([]) : listBody([KIM]))))
    renderPage('/customers?view=vehicles&sort=plateNumber,asc')
    await waitSearch()
    expect(document.body.textContent).toContain('등록된 차량이 없습니다.')
    click(button('고객'))
    await waitSearch()
    expect(location.search).toBe('')
    expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/customers?page=0&size=10')
    expect(document.body.textContent).toContain('김민수')
  })
})
