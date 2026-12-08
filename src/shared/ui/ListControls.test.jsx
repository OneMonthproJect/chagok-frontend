// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import ListControls from './ListControls.jsx'

// P2-E5 목록 정렬·표시 개수 (chagok-frontend#224): 값은 쓰는 쪽이 들고, 바꾸면 콜백만
const OPTIONS = [
  { value: 'createdAt,desc', label: '최근 등록순' },
  { value: 'name,asc', label: '이름순' },
]

afterEach(() => cleanup())

function choose(select, value) {
  act(() => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

describe('ListControls', () => {
  it('정렬·표시 개수 칸에 이름표가 있고 바꾸면 콜백(개수는 숫자)', () => {
    const onSortChange = vi.fn()
    const onSizeChange = vi.fn()
    render(<ListControls sort="createdAt,desc" sortOptions={OPTIONS} onSortChange={onSortChange} size={10} onSizeChange={onSizeChange} />)
    const [sort, size] = document.querySelectorAll('select')
    expect(document.querySelector(`label[for="${sort.id}"]`).textContent).toContain('정렬')
    expect(document.querySelector(`label[for="${size.id}"]`).textContent).toContain('표시 개수')
    expect(Array.from(size.options).map((o) => o.textContent)).toEqual(['10개씩', '20개씩', '50개씩'])
    choose(sort, 'name,asc')
    choose(size, '50')
    expect(onSortChange).toHaveBeenCalledWith('name,asc')
    expect(onSizeChange).toHaveBeenCalledWith(50)
  })

  it('onSizeChange가 없으면 표시 개수 칸을 그리지 않는다', () => {
    render(<ListControls sort="name,asc" sortOptions={OPTIONS} onSortChange={() => {}} />)
    expect(document.querySelectorAll('select')).toHaveLength(1)
  })
})
