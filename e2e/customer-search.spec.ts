import { expect, test } from '@playwright/test'
import { login } from './helpers'

// 핵심 시나리오 3: 고객을 찾아 상세로 들어갔다가 뒤로 오면 검색어와 결과가 그대로다 (06 아키텍처의 캐시 시범과 같은 흐름)
test('고객 검색 → 상세 → 뒤로: 검색어·결과 유지', async ({ page }) => {
  await login(page)
  await page.getByRole('link', { name: '고객·차량' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '고객·차량' })).toBeVisible()

  const search = page.getByRole('searchbox', { name: '고객·차량 검색' })
  await search.fill('정우')
  await expect(page).toHaveURL(/\/customers\?q=/)
  const rows = page.getByRole('main').getByRole('table').getByRole('rowheader')
  await expect(rows).toHaveCount(1)
  await page.getByRole('link', { name: '정우성' }).click()

  await expect(page).toHaveURL('/customers/5')
  await expect(page.getByRole('heading', { level: 2, name: '정우성' })).toBeVisible()

  await page.goBack()
  await expect(search).toHaveValue('정우')
  await expect(rows).toHaveCount(1)
  await expect(page.getByRole('link', { name: '정우성' })).toBeVisible()
})
