// @vitest-environment jsdom
import { act } from 'react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import CustomerListPage from './CustomerListPage.jsx'

// S-05 「비활성 포함」 (P1 #134, 09 S-05, 08 05 includeInactive, F-CUS-10): 기본 제외, 켜면 includeInactive=true로 1쪽부터,
// URL에 남아 S-06에서 돌아와도 유지, 비활성 고객 줄에 「비활성」 꼬리표, S-06 삭제 뒤 완료 안내 한 번

let fetchMock
let location

beforeEach(() => {
  fetchMock = vi.fn(() =>
    Promise.resolve(
      new Response(
        JSON.stringify({ success: true, data: { items: [KIM, PARK], page: 0, size: 20, totalElements: 2, totalPages: 1 }, error: null }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    ),
  )
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const metrics = { lastVisitDate: null, visitCount: 0, hasUpcomingCheck: false }
const KIM = { customerId: 1, name: '김민수', phone: '010-****-0001', consent: true, vehicles: [], status: 'ACTIVE', ...metrics }
const PARK = { customerId: 2, name: '이영희', phone: '010-****-0002', consent: true, vehicles: [], status: 'INACTIVE', ...metrics }

function LocationProbe() {
  location = useLocation()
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

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const toggle = () => Array.from(document.querySelectorAll('label')).find((l) => l.textContent.includes('비활성 포함')).querySelector('input')
const urls = () => fetchMock.mock.calls.map(([url]) => url)

describe('S-05 비활성 포함 (P1 #134)', () => {
  it('기본은 끔 — includeInactive를 보내지 않는다', async () => {
    renderPage()
    await settle()
    expect(toggle().checked).toBe(false)
    expect(urls()).toEqual(['/api/customers?page=0&size=10'])
  })

  it('켜면 includeInactive=true로 1쪽부터 다시 부르고 URL에 남긴다, 끄면 뺀다', async () => {
    renderPage('/customers?q=%EA%B9%80&page=2')
    await settle()
    click(toggle())
    await settle()
    expect(urls().at(-1)).toBe(`/api/customers?q=${encodeURIComponent('김')}&page=0&size=10&includeInactive=true`)
    expect(new URLSearchParams(location.search).get('includeInactive')).toBe('true')
    expect(new URLSearchParams(location.search).get('page')).toBeNull()
    click(toggle())
    await settle()
    // 끈 조건(비활성 제외 1쪽)을 30초 안에 이미 받았으면 서버 상태 캐시에서 바로, 아니면 서버에서 (개선가이드 프론트_2 06)
    expect(urls()).toContain(`/api/customers?q=${encodeURIComponent('김')}&page=0&size=10`)
    expect(location.search).toBe(`?q=${encodeURIComponent('김')}`)
  })

  it('URL에 includeInactive=true가 있으면(S-06에서 돌아옴) 켠 채 시작, 비활성 고객 줄에만 「비활성」', async () => {
    renderPage('/customers?includeInactive=true')
    await settle()
    expect(toggle().checked).toBe(true)
    expect(urls()).toEqual(['/api/customers?page=0&size=10&includeInactive=true'])
    const rows = Array.from(document.querySelectorAll('tbody tr'))
    expect(rows.map((row) => row.querySelector('.customer-inactive')?.textContent ?? null)).toEqual([null, '비활성'])
  })

  it('S-06에서 삭제하고 오면 완료 안내를 한 번 보이고 화면 상태에서 지운다', async () => {
    renderPage({ pathname: '/customers', search: '?q=%EA%B9%80', state: { lifecycleNotice: '고객을 삭제했습니다.' } })
    await settle()
    expect(document.body.textContent).toContain('고객을 삭제했습니다.')
    expect(location.state).toBeNull()
    expect(location.search).toBe('?q=%EA%B9%80')
  })
})
