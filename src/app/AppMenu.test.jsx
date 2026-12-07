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

  it('S-05·S-06은 지금처럼 「고객·차량」, 홈은 「예약 현황」만', () => {
    renderAt('/customers/1', 'expanded')
    expect(activeLabels()).toEqual(['고객·차량'])
    cleanup()
    renderAt('/', 'expanded')
    expect(activeLabels()).toEqual(['예약 현황'])
  })
})

// 사이드바 개선 (#144 후속): 묶음 제목 · 업무 건수 · [+ 예약 등록] · 접힘(로고 유지, 이름 풍선)
describe('AppMenu 사이드바 개선', () => {
  const counts = {
    '/': { value: 3, label: '오늘 예약', unit: '건' },
    '/targets': { value: 0, label: '오늘 연락할 고객', unit: '명' },
  }
  const renderMenu = (mode, props = {}) =>
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppMenu items={menu} mode={mode} onToggle={() => {}} {...props} />
      </MemoryRouter>,
    )
  const link = (label) => Array.from(document.querySelectorAll('nav[aria-label="주 메뉴"] a')).find((a) => a.textContent.includes(label))

  it('묶음 제목 아래 메뉴, 0보다 큰 건수만 숫자로(화면 읽기는 링크 이름에)', () => {
    renderMenu('expanded', { counts })
    const groups = Array.from(document.querySelectorAll('.sidebar-group')).map((g) => g.getAttribute('aria-label'))
    expect(groups).toEqual(['예약 관리', '고객 관리', '정비소 관리'])
    expect(link('예약 현황').querySelector('.menu-count').textContent).toBe('3')
    // 링크 이름은 화면 글자 + 숨긴 보충 글자(WCAG 2.5.3 Label in Name — 보이는 「예약 현황」「3」이 이름 안에 그대로)
    expect(link('예약 현황').getAttribute('aria-label')).toBeNull()
    expect(link('예약 현황').textContent.replace(/\s+/g, ' ').trim()).toBe('예약 현황, 오늘 예약 3건')
    expect(link('재점검 대상').querySelector('.menu-count')).toBeNull() // 0건은 숨김
    expect(link('재점검 대상').getAttribute('aria-label')).toBeNull()
  })

  it('[+ 예약 등록]은 onCreate가 있을 때만, 누르면 onCreate', () => {
    renderMenu('expanded')
    expect(document.querySelector('.sidebar-cta')).toBeNull()
    cleanup()
    const onCreate = vi.fn()
    renderMenu('expanded', { onCreate })
    document.querySelector('.sidebar-cta').click()
    expect(onCreate).toHaveBeenCalledTimes(1)
  })

  it('접힘: 로고는 남고 글자는 숨김 대상, 메뉴 링크 이름·풍선에 건수', () => {
    renderMenu('collapsed', { counts, onCreate: () => {} })
    expect(document.querySelector('.app-sidebar--collapsed .sidebar-brand .chagok-logo')).not.toBeNull()
    expect(document.querySelector('.sidebar-toggle').getAttribute('aria-label')).toBe('메뉴 펼치기')
    expect(link('예약 현황').getAttribute('data-tip')).toBe('예약 현황 · 오늘 예약 3건')
    expect(link('예약 현황').getAttribute('aria-label')).toBe('예약 현황, 오늘 예약 3건') // 접히면 글자가 숨으므로 aria-label
    expect(document.querySelector('.sidebar-cta').getAttribute('data-tip')).toBe('예약 등록')
  })

  it('좁은 화면(위쪽 탭): 예약 등록은 위쪽 줄, 건수는 탭에', () => {
    renderMenu('top', { counts, onCreate: () => {} })
    expect(document.querySelector('.top-bar__cta')).not.toBeNull()
    expect(link('예약 현황').querySelector('.menu-count').textContent).toBe('3')
  })
})
