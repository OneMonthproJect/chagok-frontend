// @vitest-environment jsdom
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import AppMenu from '@/app/AppMenu.jsx'
import { menu } from '@/app/routes'

// chagok-frontend#135: 메뉴 항목이 없는 S-07·S-08에서 「고객·차량」을 켠다(09 0장 D-89)
// 머리(AppHeader)는 계정 조회(03)를 하므로 이 테스트에서는 비운다.
vi.mock('@/app/AppHeader.jsx', () => ({ default: () => null }))

afterEach(cleanup)

const renderAt = (path, mode) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppMenu items={menu} mode={mode} onToggle={() => {}} />
    </MemoryRouter>,
  )

const activeLabels = () =>
  Array.from(document.querySelectorAll('nav[aria-label="주 메뉴"] a.active')).map((a) => a.textContent.trim())

describe('AppMenu 활성 메뉴 (D-89)', () => {
  it.each([
    ['/vehicles/3', 'expanded'],
    ['/visits/new?vehicleId=3', 'expanded'],
    ['/vehicles/3', 'top'],
    ['/visits/new', 'top'],
  ])('%s (%s): 「고객·차량」만 켜진다', (path, mode) => {
    renderAt(path, mode)
    expect(activeLabels()).toEqual(['고객·차량'])
  })

  it('S-05·S-06은 지금처럼 「고객·차량」, 홈은 「홈」만', () => {
    renderAt('/customers/1', 'expanded')
    expect(activeLabels()).toEqual(['고객·차량'])
    cleanup()
    renderAt('/', 'expanded')
    expect(activeLabels()).toEqual(['홈'])
  })
})
