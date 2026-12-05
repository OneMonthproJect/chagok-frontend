// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import CustomerInfoCard from './CustomerInfoCard.jsx'

// P2-B2a (chagok-frontend#197): S-06 고객 정보 카드의 「최근 12개월 노쇼 n회」 (08 07 noShowCount).
// 1회 이상일 때만 사실만 보이고, 0이거나 필드가 없으면(이전 서버) 없다.

afterEach(cleanup)

const BASE = {
  customerId: 10, name: '오세훈', phone: '010-0000-0010', consent: true, status: 'ACTIVE',
  lastVisitDate: '2026-05-20', visitCount: 2, hasUpcomingCheck: false,
}

const metricsText = () => document.querySelector('.customer-info__metrics').textContent

describe('S-06 고객 정보 카드 노쇼 횟수 (P2-B2a)', () => {
  it('1회 이상이면 「최근 12개월 노쇼 n회」를 보이고 경고 꼬리표·강조 클래스는 없다', () => {
    render(<CustomerInfoCard customer={{ ...BASE, noShowCount: 3 }} />)
    expect(metricsText()).toContain('최근 12개월 노쇼 3회')
    expect(document.querySelector('.customer-info__metrics .customer-upcoming')).toBeNull()
  })

  it('0이면 보이지 않는다', () => {
    render(<CustomerInfoCard customer={{ ...BASE, noShowCount: 0 }} />)
    expect(metricsText()).not.toContain('노쇼')
  })

  it('필드가 없는 응답(이전 서버)은 0으로 보고 숨긴다', () => {
    render(<CustomerInfoCard customer={BASE} />)
    expect(metricsText()).not.toContain('노쇼')
  })
})
