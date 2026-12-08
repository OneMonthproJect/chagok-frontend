// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import VehiclePicker from './VehiclePicker.jsx'

// VehiclePicker (M-02·S-08이 pages에서 끼움): 검색어 없으면 최근 2대, 차량 단위 선택지, 선택 표시, onRegister가 없으면 등록 버튼 없음

let fetchMock

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const jsonResponse = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
const listBody = (items) => ({ success: true, data: { items, page: 0, size: 20, totalElements: items.length, totalPages: 1 }, error: null })

const ITEMS = [
  {
    customerId: 10,
    name: '오세훈',
    phone: '010-0000-0010',
    consent: true,
    vehicles: [
      { vehicleId: 10, plateNumber: '55차0010' },
      { vehicleId: 11, plateNumber: '66카0011' },
    ],
  },
  { customerId: 9, name: '장미래', phone: '010-0000-0009', consent: false, vehicles: [{ vehicleId: 9, plateNumber: '44자0009' }] },
  { customerId: 12, name: '차없음', phone: '010-0000-0012', consent: true, vehicles: [] },
]

const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, 400)))
const options = () => Array.from(document.querySelectorAll('[role="option"]'))
const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)

function typeSearch(value) {
  const input = document.querySelector('input[type="search"]')
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('VehiclePicker', () => {
  it('검색어가 없으면 최근 2대, 고르면 onChange(차량·고객)', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(listBody(ITEMS))))
    const onChange = vi.fn()
    render(<VehiclePicker value={null} onChange={onChange} />)
    await wait()
    expect(options().map((o) => o.querySelector('.license-plate').textContent)).toEqual(['55차0010', '66카0011'])
    click(options()[1])
    expect(onChange).toHaveBeenCalledWith({ vehicleId: 11, plateNumber: '66카0011', customerId: 10, customerName: '오세훈', phone: '010-0000-0010' })
  })

  it('검색하면 차량 단위로 모두, 고른 차량은 "선택됨", 차량 없는 고객은 빠진다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(listBody(ITEMS))))
    render(<VehiclePicker value={9} onChange={() => {}} />)
    typeSearch('0')
    await wait()
    expect(options()).toHaveLength(3)
    const selected = options().find((o) => o.getAttribute('aria-selected') === 'true')
    expect(selected.textContent).toContain('44자0009')
    expect(selected.textContent).toContain('선택됨')
  })

  it('검색 결과 없음 문구, onRegister가 없으면 등록 버튼도 없다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(listBody([]))))
    render(<VehiclePicker value={null} onChange={() => {}} />)
    typeSearch('홍길동')
    await wait()
    expect(document.body.textContent).toContain('검색 결과가 없습니다.')
    expect(button('+ 신규 고객·차량 등록')).toBeUndefined()
  })

  it('onRegister가 있으면 검색어를 넘긴다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(listBody([]))))
    const onRegister = vi.fn()
    render(<VehiclePicker value={null} onChange={() => {}} onRegister={onRegister} />)
    typeSearch(' 12가3456 ')
    await wait()
    click(button('+ 신규 고객·차량 등록'))
    await act(async () => {})
    expect(onRegister).toHaveBeenCalledWith('12가3456')
  })

  // chagok-frontend#252: featured(M-02만) — 빈 검색이면 「재점검 추천 차량」, 없거나 실패면 「최근 등록 차량」
  const FEATURED = [
    { vehicleId: 21, plateNumber: '12가0021', customerId: 3, customerName: '김민수', phone: '010-****-0003', note: '엔진오일 외 1 · 도래 · 다음 정비일 2026.11.14' },
    { vehicleId: 22, plateNumber: '34나0022', customerId: 4, customerName: '박서준', phone: '010-****-0004', note: '배터리 · 임박 · 다음 정비일 2026.12.14' },
  ]
  const plates = () => options().map((o) => o.querySelector('.license-plate').textContent)
  const heading = () => document.querySelector('.vehicle-picker__heading')?.textContent ?? null

  it('추천이 있으면 제목 「재점검 추천 차량」과 추천 2대(대표 항목 글자), 고르면 note 없이 5칸만 넘긴다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(listBody(ITEMS))))
    const onChange = vi.fn()
    render(<VehiclePicker value={null} onChange={onChange} featured={{ status: 'ready', options: FEATURED }} />)
    await wait()
    expect(heading()).toBe('재점검 추천 차량')
    expect(plates()).toEqual(['12가0021', '34나0022'])
    expect(options()[0].textContent).toContain('엔진오일 외 1 · 도래 · 다음 정비일 2026.11.14')
    expect(options()[0].textContent).toContain('010-****-0003')
    click(options()[1])
    expect(onChange).toHaveBeenCalledWith({ vehicleId: 22, plateNumber: '34나0022', customerId: 4, customerName: '박서준', phone: '010-****-0004' })
  })

  it('검색하면 검색 결과(제목 없음), 검색어를 지우면 같은 추천으로 돌아온다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(listBody(ITEMS))))
    render(<VehiclePicker value={null} onChange={() => {}} featured={{ status: 'ready', options: FEATURED }} />)
    typeSearch('0')
    await wait()
    expect(heading()).toBeNull()
    expect(options()).toHaveLength(3)
    typeSearch('')
    await wait()
    expect(heading()).toBe('재점검 추천 차량')
    expect(plates()).toEqual(['12가0021', '34나0022'])
  })

  it('추천 0대·추천 실패면 「최근 등록 차량」 2대로 대신한다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(listBody(ITEMS))))
    render(<VehiclePicker value={null} onChange={() => {}} featured={{ status: 'ready', options: [] }} />)
    await wait()
    expect(heading()).toBe('최근 등록 차량')
    expect(plates()).toEqual(['55차0010', '66카0011'])
    cleanup()
    render(<VehiclePicker value={null} onChange={() => {}} featured={{ status: 'error', options: [] }} />)
    await wait()
    expect(heading()).toBe('최근 등록 차량')
    expect(plates()).toEqual(['55차0010', '66카0011'])
  })

  it('추천을 불러오는 동안은 최근 등록을 먼저 보이지 않는다(목록이 바뀌어 잘못 누르지 않게)', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(listBody(ITEMS))))
    render(<VehiclePicker value={null} onChange={() => {}} featured={{ status: 'loading', options: [] }} />)
    await wait()
    expect(heading()).toBeNull()
    expect(options()).toHaveLength(0)
    expect(document.querySelector('[role="listbox"]').getAttribute('aria-busy')).toBe('true')
  })

  it('추천을 보이는 동안 최근 등록(15) 조회가 실패해도 오류 대신 추천을 그대로 보인다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ success: false, data: null, error: { code: 'INTERNAL_ERROR', message: 'x' } }), { status: 500, headers: { 'Content-Type': 'application/json' } })))
    render(<VehiclePicker value={null} onChange={() => {}} featured={{ status: 'ready', options: FEATURED }} />)
    await wait()
    expect(heading()).toBe('재점검 추천 차량')
    expect(plates()).toEqual(['12가0021', '34나0022'])
  })

  it('추천을 보이다가 검색어를 넣고 검색이 실패하면 추천 대신 오류 안내 (A5 FE-2 수정이 M-02에 번지지 않게)', async () => {
    let fail = false
    fetchMock.mockImplementation(() => (fail
      ? Promise.reject(new TypeError('Failed to fetch'))
      : Promise.resolve(jsonResponse(listBody(ITEMS)))))
    render(<VehiclePicker value={null} onChange={() => {}} featured={{ status: 'ready', options: FEATURED }} />)
    await wait()
    expect(heading()).toBe('재점검 추천 차량')
    fail = true
    typeSearch('12가')
    await wait()
    expect(document.body.textContent).toContain('불러오지 못했습니다.')
    expect(heading()).toBeNull()
  })

  it('featured를 넘기지 않으면(S-08) 예전처럼 제목 없이 최근 2대', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(listBody(ITEMS))))
    render(<VehiclePicker value={null} onChange={() => {}} />)
    await wait()
    expect(heading()).toBeNull()
    expect(plates()).toEqual(['55차0010', '66카0011'])
  })
})
