import { expect, test } from '@playwright/test'
import { login, MECHANIC, nav } from './helpers'

// 핵심 시나리오 4: 정비사에게는 사장 전용 화면(운영 분석)이 메뉴에 없고, 주소로 열어도 들어가지 못한다
test('정비사 — 운영 분석 메뉴 없음, 주소로 열면 홈으로', async ({ page }) => {
  await login(page, MECHANIC)
  const menu = page.getByRole('navigation', { name: '주 메뉴' })
  await expect(menu.getByRole('link', { name: /예약 현황/ })).toBeVisible()
  await expect(menu.getByRole('link', { name: '운영 분석' })).toHaveCount(0)

  await nav(page, '/insights')
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1, name: '예약 현황' })).toBeVisible()
})
