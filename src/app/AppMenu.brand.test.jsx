// @vitest-environment jsdom
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import AppMenu from '@/app/AppMenu.jsx'

// chagok-frontend#144: 좌측 위(좁은 화면은 위쪽 줄) 차곡 로고를 누르면 홈(S-02). 접근성 이름 「차곡 홈」, 키보드로 갈 수 있는 링크.
// 머리(AppHeader)는 계정 조회(03)를 하므로 비운다.
vi.mock('@/app/AppHeader.jsx', () => ({ default: () => null }))

afterEach(cleanup)

const ITEMS = [{ path: '/', label: '홈', order: 10, icon: 'home' }, { path: '/customers', label: '고객·차량', order: 30, icon: 'customers' }]

function renderAt(path, mode) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppMenu items={ITEMS} mode={mode} onToggle={() => {}} />
      <Routes>
        <Route path="/" element={<p data-testid="where">home</p>} />
        <Route path="/customers" element={<p data-testid="where">customers</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AppMenu 로고 → 홈 (#144)', () => {
  // 이름은 보이는 글자 + 숨긴 「홈」(WCAG 2.5.3). 접힌 사이드바만 글자가 숨어 aria-label
  it.each([['expanded', '차곡CHAGOK 홈'], ['collapsed', '차곡 홈'], ['top', '차곡 홈']])('%s: 로고는 「%s」 링크이고 누르면 홈으로 간다', (mode, name) => {
    renderAt('/customers', mode)
    const logo = document.querySelector('a.sidebar-brand')
    expect(logo.getAttribute('aria-label') ?? logo.textContent).toBe(name)
    expect(logo).not.toBeNull()
    expect(logo.getAttribute('href')).toBe('/')
    click(logo)
    expect(document.querySelector('[data-testid="where"]').textContent).toBe('home')
  })
})
