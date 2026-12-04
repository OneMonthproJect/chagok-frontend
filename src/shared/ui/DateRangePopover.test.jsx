// @vitest-environment jsdom
import { act, useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import DateRangePopover from './DateRangePopover.jsx'

// 기간 선택 팝업 (P2-E6 #225): body 독립 레이어, 임시 값은 [적용하기] 때만 넘김, 취소·Esc·×·바깥 누름은 아무것도 넘기지 않음,
// 두 달 달력(첫 클릭 시작·다음 클릭 종료, 앞을 누르면 시작 다시), 기간 강조, 월 이동(연 경계), 기간 검사(08과 같은 칸), 키보드·초점

const TODAY = '2026-12-03'
const PRESETS = [
  { key: 'thisMonth', label: '이번 달', range: { from: '2026-12-01', to: '2026-12-31' } },
  { key: 'months3', label: '최근 3개월', range: { from: '2026-09-04', to: '2026-12-03' } },
]

let props
beforeEach(() => {
  props = { onApply: vi.fn(), onClose: vi.fn() }
})
afterEach(() => cleanup())

function Harness({ value = { from: '2026-11-01', to: '2026-11-30' }, ...rest }) {
  const ref = useRef(null)
  return (
    <div className="host">
      <button type="button" ref={ref}>직접 선택</button>
      <DateRangePopover value={value} today={TODAY} anchorRef={ref} presets={PRESETS} {...props} {...rest} />
    </div>
  )
}

const popup = () => document.querySelector('.range-pop')
const button = (text) => Array.from(popup().querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const day = (date) => popup().querySelector(`[data-date="${date}"]`)
const inputs = () => Array.from(popup().querySelectorAll('input[type="date"]'))
const monthTitles = () => Array.from(popup().querySelectorAll('.range-pop__month-head strong')).map((s) => s.textContent)
const key = (target, k, extra = {}) => act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...extra })) })
function type(input, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('DateRangePopover', () => {
  it('body에 뜨는 독립 레이어(쓰는 쪽 DOM 밖), 지금 기간에서 시작, 두 달 달력', () => {
    render(<Harness />)
    expect(popup().parentElement).toBe(document.body)
    expect(document.querySelector('.host').contains(popup())).toBe(false)
    expect(popup().getAttribute('role')).toBe('dialog')
    expect(inputs().map((i) => i.value)).toEqual(['2026-11-01', '2026-11-30'])
    expect(monthTitles()).toEqual(['2026년 11월', '2026년 12월'])
    expect(day('2026-12-03').classList.contains('is-today')).toBe(true)
  })

  it('처음 초점은 첫 빠른 선택', () => {
    render(<Harness />)
    expect(document.activeElement).toBe(button('이번 달'))
  })

  it('달력: 첫 클릭은 시작일, 다음 클릭은 종료일, 사이는 강조 → [적용하기]로 넘긴다', () => {
    render(<Harness />)
    click(day('2026-11-10'))
    expect(inputs().map((i) => i.value)).toEqual(['2026-11-10', ''])
    click(day('2026-12-02'))
    expect(inputs().map((i) => i.value)).toEqual(['2026-11-10', '2026-12-02'])
    expect(day('2026-11-20').classList.contains('is-in-range')).toBe(true)
    expect(day('2026-11-10').classList.contains('is-edge')).toBe(true)
    expect(day('2026-12-02').classList.contains('is-edge')).toBe(true)
    expect(day('2026-12-03').classList.contains('is-in-range')).toBe(false)
    expect(props.onApply).not.toHaveBeenCalled() // 적용 전에는 넘기지 않음
    click(button('적용하기'))
    expect(props.onApply).toHaveBeenCalledWith({ from: '2026-11-10', to: '2026-12-02' })
  })

  it('종료일을 고를 차례에 시작일보다 앞을 누르면 그 날이 새 시작일', () => {
    render(<Harness />)
    click(day('2026-11-20'))
    click(day('2026-11-05'))
    expect(inputs().map((i) => i.value)).toEqual(['2026-11-05', ''])
  })

  it('같은 날 시작 = 종료도 된다', () => {
    render(<Harness />)
    click(day('2026-11-15'))
    click(day('2026-11-15'))
    click(button('적용하기'))
    expect(props.onApply).toHaveBeenCalledWith({ from: '2026-11-15', to: '2026-11-15' })
  })

  it('빠른 선택은 임시 값만 바꾸고 눌린 표시, 적용해야 넘긴다', () => {
    render(<Harness />)
    click(button('최근 3개월'))
    expect(button('최근 3개월').getAttribute('aria-pressed')).toBe('true')
    expect(inputs().map((i) => i.value)).toEqual(['2026-09-04', '2026-12-03'])
    expect(monthTitles()[0]).toBe('2026년 9월')
    expect(props.onApply).not.toHaveBeenCalled()
    click(button('적용하기'))
    expect(props.onApply).toHaveBeenCalledWith({ from: '2026-09-04', to: '2026-12-03' })
  })

  it('[취소]·×·Esc·바깥 누름은 onClose만(적용 없음)', () => {
    for (const closeBy of [
      () => click(button('취소')),
      () => click(popup().querySelector('.range-pop__close')),
      () => key(popup(), 'Escape'),
      () => act(() => { document.querySelector('.host').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })) }),
    ]) {
      props.onClose.mockClear()
      render(<Harness />)
      click(day('2026-11-10'))
      closeBy()
      expect(props.onClose).toHaveBeenCalledTimes(1)
      expect(props.onApply).not.toHaveBeenCalled()
      cleanup()
    }
  })

  it('연 버튼을 누르는 것은 바깥 누름으로 보지 않는다(쓰는 쪽이 여닫음)', () => {
    render(<Harness />)
    act(() => { document.querySelector('.host button').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })) })
    expect(props.onClose).not.toHaveBeenCalled()
  })

  it('시작일이 종료일보다 늦으면 시작일 칸 안내(08과 같은 칸), 넘기지 않음, 입력하면 안내가 지워진다', () => {
    render(<Harness />)
    const [from, to] = inputs()
    type(from, '2026-11-20')
    type(to, '2026-11-10')
    click(button('적용하기'))
    expect(props.onApply).not.toHaveBeenCalled()
    expect(from.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(from.getAttribute('aria-describedby')).textContent).toBe('시작일은 종료일보다 늦을 수 없습니다.')
    type(from, '2026-11-05')
    expect(from.getAttribute('aria-invalid')).toBeNull()
  })

  it('좁은 화면(한 달만 보임)에서는 화살표로 다음 달로 넘어가면 그 달 하나를 보인다', () => {
    const original = window.matchMedia
    window.matchMedia = (q) => ({ matches: q === '(max-width: 640px)', addEventListener: () => {}, removeEventListener: () => {} })
    try {
      render(<Harness value={{ from: '2026-11-30', to: '2026-11-30' }} />)
      act(() => day('2026-11-30').focus())
      key(day('2026-11-30'), 'ArrowRight')
      expect(document.activeElement.dataset.date).toBe('2026-12-01')
      expect(monthTitles()[0]).toBe('2026년 12월')
    } finally {
      window.matchMedia = original
    }
  })

  it('빈 칸이면 필수 안내', () => {
    render(<Harness value={{ from: '', to: '' }} />)
    click(button('적용하기'))
    expect(props.onApply).not.toHaveBeenCalled()
    expect(popup().querySelectorAll('[role="alert"]')).toHaveLength(2)
  })

  it('validate를 주면 그 규칙으로 검사한다', () => {
    const validate = vi.fn(() => ({ from: '다른 규칙' }))
    render(<Harness validate={validate} />)
    click(button('적용하기'))
    expect(validate).toHaveBeenCalledWith('2026-11-01', '2026-11-30')
    expect(props.onApply).not.toHaveBeenCalled()
    expect(popup().textContent).toContain('다른 규칙')
  })

  it('월 이동: ‹ › 로 한 달씩, 연 경계', () => {
    render(<Harness value={{ from: '2026-12-10', to: '2026-12-20' }} />)
    expect(monthTitles()).toEqual(['2026년 12월', '2027년 1월'])
    click(popup().querySelectorAll('[aria-label="다음 달 보기"]')[1])
    expect(monthTitles()).toEqual(['2027년 1월', '2027년 2월'])
    click(popup().querySelector('[aria-label="이전 달 보기"]'))
    click(popup().querySelector('[aria-label="이전 달 보기"]'))
    expect(monthTitles()).toEqual(['2026년 11월', '2026년 12월'])
  })

  it('날짜에서 화살표로 초점 이동, 보이는 두 달 밖이면 달을 옮긴다', () => {
    render(<Harness value={{ from: '2026-12-30', to: '2026-12-31' }} />)
    act(() => day('2026-12-30').focus())
    key(day('2026-12-30'), 'ArrowRight')
    expect(document.activeElement).toBe(day('2026-12-31'))
    key(day('2026-12-31'), 'ArrowDown')
    expect(document.activeElement.dataset.date).toBe('2027-01-07')
    key(day('2027-01-07'), 'ArrowDown')
    key(document.activeElement, 'ArrowDown')
    key(document.activeElement, 'ArrowDown')
    key(document.activeElement, 'ArrowDown') // 2027-02-04
    expect(document.activeElement.dataset.date).toBe('2027-02-04')
    expect(monthTitles()).toEqual(['2027년 1월', '2027년 2월'])
  })

  it('Tab은 팝업 안에서만 돈다', () => {
    render(<Harness />)
    const close = popup().querySelector('.range-pop__close')
    act(() => close.focus())
    key(close, 'Tab', { shiftKey: true })
    expect(document.activeElement).toBe(button('적용하기'))
    key(button('적용하기'), 'Tab')
    expect(document.activeElement).toBe(close)
  })

  it('팝업 안 빈 곳을 눌러 초점이 패널에 있어도 Esc로 닫히고 Tab은 팝업 안으로 (#228 리뷰)', () => {
    render(<Harness />)
    expect(popup().getAttribute('aria-modal')).toBe('true') // Tab을 가두므로
    expect(popup().getAttribute('tabindex')).toBe('-1')
    const close = popup().querySelector('.range-pop__close') // 팝업 안 첫 칸
    act(() => popup().focus())
    key(popup(), 'Tab')
    expect(document.activeElement).toBe(close)
    act(() => popup().focus())
    key(popup(), 'Tab', { shiftKey: true })
    expect(document.activeElement).toBe(button('적용하기'))
    act(() => popup().focus())
    key(popup(), 'Escape')
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('달력은 08 0.1 범위의 달(1000-01 ~ 9999-12)에서 멈춘다 — 10000년 달을 만들지 않는다 (#228 리뷰)', () => {
    render(<Harness value={{ from: '9999-12-01', to: '9999-12-30' }} />)
    expect(monthTitles()).toEqual(['9999년 11월', '9999년 12월'])
    const next = popup().querySelectorAll('[aria-label="다음 달 보기"]')[1]
    expect(next.getAttribute('aria-disabled')).toBe('true')
    click(next)
    expect(monthTitles()).toEqual(['9999년 11월', '9999년 12월'])
    act(() => day('9999-12-31').focus())
    key(day('9999-12-31'), 'ArrowRight')
    expect(document.activeElement).toBe(day('9999-12-31'))
    cleanup()

    render(<Harness value={{ from: '1000-01-01', to: '1000-01-05' }} />)
    expect(monthTitles()).toEqual(['1000년 1월', '1000년 2월'])
    const prev = popup().querySelector('[aria-label="이전 달 보기"]')
    expect(prev.getAttribute('aria-disabled')).toBe('true')
    click(prev)
    expect(monthTitles()).toEqual(['1000년 1월', '1000년 2월'])
    act(() => day('1000-01-01').focus())
    key(day('1000-01-01'), 'ArrowLeft')
    expect(document.activeElement).toBe(day('1000-01-01'))
  })

  it('적용·취소 뒤 초점은 연 버튼으로', () => {
    render(<Harness />)
    click(button('취소'))
    expect(document.activeElement).toBe(document.querySelector('.host button'))
  })
})
