// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import { validateCustomRange } from '../statsPeriod'
import CustomerStatsCard from './CustomerStatsCard.jsx'

// 홈 「고객 집계」 카드 (09 S-02 P1, F-STAT-01, 08 30, chagok-frontend#116)
// 서버 숫자 그대로, 기간 전환 때 from·to, 직접 선택은 기간 팝업 [적용하기] 때만 요청(P2-E6 #225), 실패 안내·수동 다시 시도(자동 재요청 없음)

const TODAY = '2026-11-30'
let fetchMock

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => json(200, { success: true, data, error: null })
const fail = (status, code) => json(status, { success: false, data: null, error: { code, message: '오류', fieldErrors: [], details: null } })

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  fetchMock = vi.fn(() => Promise.resolve(ok({ newCustomers: 3, returningCustomers: 5 })))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const statsCalls = () => fetchMock.mock.calls.map(([url]) => url).filter((u) => u.startsWith('/api/stats/customers?'))
const numbers = () => Array.from(document.querySelectorAll('.stats-card__number')).map((n) => n.textContent)
function type(input, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const dateInputs = () => Array.from(document.querySelectorAll('input[type="date"]'))

describe('CustomerStatsCard', () => {
  it('처음에는 이번 달(1일~말일)로 한 번 부르고, 서버 숫자를 그대로 보인다', async () => {
    render(<CustomerStatsCard today={TODAY} />)
    await settle()
    expect(statsCalls()).toEqual(['/api/stats/customers?from=2026-11-01&to=2026-11-30'])
    expect(numbers()).toEqual(['신규 등록 고객3명', '재방문 고객5명'])
    expect(document.body.textContent).toContain('2026. 11. 1. ~ 2026. 11. 30.')
    expect(button('이번 달').getAttribute('aria-pressed')).toBe('true')
  })

  it('0명도 숫자 0으로 보인다(빈 상태 문구로 바꾸지 않음)', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(ok({ newCustomers: 0, returningCustomers: 0 })))
    render(<CustomerStatsCard today={TODAY} />)
    await settle()
    expect(numbers()).toEqual(['신규 등록 고객0명', '재방문 고객0명'])
  })

  it('요청 중에는 숫자 대신 「–」와 aria-busy', async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}))
    render(<CustomerStatsCard today={TODAY} />)
    await settle()
    expect(numbers()).toEqual(['신규 등록 고객–명', '재방문 고객–명'])
    expect(document.querySelector('.stats-card__numbers').getAttribute('aria-busy')).toBe('true')
  })

  it('지난달을 누르면 지난달 1일~말일로 다시 부른다', async () => {
    render(<CustomerStatsCard today={TODAY} />)
    await settle()
    click(button('지난달'))
    await settle()
    expect(statsCalls().at(-1)).toBe('/api/stats/customers?from=2026-10-01&to=2026-10-31')
    expect(button('지난달').getAttribute('aria-pressed')).toBe('true')
  })

  it('지난달은 해를 넘긴다 (1월 → 전년 12월)', async () => {
    render(<CustomerStatsCard today="2027-01-15" />)
    await settle()
    click(button('지난달'))
    await settle()
    expect(statsCalls().at(-1)).toBe('/api/stats/customers?from=2026-12-01&to=2026-12-31')
  })

  const popup = () => document.querySelector('.range-pop')
  const key = (k) => act(() => { popup().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })) })

  it('직접 선택: 팝업은 카드 밖(body) 독립 레이어, 누르기만 해서는 부르지 않고 [적용하기] 때만 고른 기간으로 부른다', async () => {
    render(<CustomerStatsCard today={TODAY} />)
    await settle()
    click(button('직접 선택'))
    await settle()
    expect(popup()).not.toBeNull()
    expect(document.querySelector('.stats-card').contains(popup())).toBe(false) // 카드 높이·위치를 바꾸지 않음(#225)
    expect(document.querySelector('.stats-card input')).toBeNull()
    expect(statsCalls()).toHaveLength(1)
    const [from, to] = dateInputs()
    expect(from.value).toBe('2026-11-01') // 지금 보는 기간에서 시작
    type(from, '2026-01-01')
    type(to, '2026-06-30')
    await settle()
    expect(statsCalls()).toHaveLength(1) // 입력 중에는 부르지 않음
    expect(document.querySelector('.stats-card__sub').textContent).toContain('2026. 11. 1.') // 적용 전 기간 그대로
    click(button('적용하기'))
    await settle()
    expect(statsCalls().at(-1)).toBe('/api/stats/customers?from=2026-01-01&to=2026-06-30')
    expect(document.body.textContent).toContain('2026. 1. 1. ~ 2026. 6. 30.')
    expect(popup()).toBeNull()
    expect(button('직접 선택').getAttribute('aria-pressed')).toBe('true')
  })

  it('직접 선택: [취소]·Esc·닫기(×)는 고른 값을 버리고 기간·요청이 그대로', async () => {
    render(<CustomerStatsCard today={TODAY} />)
    await settle()
    for (const closeBy of [() => click(button('취소')), () => key('Escape'), () => click(document.querySelector('.range-pop__close'))]) {
      click(button('직접 선택'))
      type(dateInputs()[0], '2026-02-01')
      closeBy()
      await settle()
      expect(popup()).toBeNull()
      expect(statsCalls()).toHaveLength(1)
      expect(document.querySelector('.stats-card__sub').textContent).toBe('2026. 11. 1. ~ 2026. 11. 30.')
      expect(button('이번 달').getAttribute('aria-pressed')).toBe('true')
    }
    click(button('직접 선택'))
    expect(dateInputs()[0].value).toBe('2026-11-01') // 다시 열면 버린 값이 아니라 지금 기간
  })

  it('직접 선택: 빠른 선택 최근 3개월 → 적용하면 오늘까지 3개월', async () => {
    render(<CustomerStatsCard today={TODAY} />)
    await settle()
    click(button('직접 선택'))
    click(button('최근 3개월'))
    expect(button('최근 3개월').getAttribute('aria-pressed')).toBe('true')
    click(button('적용하기'))
    await settle()
    expect(statsCalls().at(-1)).toBe('/api/stats/customers?from=2026-08-31&to=2026-11-30')
  })

  it('직접 선택: 팝업에서 지난달을 적용하면 [지난달] 탭이 눌린 것으로', async () => {
    render(<CustomerStatsCard today={TODAY} />)
    await settle()
    click(button('직접 선택'))
    click(Array.from(document.querySelectorAll('.range-pop button')).find((b) => b.textContent.trim() === '지난달'))
    click(button('적용하기'))
    await settle()
    expect(statsCalls().at(-1)).toBe('/api/stats/customers?from=2026-10-01&to=2026-10-31')
    expect(Array.from(document.querySelectorAll('.stats-card__presets button')).find((b) => b.textContent === '지난달').getAttribute('aria-pressed')).toBe('true')
  })

  it('직접 선택: 시작일이 종료일보다 늦으면 시작일 칸 오류(서버 30과 같은 칸), 요청하지 않음, 입력하면 오류가 지워진다', async () => {
    render(<CustomerStatsCard today={TODAY} />)
    await settle()
    click(button('직접 선택'))
    const [from, to] = dateInputs()
    type(from, '2026-07-01')
    type(to, '2026-06-30')
    click(button('적용하기'))
    await settle()
    expect(statsCalls()).toHaveLength(1)
    expect(popup()).not.toBeNull()
    expect(from.getAttribute('aria-invalid')).toBe('true')
    const describedBy = from.getAttribute('aria-describedby')
    expect(document.getElementById(describedBy).textContent).toContain('시작일은 종료일보다 늦을 수 없습니다.')
    expect(from.value).toBe('2026-07-01') // 입력값 유지
    type(from, '2026-06-01')
    expect(from.getAttribute('aria-invalid')).toBeNull()
  })

  it('실패하면 안내 + [다시 시도], 자동으로 다시 부르지 않는다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(fail(500, 'INTERNAL_ERROR')))
    render(<CustomerStatsCard today={TODAY} />)
    await settle()
    expect(document.body.textContent).toContain('고객 집계를 불러오지 못했습니다.')
    expect(statsCalls()).toHaveLength(1)
    await settle()
    expect(statsCalls()).toHaveLength(1)
    fetchMock.mockImplementation(() => Promise.resolve(ok({ newCustomers: 1, returningCustomers: 2 })))
    click(button('다시 시도'))
    await settle()
    expect(statsCalls()).toHaveLength(2)
    expect(numbers()).toEqual(['신규 등록 고객1명', '재방문 고객2명'])
  })

  it('기간을 빠르게 바꾸면 늦게 온 이전 기간 응답은 버린다', async () => {
    let resolveFirst
    fetchMock
      .mockImplementationOnce(() => new Promise((r) => { resolveFirst = r }))
      .mockImplementation(() => Promise.resolve(ok({ newCustomers: 7, returningCustomers: 8 })))
    render(<CustomerStatsCard today={TODAY} />)
    click(button('지난달'))
    await settle()
    resolveFirst(ok({ newCustomers: 99, returningCustomers: 99 }))
    await settle()
    expect(numbers()).toEqual(['신규 등록 고객7명', '재방문 고객8명'])
  })
})

