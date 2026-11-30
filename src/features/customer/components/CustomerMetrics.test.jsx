// @vitest-environment jsdom
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import CustomerResultList from './CustomerResultList.jsx'
import CustomerInfoCard from './CustomerInfoCard.jsx'

// chagok-frontend#119 (F-CUS-09): S-05 줄 지표 3종, S-06 상단 지표 요약. 08 05·07 값을 그대로 보인다.
// hasUpcomingCheck가 false면 꼬리표가 없고, 차량의 도래·임박 수로 화면이 다시 판정하지 않는다.

afterEach(cleanup)

const VISITED = {
  customerId: 10, name: '오세훈', phone: '010-****-0010', consent: true,
  vehicles: [{ vehicleId: 10, plateNumber: '55차0010' }],
  lastVisitDate: '2026-05-20', visitCount: 2, hasUpcomingCheck: true,
}
const NEVER = {
  customerId: 5, name: '박지민', phone: '010-****-0005', consent: false,
  vehicles: [{ vehicleId: 5, plateNumber: '12가0005' }],
  lastVisitDate: null, visitCount: 0, hasUpcomingCheck: false,
}

function renderList(items) {
  render(
    <MemoryRouter>
      <CustomerResultList
        search={{ status: 'ok', query: '', error: null, reload: () => {}, data: { items, page: 0, size: 10, totalElements: items.length, totalPages: 1 } }}
      />
    </MemoryRouter>,
  )
}

const rowOf = (name) => [...document.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes(name))
const cells = (tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent.trim())

describe('S-05 목록 줄 지표 (#119)', () => {
  it('머리글에 최근 방문·방문 횟수·점검 예정 칸이 있다', () => {
    renderList([VISITED])
    const heads = [...document.querySelectorAll('thead th')].map((th) => th.textContent)
    expect(heads).toEqual(['고객명', '연락처', '안내 수신', '최근 방문', '방문 횟수', '점검 예정', '차량'])
  })

  it('서버 값 그대로: 2026.05.20 · 2회 · 점검 예정', () => {
    renderList([VISITED])
    const [, , last, count, upcoming] = cells(rowOf('오세훈'))
    expect(last).toBe('2026.05.20')
    expect(count).toBe('2회')
    expect(upcoming).toBe('점검 예정')
  })

  it('방문 0회: 「—」 · 0회 · 꼬리표 없음', () => {
    renderList([NEVER])
    const [, , last, count, upcoming] = cells(rowOf('박지민'))
    expect(last).toBe('—')
    expect(count).toBe('0회')
    expect(upcoming).toBe('')
    expect(rowOf('박지민').querySelector('.customer-upcoming')).toBeNull()
  })
})

describe('S-06 상단 지표 요약 (#119)', () => {
  it('최근 방문·방문 횟수·점검 예정 꼬리표를 서버 값 그대로', () => {
    render(<CustomerInfoCard customer={{ ...VISITED, phone: '010-0000-0010', version: 0, vehicles: [] }} />)
    const metrics = document.querySelector('[aria-label="고객 지표"]')
    expect(metrics.textContent).toContain('최근 방문2026.05.20')
    expect(metrics.textContent).toContain('방문 횟수2회')
    expect(metrics.querySelector('.customer-upcoming').textContent).toBe('점검 예정')
  })

  it('방문이 없으면 「방문 기록 없음」·0회, 꼬리표 없음 — 차량 도래·임박 수로 다시 판정하지 않는다', () => {
    render(
      <CustomerInfoCard
        customer={{ ...NEVER, phone: '010-0000-0005', version: 0, vehicles: [{ vehicleId: 5, plateNumber: '12가0005', model: '모닝', modelYear: null, latestMileage: null, dueCount: 1, soonCount: 0 }] }}
      />,
    )
    const metrics = document.querySelector('[aria-label="고객 지표"]')
    expect(metrics.textContent).toContain('방문 기록 없음')
    expect(metrics.textContent).toContain('0회')
    expect(metrics.querySelector('.customer-upcoming')).toBeNull()
  })
})
