// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import MessageDraftDialog from './MessageDraftDialog.jsx'

// FE2-1 (M4 통합검증 2회차, 방어 코드 Low): 문자 초안(08 28)의 늦은 응답.
// 화면 경로로는 재현되지 않았다(13_FE2-1 재현 시도 로그) — 대화상자가 열린 채 customerId가 바뀌거나, 닫은 뒤 응답이 오는 경우를 직접 만든다.
// 기대: 지금 고객의 응답만 보이고, 이전 고객의 전체 번호·본문은 어느 순간에도 그리지 않는다.

let pending
const draftOf = (customerId, phone) => ({ customerId, phone, text: `${customerId}번 고객 초안` })
const respond = (data) => new Response(JSON.stringify({ success: true, data, error: null }), { status: 200, headers: { 'Content-Type': 'application/json' } })
const settle = () => act(() => new Promise((r) => setTimeout(r, 0)))

beforeEach(() => {
  pending = {}
  vi.stubGlobal('fetch', vi.fn((path) => {
    const id = Number(path.match(/targets\/(\d+)\//)[1])
    return new Promise((resolve) => { pending[id] = () => resolve(respond(draftOf(id, `010-0000-000${id}`))) })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('문자 초안 늦은 응답 (FE2-1)', () => {
  it('A 응답이 늦게 와도 B로 바뀐 대화상자에는 B 번호만', async () => {
    const view = render(<MessageDraftDialog customerId={1} customerName="고객A" onClose={() => {}} />)
    await settle()
    view.rerender(<MessageDraftDialog customerId={2} customerName="고객B" onClose={() => {}} />)
    await settle()
    expect(document.body.textContent).not.toContain('010-0000-0001')
    await act(async () => { pending[1]() })
    await settle()
    expect(document.body.textContent).not.toContain('010-0000-0001')
    expect(document.body.textContent).toContain('문자 초안을 불러오는 중')
    await act(async () => { pending[2]() })
    await settle()
    expect(document.body.textContent).toContain('010-0000-0002')
    expect(document.body.textContent).not.toContain('010-0000-0001')
  })

  it('B 응답이 먼저 오고 A가 나중에 와도 B를 덮지 않는다(반복 전환)', async () => {
    const view = render(<MessageDraftDialog customerId={1} customerName="고객A" onClose={() => {}} />)
    await settle()
    view.rerender(<MessageDraftDialog customerId={2} customerName="고객B" onClose={() => {}} />)
    await settle()
    view.rerender(<MessageDraftDialog customerId={1} customerName="고객A" onClose={() => {}} />)
    await settle()
    view.rerender(<MessageDraftDialog customerId={2} customerName="고객B" onClose={() => {}} />)
    await settle()
    await act(async () => { pending[2]() })
    await settle()
    await act(async () => { pending[1]() })
    await settle()
    expect(document.body.textContent).toContain('010-0000-0002')
    expect(document.body.textContent).not.toContain('010-0000-0001')
  })

  it('닫은 뒤 온 응답은 반영하지 않는다(언마운트 뒤 상태 변경 없음)', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const view = render(<MessageDraftDialog customerId={1} customerName="고객A" onClose={() => {}} />)
    await settle()
    view.unmount()
    await act(async () => { pending[1]() })
    await settle()
    expect(document.body.textContent).not.toContain('010-0000-0001')
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
  })
})