describe('validateCustomRange', () => {
  it('빈 칸·잘못된 날짜·역순', () => {
    expect(validateCustomRange('', '2026-11-30')).toEqual({ from: '필수 입력입니다.' })
    expect(validateCustomRange('2026-11-01', '2026-02-30')).toEqual({ to: '필수 입력입니다.' })
    expect(validateCustomRange('2026-12-01', '2026-11-30')).toEqual({ from: '시작일은 종료일보다 늦을 수 없습니다.' })
    expect(validateCustomRange('2026-11-30', '2026-11-30')).toEqual({})
  })
})

// 레이아웃 회귀 (#225 「카드 높이·위치 불변」, FE#228 리뷰 1): 숫자 두 칸은 2열 grid(dl 기본 여백 없음).
// Vitest는 CSS를 처리하지 않아 node:fs로 규칙이 남아 있는지 본다(colorTokens.test.js와 같은 방법)
describe('CustomerStatsCard.css', () => {
  it('.stats-card__numbers 규칙(margin 0 · 2열 grid · gap 12px)이 있다', () => {
    const css = readFileSync(join(process.cwd(), 'src/features/home/components/CustomerStatsCard.css'), 'utf8') // jsdom 환경이라 import.meta.url 대신 레포 루트 기준
    const rule = css.match(/\.stats-card__numbers\s*\{([^}]*)\}/)
    expect(rule).not.toBeNull()
    const body = rule[1].replace(/\s+/g, ' ')
    expect(body).toContain('margin: 0;')
    expect(body).toContain('display: grid;')
    expect(body).toContain('grid-template-columns: repeat(2, minmax(0, 1fr));')
    expect(body).toContain('gap: 12px;')
  })
})
