// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import { cleanup, render } from '@/shared/lib/domTest'

// 공용 불러오는 중 표시 (chagok-frontend#133 R9): 모양·높이·낭독 글자

afterEach(cleanup)

const root = () => document.querySelector('.skeleton')
const blocks = () => Array.from(document.querySelectorAll('.skeleton__block'))

describe('Skeleton', () => {
  it('기본: 회색 줄 44px 3개, role="status", 낭독 글자 「불러오는 중」', () => {
    render(<Skeleton />)
    expect(root().getAttribute('role')).toBe('status')
    expect(root().classList.contains('skeleton--rows')).toBe(true)
    expect(blocks().map((b) => b.style.height)).toEqual(['44px', '44px', '44px'])
    expect(root().querySelector('.visually-hidden').textContent).toBe('불러오는 중')
  })

  it('label은 화면 낭독기에만 읽힌다(줄은 aria-hidden)', () => {
    render(<Skeleton label="예약을 불러오는 중" />)
    expect(root().textContent).toBe('예약을 불러오는 중')
    expect(blocks().every((b) => b.getAttribute('aria-hidden') === 'true')).toBe(true)
  })

  it('cards: 테두리 카드, 기본 240px 1장 / sizes로 높이·개수를 정한다', () => {
    render(<Skeleton shape="cards" />)
    expect(root().classList.contains('skeleton--cards')).toBe(true)
    expect(blocks().map((b) => b.style.height)).toEqual(['240px'])
    cleanup()
    render(<Skeleton shape="cards" sizes={[104, 260]} />)
    expect(blocks().map((b) => b.style.height)).toEqual(['104px', '260px'])
  })

  it('rows·cards 밖의 shape는 rows로 그린다(스타일 없는 투명 자리가 생기지 않게)', () => {
    render(<Skeleton shape="circle" />)
    expect(root().className).toBe('skeleton skeleton--rows')
    expect(blocks()).toHaveLength(3)
  })

  it('className은 바깥 상자에 더한다(여백용)', () => {
    render(<Skeleton sizes={[240]} className="s07__section-gap" />)
    expect(root().className).toBe('skeleton skeleton--rows s07__section-gap')
    expect(blocks()).toHaveLength(1)
  })
})
