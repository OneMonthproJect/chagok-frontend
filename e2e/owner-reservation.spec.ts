import { expect, test } from '@playwright/test'
import { login, nextWednesday } from './helpers'

// 핵심 시나리오 1·2: 사장이 로그인(약관 동의)해 예약 현황을 보고, 예약을 등록하면 캘린더에 나타난다
test('사장 로그인 — 약관 동의 후 예약 현황 첫 화면', async ({ page }) => {
  await login(page)
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1, name: '예약 현황' })).toBeVisible()
  await expect(page.getByRole('table', { name: /예약 주간 표/ })).toBeVisible()
  // 사장 메뉴: 운영 분석이 보인다
  await expect(page.getByRole('link', { name: '운영 분석' })).toBeVisible()
})

test('예약 등록 — 차량 선택 → 날짜·시각 → 담당 정비사 → 등록하면 그 날 캘린더에 보인다', async ({ page }) => {
  await login(page)
  await page.getByRole('button', { name: '예약 등록' }).first().click()
  const dialog = page.getByRole('dialog', { name: '예약 등록' })
  await expect(dialog).toBeVisible()

  await dialog.getByRole('option', { name: /12가0001/ }).click()
  await expect(dialog.getByRole('option', { name: /12가0001/ })).toHaveAttribute('aria-selected', 'true')
  const date = nextWednesday()
  await dialog.getByRole('textbox', { name: '날짜' }).fill(date)
  await dialog.getByRole('group', { name: '시각' }).getByRole('button', { name: '16:30' }).click()
  await dialog.getByRole('combobox', { name: '담당 정비사' }).selectOption({ label: '김정비' })
  await dialog.getByRole('button', { name: '등록', exact: true }).click()

  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(`/?date=${date}`)
  await expect(page.getByRole('button', { name: '16:30 12가0001 김민수 담당 김정비' })).toBeVisible()
})
