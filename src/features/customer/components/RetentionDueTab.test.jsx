// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import RetentionDueTab from './RetentionDueTab.jsx'
import { RETENTION_EMPTY } from '../retentionFlow'

// S-09 보관 기간 경과 고객 탭 조립 (09 S-09·5장, 08 8.4 48·49, chagok-frontend#134 34-5-b). 실제 client.request를 가짜 fetch로 부른다.
// 값은 08 48 예시의 가상 고객이다. 목록·대화상자 부품 자체는 RetentionDueList·AnonymizeConfirmDialog 테스트(#149)가 본다.
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => json(200, { success: true, data, error: null })
const fail = (status, code, message = '오류') => json(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })
const A = { customerId: 22, name: '최예시', lastVisitDate: null, baseDate: '2020-11-30', vehicles: [] }
const B = { customerId: 21, name: '정예시', lastVisitDate: '2021-03-02', baseDate: '2021-03-02', vehicles: [{ vehicleId: 31, plateNumber: '77타0031' }] }
const pageOf = (items, extra = {}) => ok({ items, page: 0, size: 20, totalElements: items.length, totalPages: items.length ? 1 : 0, ...extra })
const LIST_URL = (page) => `GET /api/customers/retention-due?page=${page}&size=20`

const settle = async () => {
  for (let i = 0; i < 4; i += 1) await act(() => new Promise((r) => setTimeout(r, 0)))
}
const $ = (s) => document.querySelector(s)
const btn = (text, inDialog = false) =>
  Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text && Boolean(b.closest('[role="dialog"]')) === inDialog)
const calls = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`)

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

describe('RetentionDueTab', () => {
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

  it('[익명화] → 확인 대화상자, [돌아가기]면 요청 없음', async () => {
    await renderTab(pageOf([A]))
    click(btn('익명화'))
    await settle()
    expect($('[role="dialog"]')).not.toBeNull()
    click(btn('돌아가기', true))
    await settle()
    expect($('[role="dialog"]')).toBeNull()
    expect(calls()).toEqual([LIST_URL(0)])
  })

  it('확인하면 49 → 완료 안내 + 48 다시 읽기(그 고객이 빠짐)', async () => {
    await renderTab(pageOf([A, B]), ok({ customerId: 22, anonymizedAt: '2026-11-24T10:00:00' }), pageOf([B]))
    await confirmAnonymize()
    expect(calls()).toEqual([LIST_URL(0), 'POST /api/customers/22/anonymize', LIST_URL(0)])
    expect(document.body.textContent).toContain('최예시 고객 정보를 익명화했습니다.')
    expect(document.querySelectorAll('tbody tr')).toHaveLength(1)
  })

  it('409 RETENTION_NOT_REACHED는 안내 + 48 다시 읽기', async () => {
    await renderTab(pageOf([A]), fail(409, 'RETENTION_NOT_REACHED'), pageOf([]))
    await confirmAnonymize()
    expect(document.body.textContent).toContain('아직 보관 기간(5년)이 지나지 않은 고객입니다.')
    expect(calls()).toEqual([LIST_URL(0), 'POST /api/customers/22/anonymize', LIST_URL(0)])
  })

  it('응답 없음은 안내만 — 다시 보내거나 다시 읽지 않는다 (POL-125)', async () => {
    await renderTab(pageOf([A]))
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')))
    await confirmAnonymize()
    expect(document.body.textContent).toContain('익명화하지 못했을 수 있습니다.')
    expect(calls()).toEqual([LIST_URL(0), 'POST /api/customers/22/anonymize'])
  })

  it('48 실패는 안내 + 사람이 누르는 [다시 불러오기]', async () => {
    await renderTab(fail(500, 'INTERNAL_ERROR'), pageOf([A]))
    expect(document.body.textContent).toContain('보관 기간 경과 고객을 불러오지 못했습니다.')
    expect(calls()).toHaveLength(1)
    click(btn('다시 불러오기'))
    await settle()
    expect(document.querySelectorAll('tbody tr')).toHaveLength(1)
  })

  it('쪽이 둘 이상이면 [다음]으로 page=1을 부른다', async () => {
    await renderTab(pageOf([A], { totalElements: 21, totalPages: 2 }), pageOf([B], { page: 1, totalElements: 21, totalPages: 2 }))
    expect(btn('이전').disabled).toBe(true)
    click(btn('다음'))
    await settle()
    expect(calls()[1]).toBe(LIST_URL(1))
    expect(document.body.textContent).toContain('2 / 2')
  })
})
