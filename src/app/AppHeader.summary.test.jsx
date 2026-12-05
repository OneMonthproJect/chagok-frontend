// @vitest-environment jsdom
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import AppHeader from '@/app/AppHeader.jsx'

// 위쪽 줄(좁은 폭)의 정비소·이름 요약: 한 줄 말줄임이라도 누르거나 Enter·Space로 전체를 볼 수 있다(#194 PM 사후 리뷰 minor 3).
// 말줄임 모양 자체는 topBarNarrow.test.js가 CSS로 본다.
vi.mock('@/features/auth/useMe', () => ({
  useMe: () => ({
    me: { staffId: 1, name: '박사장', role: 'OWNER', shopId: 1, shopName: '아주 긴 이름의 차곡카센터 본점 정비동', passwordChangeRequired: false, termsAgreementRequired: false, termsVersion: null },
  }),
}))

afterEach(cleanup)

describe('위쪽 줄 계정 요약', () => {
  it('요약은 버튼(Tab으로 닿음)이고 전체 글자를 담는다, 누르면 펼치고 다시 누르면 접는다', () => {
    render(
      <MemoryRouter>
        <AppHeader variant="top" />
      </MemoryRouter>,
    )
    const summary = document.querySelector('.top-bar__summary')
    expect(summary.tagName).toBe('BUTTON')
    expect(summary.getAttribute('type')).toBe('button')
    expect(summary.textContent).toBe('아주 긴 이름의 차곡카센터 본점 정비동 · 박사장 사장')
    expect(summary.getAttribute('aria-expanded')).toBe('false')
    expect(summary.classList.contains('is-expanded')).toBe(false)

    click(summary)
    expect(summary.getAttribute('aria-expanded')).toBe('true')
    expect(summary.classList.contains('is-expanded')).toBe(true)

    click(summary)
    expect(summary.getAttribute('aria-expanded')).toBe('false')
  })

  it('넓은 화면(사이드바)에는 이 버튼이 없다', () => {
    render(
      <MemoryRouter>
        <AppHeader variant="sidebar" />
      </MemoryRouter>,
    )
    expect(document.querySelector('.top-bar__summary')).toBeNull()
  })
})
