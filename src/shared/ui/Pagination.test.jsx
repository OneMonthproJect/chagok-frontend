// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import Pagination from '@/shared/ui/Pagination.jsx'
import { cleanup, click, render } from '@/shared/lib/domTest'

// 목록 쪽 나누기 공통 부품 (S-05에서 옮김, P1-보완 chagok-docs#317). page는 0부터, 화면 숫자는 1부터.

afterEach(cleanup)

const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
const pageLabels = () => Array.from(document.querySelectorAll('.pagination > *')).map((el) => el.textContent.trim())
const base = { size: 10, onChange: () => {} }

describe('Pagination', () => {
  it('결과가 없으면 아무것도 그리지 않는다(빈 상태 문구는 화면 몫)', () => {
    render(<Pagination {...base} page={0} totalPages={0} total={0} count={0} />)
    expect(document.querySelector('.pager')).toBeNull()
  })

  it('쪽이 하나면 범위 글만, 쪽 번호는 그리지 않는다', () => {
    render(<Pagination {...base} page={0} totalPages={1} total={7} count={7} unit="명" />)
    expect(document.querySelector('.pager__range').textContent).toBe('7명 중 1–7')
    expect(document.querySelector('nav')).toBeNull()
  })

  it('47건이면 「47건 중 1–10」, 마지막 쪽은 「47건 중 41–47」', () => {
    render(<Pagination {...base} page={0} totalPages={5} total={47} count={10} />)
    expect(document.querySelector('.pager__range').textContent).toBe('47건 중 1–10')
    cleanup()
    render(<Pagination {...base} page={4} totalPages={5} total={47} count={7} noun="이력" />)
    expect(document.querySelector('.pager__range').textContent).toBe('이력 47건 중 41–47')
  })

  it('범위 글은 aria-live="polite" — 쪽을 옮기면 바뀐 범위를 화면 읽기 프로그램이 읽는다(같은 요소에서 글만 바뀜)', () => {
    const view = render(<Pagination {...base} page={0} totalPages={5} total={47} count={10} />)
    const range = document.querySelector('.pager__range')
    expect(range.getAttribute('aria-live')).toBe('polite')
    view.rerender(<Pagination {...base} page={1} totalPages={5} total={47} count={10} />)
    expect(document.querySelector('.pager__range')).toBe(range)
    expect(range.textContent).toBe('47건 중 11–20')
  })

  it('첫 쪽에서 이전, 끝 쪽에서 다음은 비활성. 지금 쪽은 aria-current, 이름은 「n쪽」, 누르면 0부터 센 쪽', () => {
    const onChange = vi.fn()
    render(<Pagination {...base} page={0} totalPages={3} total={25} count={10} onChange={onChange} />)
    expect(document.querySelector('nav').getAttribute('aria-label')).toBe('쪽 나누기')
    expect(button('이전 쪽').getAttribute('aria-disabled')).toBe('true')
    expect(button('다음 쪽').getAttribute('aria-disabled')).toBeNull()
    expect(button('1').getAttribute('aria-current')).toBe('page')
    expect(button('3').getAttribute('aria-label')).toBe('3 쪽')
    click(button('3'))
    expect(onChange).toHaveBeenCalledWith(2)
    click(button('다음 쪽'))
    expect(onChange).toHaveBeenLastCalledWith(1)
    cleanup()
    render(<Pagination {...base} page={2} totalPages={3} total={25} count={5} onChange={onChange} />)
    expect(button('다음 쪽').getAttribute('aria-disabled')).toBe('true')
  })

  it('처음·끝 쪽의 이전·다음은 aria-disabled로만 막아 누른 뒤에도 키보드 초점이 남는다(disabled 아님)', () => {
    const onChange = vi.fn()
    render(<Pagination {...base} page={0} totalPages={2} total={11} count={10} onChange={onChange} />)
    const prev = button('이전 쪽')
    expect(prev.hasAttribute('disabled')).toBe(false)
    prev.focus()
    click(prev)
    expect(onChange).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(prev)
  })

  it('지금 쪽을 다시 눌러도 부르지 않는다', () => {
    const onChange = vi.fn()
    render(<Pagination {...base} page={1} totalPages={3} total={25} count={10} onChange={onChange} />)
    click(button('2'))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('busy(다음 쪽을 받는 중)면 모든 이동을 막아 요청이 겹치지 않는다', () => {
    const onChange = vi.fn()
    render(<Pagination {...base} page={0} totalPages={3} total={25} count={10} busy onChange={onChange} />)
    expect(document.querySelector('nav').getAttribute('aria-busy')).toBe('true')
    // disabled가 아니라 aria-disabled — 누른 버튼의 키보드 초점이 빠지지 않게
    expect(button('다음 쪽').getAttribute('aria-disabled')).toBe('true')
    expect(button('2').getAttribute('aria-disabled')).toBe('true')
    expect(button('2').disabled).toBe(false)
    click(button('2'))
    click(button('다음 쪽'))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('7쪽을 넘으면 처음·끝·지금 앞뒤만, 사이는 「…」', () => {
    render(<Pagination {...base} page={5} totalPages={12} total={115} count={10} />)
    expect(pageLabels()).toEqual(['이전 쪽', '1', '…', '5', '6', '7', '…', '12', '다음 쪽'])
    cleanup()
    render(<Pagination {...base} page={0} totalPages={12} total={115} count={10} />)
    expect(pageLabels()).toEqual(['이전 쪽', '1', '2', '3', '4', '…', '12', '다음 쪽'])
    cleanup()
    // 「…」이 쪽 하나만 가리면 그 번호를 그린다(「1 … 3 4 5 … 8」 아님)
    render(<Pagination {...base} page={3} totalPages={8} total={75} count={10} />)
    expect(pageLabels()).toEqual(['이전 쪽', '1', '2', '3', '4', '5', '…', '8', '다음 쪽'])
  })

  it('버튼은 기본 button이라 키보드(Tab·Enter·Space)로 움직인다', () => {
    render(<Pagination {...base} page={0} totalPages={2} total={11} count={10} />)
    for (const b of document.querySelectorAll('.pagination button')) {
      expect(b.tagName).toBe('BUTTON')
      expect(b.getAttribute('type')).toBe('button')
      expect(b.tabIndex).toBe(0)
    }
  })
})
