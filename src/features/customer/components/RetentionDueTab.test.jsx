// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import RetentionDueTab from './RetentionDueTab.jsx'
import { ANONYMIZE_BLOCKED_TITLE, ANONYMIZE_DONE, RELOADED_NOTE, RETENTION_EMPTY } from '../retentionFlow'

// S-09 보관 기간 경과 고객 탭 조립 (09 S-09·5장, 08 8.4 48·49, chagok-frontend#134 34-5-b, #166 PM 리뷰). 실제 client.request를 가짜 fetch로 부른다.
// 값은 08 48 예시의 가상 고객이다. 목록·대화상자 부품 자체는 RetentionDueList·AnonymizeConfirmDialog 테스트가 본다.
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => json(200, { success: true, data, error: null })
const fail = (status, code, message = '서버 문구') => json(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })
const A = { customerId: 22, name: '최예시', lastVisitDate: null, baseDate: '2020-11-30', vehicles: [] }
const B = { customerId: 21, name: '정예시', lastVisitDate: '2021-03-02', baseDate: '2021-03-02', vehicles: [{ vehicleId: 31, plateNumber: '77타0031' }] }
const pageOf = (items, extra = {}) => ok({ items, page: 0, size: 10, totalElements: items.length, totalPages: items.length ? 1 : 0, ...extra })
const LIST_URL = (page) => `GET /api/customers/retention-due?page=${page}&size=10` // 한 쪽 10개 (P1-보완 chagok-docs#317)
const POST_22 = 'POST /api/customers/22/anonymize'

const settle = async () => {
  for (let i = 0; i < 5; i += 1) await act(() => new Promise((r) => setTimeout(r, 0)))
}
const $ = (s) => document.querySelector(s)
const btn = (text, inDialog = false) =>
  Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text && Boolean(b.closest('[role="dialog"]')) === inDialog)
