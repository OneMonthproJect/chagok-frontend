import { expect, test } from '@playwright/test'
import { login, nav } from './helpers'

// 04 운영·관측 회귀 방지: 한 화면이 그리다 예외를 내도 메뉴(틀)는 남고, 다른 화면으로 옮겨 갈 수 있으며, 오류가 1번 보고된다
test('화면 오류 격리 — 운영 분석이 깨져도 메뉴로 다른 화면 이동', async ({ page }) => {
  // 개발 서버가 주는 운영 분석 화면 모듈을 "그리다 예외를 내는" 모듈로 바꿔 끼운다
  await page.route(/\/src\/pages\/S12\/InsightsPage\.jsx/, (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: "export default function InsightsPage(){ throw new Error('E2E 렌더 오류') }",
    }),
  )
  const reports: string[] = []
  page.on('console', (m) => { if (m.text().startsWith('[chagok-report]')) reports.push(m.text()) })

  await login(page)
  await nav(page, '/insights')
  await expect(page.getByText('일시적인 오류가 발생했습니다.')).toBeVisible()
  await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible()
  await expect.poll(() => reports.filter((r) => r.includes('render-error')).length).toBe(1)

  await page.getByRole('link', { name: '고객·차량' }).click()
  await expect(page).toHaveURL('/customers')
  await expect(page.getByRole('heading', { level: 1, name: '고객·차량' })).toBeVisible()
})
