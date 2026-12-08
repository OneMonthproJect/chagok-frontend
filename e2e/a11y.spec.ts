import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { login, nav } from './helpers'

// 05 접근성 회귀 방지: 11개 화면에서 axe(WCAG 2.0·2.1 A·AA + best-practice) 위반 0건을 지킨다
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']
const SCREENS: [string, string, string][] = [
  ['S-02 홈', '/', '예약 현황'],
  ['S-04 재점검 대상', '/targets', '재점검 대상'],
  ['S-05 고객 목록', '/customers', '고객·차량'],
  ['S-06 고객 상세', '/customers/1', '고객 상세'],
  ['S-07 차량 상세', '/vehicles/1', '차량 상세'],
  ['S-08 방문 기록', '/visits/new?vehicleId=1', '방문·정비 기록'],
  ['S-09 설정', '/settings', '설정'],
  ['S-12 운영 분석', '/insights', '운영 분석'],
  ['S-13 운영 브리핑', '/briefing', '운영 브리핑'],
  ['S-14 재고관리', '/inventory', '재고관리'],
]

async function violations(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  return r.violations.map((v) => `${v.id}(${v.impact}) ×${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
}

test('S-01 로그인 — axe 위반 0', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('button', { name: '로그인', exact: true })).toBeVisible()
  expect(await violations(page)).toEqual([])
})

test('로그인 뒤 10개 화면 — axe 위반 0', async ({ page }) => {
  await login(page)
  for (const [name, path, heading] of SCREENS) {
    await test.step(name, async () => {
      await nav(page, path)
      await expect(page.getByRole('heading', { level: 1, name: new RegExp(heading) })).toBeVisible()
      // 화면 안 데이터(Mock 지연 응답)가 그려질 때까지 — 불러오는 중 표시가 사라지면 검사
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
      expect(await violations(page), `${name} ${path}`).toEqual([])
    })
  }
})