const calls = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`)
const dialogText = () => $('[role="dialog"]')?.textContent ?? ''

let fetchMock
let queue
beforeEach(() => {
  queue = []
  fetchMock = vi.fn(() => Promise.resolve(queue.shift() ?? pageOf([])))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function renderTab(...responses) {
  queue.push(...responses)
  render(<RetentionDueTab />)
  await settle()
}

async function confirmAnonymize() {
  click(btn('익명화'))
  await settle()
  click(btn('익명화', true))
  await settle()
}

describe('RetentionDueTab — 목록', () => {
  it('48(page 0·size 20)을 불러 이름·마지막 방문일·기준일을 보인다', async () => {
    await renderTab(pageOf([A, B]))
    expect(calls()).toEqual([LIST_URL(0)])
    const rows = Array.from(document.querySelectorAll('tbody tr')).map((r) => r.textContent)
    expect(rows[0]).toContain('최예시')
    expect(rows[0]).toContain('방문 없음')
    expect(rows[1]).toContain('2021.03.02')
  })

  it('빈 목록은 09 5장 문구', async () => {
    await renderTab(pageOf([]))
    expect(document.body.textContent).toContain(RETENTION_EMPTY)
  })

  it('48 실패는 안내 + 사람이 누르는 [다시 불러오기]', async () => {
    await renderTab(fail(500, 'INTERNAL_ERROR'), pageOf([A]))
    expect(document.body.textContent).toContain('보관 기간 경과 고객을 불러오지 못했습니다.')
    expect(calls()).toHaveLength(1)
    click(btn('다시 불러오기'))
    await settle()
    expect(document.querySelectorAll('tbody tr')).toHaveLength(1)
  })

  it('쪽이 둘 이상이면 쪽 번호(공통 Pagination) — [다음 쪽]으로 page=1을 부르고 범위 글을 보인다', async () => {
    await renderTab(pageOf([A], { totalElements: 11, totalPages: 2 }), pageOf([B], { page: 1, totalElements: 11, totalPages: 2 }))
    expect(btn('이전 쪽').getAttribute('aria-disabled')).toBe('true')
    expect(document.querySelector('.pager__range').textContent).toBe('11명 중 1–1')
    click(btn('다음 쪽'))
    await settle()
    expect(calls()[1]).toBe(LIST_URL(1))
    expect(btn('2').getAttribute('aria-current')).toBe('page')
    expect(document.querySelector('.pager__range').textContent).toBe('11명 중 11–11')
  })

  it('마지막 쪽의 마지막 고객을 익명화해 쪽 수가 줄면 마지막 쪽으로 옮긴다 (#166 PM 리뷰)', async () => {
    await renderTab(
      pageOf([B], { totalElements: 11, totalPages: 2 }),
      pageOf([A], { page: 1, totalElements: 11, totalPages: 2 }),
      ok({ customerId: 22, anonymizedAt: '2026-11-24T10:00:00' }),
      pageOf([], { page: 1, totalElements: 10, totalPages: 1 }),
      pageOf([B], { totalElements: 10, totalPages: 1 }),
    )
    click(btn('다음 쪽'))
    await settle()
    await confirmAnonymize()
    await settle()
    expect(calls()).toEqual([LIST_URL(0), LIST_URL(1), POST_22, LIST_URL(1), LIST_URL(0)])
    expect(document.querySelectorAll('tbody tr')).toHaveLength(1)
  })
})

describe('RetentionDueTab — 익명화 (49)', () => {
  it('[익명화] → 확인 대화상자(연락 기록 메모 줄 포함), [돌아가기]면 요청 없음', async () => {
    await renderTab(pageOf([A]))
    click(btn('익명화'))
    await settle()
    expect(dialogText()).toContain('연락 기록 메모도 지워집니다')
    click(btn('돌아가기', true))
    await settle()
    expect($('[role="dialog"]')).toBeNull()
    expect(calls()).toEqual([LIST_URL(0)])
  })

  it('성공하면 닫고 이름 없는 완료 안내 + 48 다시 읽기(그 고객이 빠짐)', async () => {
    await renderTab(pageOf([A, B]), ok({ customerId: 22, anonymizedAt: '2026-11-24T10:00:00' }), pageOf([B]))
    await confirmAnonymize()
    expect(calls()).toEqual([LIST_URL(0), POST_22, LIST_URL(0)])
    expect($('[role="dialog"]')).toBeNull()
    expect(document.body.textContent).toContain(ANONYMIZE_DONE)
    expect(document.body.textContent).not.toContain('최예시 고객')
    expect(document.querySelectorAll('tbody tr')).toHaveLength(1)
  })

  it.each([
    ['RETENTION_NOT_REACHED', '보관 기간이 지나지 않았습니다.'],
    ['HAS_ACTIVE_RESERVATION', '유효한 예약이 있어 처리할 수 없습니다.'],
    ['INVALID_STATUS_TRANSITION', '지금 상태에서는 할 수 없는 변경입니다.'],
  ])('409 %s: 대화상자 안에 짧은 제목 + 서버 문구 + 「다시 불러옵니다」, [익명화] 없음, 48 다시 읽기', async (code, message) => {
    await renderTab(pageOf([A]), fail(409, code, message), pageOf([A]))
    await confirmAnonymize()
    expect(dialogText()).toContain(ANONYMIZE_BLOCKED_TITLE)
    expect(dialogText()).toContain(message)
    expect(dialogText()).toContain(RELOADED_NOTE)
    expect(btn('익명화', true)).toBeUndefined()
    expect(btn('돌아가기', true).disabled).toBe(false)
    expect(calls()).toEqual([LIST_URL(0), POST_22, LIST_URL(0)])
  })

  it('404는 서버 문구만(짧은 제목 없음), [익명화] 없음, 48 다시 읽기', async () => {
    await renderTab(pageOf([A]), fail(404, 'NOT_FOUND', '찾을 수 없습니다.'), pageOf([]))
    await confirmAnonymize()
    expect(dialogText()).toContain('찾을 수 없습니다.')
    expect(dialogText()).not.toContain(ANONYMIZE_BLOCKED_TITLE)
    expect(btn('익명화', true)).toBeUndefined()
    expect(calls()).toEqual([LIST_URL(0), POST_22, LIST_URL(0)])
  })

  it('응답 없음은 대화상자를 닫지 않고 안내만 — 다시 보내거나 다시 읽지 않는다 (POL-125)', async () => {
    await renderTab(pageOf([A]))
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')))
    await confirmAnonymize()
    expect(dialogText()).toContain('익명화하지 못했을 수 있습니다.')
    expect(btn('익명화', true).disabled).toBe(false)
    expect(calls()).toEqual([LIST_URL(0), POST_22])
  })

  it('[익명화]를 두 번 눌러도 49 요청은 한 번 (POL-120)', async () => {
    let resolve
    await renderTab(pageOf([A]))
    fetchMock.mockImplementationOnce(() => new Promise((r) => { resolve = r }))
    click(btn('익명화'))
    await settle()
    const confirm = btn('익명화', true)
    click(confirm)
    click(confirm)
    await settle()
    expect(calls().filter((c) => c.startsWith('POST'))).toHaveLength(1)
    queue.push(pageOf([]))
    resolve(ok({ customerId: 22, anonymizedAt: '2026-11-24T10:00:00' }))
    await settle()
  })
})

describe('RetentionDueTab — 검색·정렬·선정 기준 (P2-E5, chagok-frontend#224)', () => {
  const CRITERIA = { retentionYears: 5, basis: 'LAST_VISIT_OR_REGISTERED' }
  const typeSearch = (value) => {
    const input = document.querySelector('input[type="search"]')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    act(() => {
      setter.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)))
  const chooseSort = (value) => {
    const select = document.querySelector('select')
    act(() => {
      select.value = value
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }

  it('목록 위에 선정 기준(서버 criteria 그대로)·건수, 모르는 basis면 설명하지 않는다(08 8.4)', async () => {
    await renderTab(pageOf([A, B], { criteria: CRITERIA, totalAll: 2 }))
    expect($('[aria-label="선정 기준"]').textContent).toContain('기준일 = 마지막 방문일(방문이 없으면 등록일). 기준일부터 5년이 지난 고객')
    expect(document.body.textContent).toContain('보관 기간이 지난 고객 2명')
    cleanup()
    await renderTab(pageOf([A], { criteria: { retentionYears: 5, basis: 'OTHER' }, totalAll: 1 }))
    expect($('[aria-label="선정 기준"]')).toBeNull()
  })

  it('검색어는 0.3초 멈춘 뒤 q로, 1쪽부터. 결과 없음은 「검색 결과가 없습니다.」(데이터 없음과 다름), 건수는 전체 중 검색 결과', async () => {
    await renderTab(pageOf([A, B], { totalAll: 2 }))
    queue.push(pageOf([], { totalAll: 2 }))
    typeSearch('없는')
    await wait(400)
    await settle()
    expect(calls().at(-1)).toBe(`GET /api/customers/retention-due?page=0&size=10&q=${encodeURIComponent('없는')}`)
    expect(document.body.textContent).toContain('검색 결과가 없습니다.')
    expect(document.body.textContent).not.toContain(RETENTION_EMPTY)
    expect(document.body.textContent).toContain('전체 2명 중 검색 결과 0명')
  })

  it('정렬을 바꾸면 sort로 다시 부르고, 기본(오래 지난 순)은 보내지 않는다', async () => {
    await renderTab(pageOf([A, B]))
    chooseSort('name,asc')
    await settle()
    expect(calls().at(-1)).toBe('GET /api/customers/retention-due?page=0&size=10&sort=name%2Casc')
    chooseSort('baseDate,asc')
    await settle()
    expect(calls().at(-1)).toBe(LIST_URL(0))
  })

  it('서버가 범위 밖 쪽을 마지막 쪽으로 맞춰 주면 그 쪽으로 보이고 쪽 번호도 맞는다', async () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ ...A, customerId: 100 + i, name: `고객${i}` }))
    await renderTab(ok({ items: many, page: 0, size: 10, totalElements: 15, totalPages: 2 }))
    const shrunk = ok({ items: [B], page: 0, size: 10, totalElements: 1, totalPages: 1 })
    queue.push(shrunk, ok({ items: [B], page: 0, size: 10, totalElements: 1, totalPages: 1 })) // 2쪽 요청 → 줄어 1쪽으로 맞춤, 그 쪽을 다시 읽음
    click(btn('2'))
    await settle()
    expect(calls().slice(-2)).toEqual([LIST_URL(1), LIST_URL(0)])
    expect(document.body.textContent).toContain('정예시')
    expect(btn('2')).toBeUndefined() // 한 쪽만 남아 2쪽 번호가 없다
  })
})

