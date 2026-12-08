// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import ReservationFormModal from './ReservationFormModal.jsx'

// P2-E2 3단계: 「예약함」 연락에서 연 M-02는 16 요청에 contactLogId를 싣는다(없으면 보내지 않음)

let fetchMock
const ok = (data) => Promise.resolve(new Response(JSON.stringify({ success: true, data, error: null }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-03T00:10:00Z'))
  fetchMock = vi.fn((url) => (url === '/api/staff/assignees'
    ? ok({ items: [{ staffId: 1, name: '박사장', role: 'OWNER', colorIndex: 0 }] })
    : ok({ reservationId: 9, status: 'RESERVED', reservedAt: '2026-12-04T10:00:00', vehicleId: 4, version: 0 })))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
const settle = () => act(async () => {})
const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const VEHICLE = { vehicleId: 4, plateNumber: '78라0004', customerId: 4, customerName: '최지은', phone: '010-0000-0004' }
const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST').map(([, init]) => JSON.parse(init.body))

describe('M-02 연락 연결 (16 contactLogId)', () => {
  it.each([[77, 77], [null, undefined]])('contactLogId=%s → 요청 contactLogId=%s', async (given, sent) => {
    render(<ReservationFormModal mode="create" initialDate="2026-12-04" initialVehicle={VEHICLE} items={[]} login={{ staffId: 1, role: 'OWNER' }}
      contactLogId={given} onSaved={vi.fn()} onClose={vi.fn()} onOpenExisting={vi.fn()} />)
    await settle()
    click(button('10:00'))
    click(button('등록'))
    await settle()
    expect(posts()).toHaveLength(1)
    expect(posts()[0].contactLogId).toBe(sent)
  })
})

describe('M-02 연락 연결 400', () => {
  it('400 contactLogId면 서버 문구를 보이고, 「연락 연결 없이 등록하기」 뒤 저장은 contactLogId 없이 보낸다', async () => {
    let first = true
    fetchMock.mockImplementation((url) => {
      if (url === '/api/staff/assignees') return ok({ items: [{ staffId: 1, name: '박사장', role: 'OWNER', colorIndex: 0 }] })
      if (first) {
        first = false
        return Promise.resolve(new Response(JSON.stringify({ success: false, data: null, error: { code: 'INVALID_INPUT', message: '입력값을 확인해 주세요.',
          fieldErrors: [{ field: 'contactLogId', reason: '이미 다른 예약과 연결된 연락 기록입니다.' }], details: null } }), { status: 400, headers: { 'Content-Type': 'application/json' } }))
      }
      return ok({ reservationId: 9, status: 'RESERVED', reservedAt: '2026-12-04T10:00:00', vehicleId: 4, version: 0 })
    })
    render(<ReservationFormModal mode="create" initialDate="2026-12-04" initialVehicle={VEHICLE} items={[]} login={{ staffId: 1, role: 'OWNER' }}
      contactLogId={77} onSaved={vi.fn()} onClose={vi.fn()} onOpenExisting={vi.fn()} />)
    await settle()
    click(button('10:00'))
    click(button('등록'))
    await settle()
    expect(document.body.textContent).toContain('이미 다른 예약과 연결된 연락 기록입니다.')
    // FE2-8: 버튼 한 번으로 연결 없이 저장한다(09 S-04 「사람이 누르면 연결 없이 다시 저장」) — [등록]을 또 누르지 않아도 된다
    click(button('연락 연결 없이 등록하기'))
    await settle()
    expect(posts()).toHaveLength(2)
    expect(posts()[1].contactLogId).toBeUndefined()
  })
})
