// @vitest-environment jsdom
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, keyDown, render } from '@/shared/lib/domTest'
import SettingsPage from './SettingsPage.jsx'
import route from './route.jsx'
import { PATHS } from '@/app/paths'

// S-09 골격 (09 S-09, chagok-frontend#115): 탭 배열 { id, label, render }, 고른 탭은 ?tab=, 키보드 ←/→·Home/End.
// 탭 내용은 시험용 대역을 넘긴다(정비사 탭 자체는 features/staff 테스트가 본다).
const TABS = [
  { id: 'staff', label: '정비사 계정', render: () => <p data-testid="panel">staff</p> },
  { id: 'items', label: '항목 기준표', render: () => <p data-testid="panel">items</p> },
  { id: 'alert', label: '아침 알림', render: () => <p data-testid="panel">alert</p> },
]

let location
function LocationProbe() {
  location = useLocation()
  return null
}
function renderAt(entry) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <SettingsPage tabs={TABS} />
      <LocationProbe />
    </MemoryRouter>,
  )
}
const tabs = () => Array.from(document.querySelectorAll('[role="tab"]'))
const panel = () => document.querySelector('[data-testid="panel"]').textContent

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals() // 단언이 실패해도 fetch 대체가 다음 시험으로 새지 않게
})

describe('SettingsPage (S-09)', () => {
  it('route: /settings, 사장 전용(라우트 roles OWNER — 메뉴도 물려받음, #134), 메뉴 「정비소 설정」 정비소 관리 묶음(#144 후속)', () => {
    expect(route.path).toBe(PATHS.SETTINGS)
    expect(route.roles).toEqual(['OWNER'])
    expect(route.menu).toMatchObject({ label: '정비소 설정', group: '정비소 관리' })
  })

  it('처음엔 첫 탭, 탭·패널이 aria로 이어진다', () => {
    renderAt('/settings')
    expect(tabs().map((t) => t.textContent)).toEqual(['정비사 계정', '항목 기준표', '아침 알림'])
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true')
    expect(tabs()[0].tabIndex).toBe(0)
    expect(tabs()[1].tabIndex).toBe(-1)
    const tabpanel = document.querySelector('[role="tabpanel"]')
    expect(tabpanel.getAttribute('aria-labelledby')).toBe(tabs()[0].id)
    expect(panel()).toBe('staff')
  })

  it('탭을 누르면 ?tab=에 두고(replace), 첫 탭으로 돌아오면 쿼리를 뺀다', () => {
    renderAt('/settings')
    click(tabs()[1])
    expect(location.search).toBe('?tab=items')
    expect(panel()).toBe('items')
    click(tabs()[0])
    expect(location.search).toBe('')
    expect(panel()).toBe('staff')
  })

  it('?tab= 값으로 그 탭을 열고, 모르는 값이면 첫 탭', () => {
    renderAt('/settings?tab=alert')
    expect(panel()).toBe('alert')
    cleanup()
    renderAt('/settings?tab=unknown')
    expect(panel()).toBe('staff')
  })

  it('키보드: →·← 순환, Home·End, 초점도 옮긴다', () => {
    renderAt('/settings')
    tabs()[0].focus()
    keyDown('ArrowRight')
    expect(panel()).toBe('items')
    expect(document.activeElement).toBe(tabs()[1])
    keyDown('End')
    expect(panel()).toBe('alert')
    keyDown('ArrowRight')
    expect(panel()).toBe('staff')
    keyDown('ArrowLeft')
    expect(panel()).toBe('alert')
    keyDown('Home')
    expect(panel()).toBe('staff')
  })

  it('(P2-E1) 기본 탭 순서: 사업장정보(첫 탭 — 정비사 계정 앞) / 그 뒤는 develop 순서(정비사 계정·항목 기준표·아침 알림·보관 기간 경과 고객·문자 템플릿)', () => {
    // 첫 탭(사업장정보)이 67·69를 부르므로 응답하지 않는 fetch로 두고 탭 이름만 본다
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <SettingsPage />
      </MemoryRouter>,
    )
    expect(tabs().map((t) => t.textContent)).toEqual(['사업장정보', '정비사 계정', '항목 기준표', '아침 알림', '보관 기간 경과 고객', '문자 템플릿'])
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true')
  })
})
