// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ConfirmDialog from '@/shared/ui/ConfirmDialog.jsx'
import { cleanup, click, keyDown, render } from '@/shared/lib/domTest'

// 공용 확인 대화상자 (chagok-frontend#133 R13): 틀·처음 초점·요청 중 잠금·닫기 규칙. API·오류 안내는 쓰는 화면이 맡는다.

afterEach(cleanup)

const buttons = () => Array.from(document.querySelectorAll('[role="dialog"] button'))
const button = (label) => buttons().find((el) => el.textContent.includes(label))

function Dialog(props) {
  return (
    <ConfirmDialog title="이 고객을 삭제할까요?" subtitle="김민수" confirmLabel="삭제" onConfirm={() => Promise.resolve()} onClose={() => {}} {...props}>
      <p>삭제는 되돌릴 수 없습니다.</p>
    </ConfirmDialog>
  )
}

describe('ConfirmDialog 틀', () => {
  it('제목·부제·본문·두 버튼(기본 문구 「돌아가기」)을 그린다', () => {
    render(<Dialog />)
    const dialog = document.querySelector('[role="dialog"]')
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')).textContent).toBe('이 고객을 삭제할까요?')
    expect(dialog.textContent).toContain('김민수')
    expect(dialog.textContent).toContain('삭제는 되돌릴 수 없습니다.')
    expect(button('돌아가기')).toBeTruthy()
    expect(button('삭제')).toBeTruthy()
  })

  it('처음 초점은 확인 버튼이 아니라 [돌아가기]다', () => {
    render(<Dialog backLabel="해제 안 함" confirmLabel="동의 해제" />)
    expect(document.activeElement.textContent).toBe('해제 안 함')
  })

  it('tone 기본은 danger, primary도 고를 수 있다', () => {
    render(<Dialog />)
    expect(button('삭제').className).toContain('button--danger')
    cleanup()
    render(<Dialog tone="primary" />)
    expect(button('삭제').className).toBe('button')
  })

  it('hideConfirm이면 확인 버튼을 그리지 않고 [돌아가기]만 남긴다', () => {
    render(<Dialog hideConfirm />)
    expect(button('삭제')).toBeUndefined()
    expect(button('돌아가기')).toBeTruthy()
  })

  it('confirmDisabled면 확인 버튼이 잠긴다', () => {
    render(<Dialog confirmDisabled />)
    expect(button('삭제').disabled).toBe(true)
    expect(button('돌아가기').disabled).toBe(false)
  })

  it('stacked면 겹친 모달 배경으로 그린다(기본은 아님)', () => {
    render(<Dialog />)
    expect(document.querySelector('.modal-backdrop--stacked')).toBeNull()
    cleanup()
    render(<Dialog stacked />)
    expect(document.querySelector('.modal-backdrop--stacked')).not.toBeNull()
  })
})

describe('ConfirmDialog 닫기·확인', () => {
  it('[돌아가기]는 요청 없이 닫는다', async () => {
    const onConfirm = vi.fn()
    const onClose = vi.fn()
    render(<Dialog onConfirm={onConfirm} onClose={onClose} />)
    click(button('돌아가기'))
    await act(async () => {}) // Button 잠금이 onClick을 다음 틱에 부른다
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('Esc도 요청 없이 닫는다', () => {
    const onConfirm = vi.fn()
    const onClose = vi.fn()
    render(<Dialog onConfirm={onConfirm} onClose={onClose} />)
    keyDown('Escape')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('확인: 두 번 눌러도 요청은 한 번, 요청 중에는 [돌아가기]·Esc·× 막음·진행 문구, 끝나면 닫는다 (POL-120)', async () => {
    let finish
    const onConfirm = vi.fn(() => new Promise((resolve) => { finish = resolve }))
    const onClose = vi.fn()
    render(<Dialog pendingText="삭제 중…" onConfirm={onConfirm} onClose={onClose} />)
    const confirm = button('삭제')
    const closeX = () => document.querySelector('[role="dialog"] button[aria-label="닫기"]')
    expect(closeX()).toBeTruthy() // 평소에는 ×로 닫을 수 있다

    act(() => {
      confirm.click()
      confirm.click()
    })
    await act(async () => {})
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(button('돌아가기').disabled).toBe(true)
    expect(button('삭제 중…').disabled).toBe(true)
    expect(closeX()).toBeNull() // 요청 중에는 ×를 그리지 않는다(눌러도 반응 없는 버튼을 두지 않음, #173 리뷰 1)
    act(() => keyDown('Escape'))
    expect(onClose).not.toHaveBeenCalled()

    await act(async () => finish())
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('onConfirm이 false를 돌려주면 닫지 않고 버튼을 다시 연다 (실패 안내를 대화상자 안에 둘 때)', async () => {
    const onConfirm = vi.fn(() => Promise.resolve(false))
    const onClose = vi.fn()
    render(<Dialog onConfirm={onConfirm} onClose={onClose} />)

    await act(async () => button('삭제').click())
    expect(onClose).not.toHaveBeenCalled()
    expect(button('돌아가기').disabled).toBe(false)
    expect(button('삭제').disabled).toBe(false)

    await act(async () => button('삭제').click())
    expect(onConfirm).toHaveBeenCalledTimes(2) // 다시 눌러야만 다시 보낸다(자동 재전송 없음, POL-125)
  })

  it('onConfirm이 던져도 닫는다(화면은 이미 결과를 안내함)', async () => {
    const onClose = vi.fn()
    render(<Dialog onConfirm={() => Promise.reject(new Error('x'))} onClose={onClose} />)
    await act(async () => button('삭제').click())
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
