// @vitest-environment jsdom
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import { menu } from '@/app/routes'
import NotFoundPage from './NotFoundPage.jsx'

// 로그인한 상태의 없는 주소 — 09 5장 404 「찾을 수 없습니다.」 + 「홈으로」(D14)

afterEach(() => cleanup())

describe('NotFoundPage (D14)', () => {
  it('「찾을 수 없습니다.」 제목과 메뉴 첫 화면(홈)으로 가는 「홈으로」', () => {
    render(
      <MemoryRouter initialEntries={['/nope']}>
        <NotFoundPage />
      </MemoryRouter>,
    )
    expect(document.querySelector('h1').textContent).toBe('찾을 수 없습니다.')
    const link = document.querySelector('a.not-found__link')
    expect(link.textContent).toBe('홈으로')
    expect(link.getAttribute('href')).toBe(menu[0].path)
    expect(document.body.textContent).not.toContain('찾을 수 없는 화면입니다')
  })
})
