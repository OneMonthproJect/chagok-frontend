// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, keyDown, render } from '@/shared/lib/domTest'
import { anonymizeCustomer } from '../api'
import AnonymizeConfirmDialog from './AnonymizeConfirmDialog.jsx'

// 익명화 확인 대화상자 (#134 34-5-b). 09 S-09 확인 대화상자, 05 POL-43(되돌릴 수 없음)·POL-120(두 번 눌러도 요청 한 번)·POL-125(자동 재전송 없음).
// 마지막 묶음은 fetch만 대역으로 바꾸고 client.ts의 실제 해석을 거쳐 08 49 요청이 한 번만 가는지 본다.

const TARGET = { name: '가상고객', baseDate: '2021-03-02' }

let onClose

beforeEach(() => {
  onClose = vi.fn()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const button = (label) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent === label)
const confirmButton = () => document.querySelector('.button--danger')

async function settle(fn) {
  await act(async () => {
    fn?.()
    await Promise.resolve()
  })
}

describe('AnonymizeConfirmDialog', () => {
  it('대상(이름 · 기준일), 바뀌는 것·남는 것, 되돌릴 수 없음을 보이고 처음 초점은 [돌아가기]', () => {
    render(<AnonymizeConfirmDialog target={TARGET} onConfirm={vi.fn()} onClose={onClose} />)
    const text = document.body.textContent
    expect(text).toContain('이 고객 정보를 익명화할까요?')
    expect(text).toContain('가상고객')
    expect(text).toContain('기준일 2021.03.02')
    expect(text).toContain('(삭제된 고객)')
    expect(text).toContain('정비 이력·예약은 그대로 남습니다.')
    expect(text).toContain('익명화는 되돌릴 수 없습니다.')
    expect(document.activeElement).toBe(button('돌아가기'))
    // 초점이 [돌아가기]에 있어도 화면 낭독기가 경고를 읽도록 대화상자 설명으로 연결한다
    const dialog = document.querySelector('[role="dialog"], [role="alertdialog"]')
    expect(document.getElementById(dialog.getAttribute('aria-describedby')).textContent).toBe('익명화는 되돌릴 수 없습니다.')
  })

  it('[돌아가기]는 닫기만 하고 익명화하지 않는다', async () => {
    const onConfirm = vi.fn()
    render(<AnonymizeConfirmDialog target={TARGET} onConfirm={onConfirm} onClose={onClose} />)
    click(button('돌아가기'))
    await settle()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('처리 중에는 두 버튼이 잠기고 Esc·두 번째 누름이 무시되며, 성공({ ok: true })이면 한 번 닫힌다 (POL-120)', async () => {
    const pending = deferred()
    const onConfirm = vi.fn(() => pending.promise)
    render(<AnonymizeConfirmDialog target={TARGET} onConfirm={onConfirm} onClose={onClose} />)

    const confirm = confirmButton()
    click(confirm)
    click(confirm)
    await settle() // Button은 잠금(submitGuard) 뒤 다음 마이크로태스크에서 onClick을 부른다
    keyDown('Escape')
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(confirm.disabled).toBe(true)
    expect(confirm.textContent).toContain('처리 중…')
    expect(button('돌아가기').disabled).toBe(true)
    expect(onClose).not.toHaveBeenCalled()

    await settle(() => pending.resolve({ ok: true }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('409·404(final)는 닫지 않고 안내 + 「목록을 다시 불러왔습니다.」, [익명화]를 빼고 [돌아가기]만 (#166 PM 리뷰)', async () => {
    const onConfirm = vi.fn(() => Promise.resolve({ ok: false, final: true, reloaded: true, notice: { tone: 'warn', title: '익명화할 수 없습니다.', error: { message: '보관 5년이 지나지 않았습니다.' } } }))
    render(<AnonymizeConfirmDialog target={TARGET} onConfirm={onConfirm} onClose={onClose} />)
    click(confirmButton())
    await settle()
    await settle()
    expect(onClose).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('익명화할 수 없습니다.')
    expect(document.body.textContent).toContain('보관 5년이 지나지 않았습니다.')
    expect(document.body.textContent).toContain('목록을 다시 불러왔습니다.')
    expect(confirmButton()).toBeNull()
    expect(button('돌아가기').disabled).toBe(false)
  })

  it('응답 없음(final 아님)은 닫지 않고 안내, [익명화]는 남아 사람이 다시 누를 수 있다 (POL-125)', async () => {
    const onConfirm = vi.fn(() => Promise.resolve({ ok: false, final: false, reloaded: false, notice: { tone: 'error', title: '익명화하지 못했을 수 있습니다.', error: { message: '서버에 연결하지 못했습니다.' } } }))
    render(<AnonymizeConfirmDialog target={TARGET} onConfirm={onConfirm} onClose={onClose} />)
    click(confirmButton())
    await settle()
    await settle()
    expect(onClose).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('익명화하지 못했을 수 있습니다.')
    expect(document.body.textContent).not.toContain('목록을 다시 불러왔습니다.')
    expect(confirmButton().disabled).toBe(false)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('실제 client: 두 번 눌러도 08 49 요청은 한 번, 409여도 다시 보내지 않는다 (POL-120·125)', async () => {
    const response = deferred()
    const fetchMock = vi.fn(() => response.promise)
    vi.stubGlobal('fetch', fetchMock)
    const onConfirm = vi.fn(() => anonymizeCustomer(7).catch(() => {}))
    render(<AnonymizeConfirmDialog target={TARGET} onConfirm={onConfirm} onClose={onClose} />)

    click(confirmButton())
    click(confirmButton())
    await settle()
    await settle(() =>
      response.resolve(
        new Response(
          JSON.stringify({ success: false, data: null, error: { code: 'RETENTION_NOT_REACHED', message: '보관 5년이 지나지 않았습니다.', fieldErrors: [], details: null } }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )
    await settle()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/customers/7/anonymize')
    expect(fetchMock.mock.calls[0][1].method).toBe('POST')
    expect(onClose).not.toHaveBeenCalled() // 결과를 돌려주지 않았으므로(ok 아님) 열어 둔다
  })
})
