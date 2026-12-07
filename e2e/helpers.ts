import { expect, type Page } from '@playwright/test'

/** Mock 시연 계정 (features/auth/mocks — 07 7.1 시드와 같은 가상 계정, 비밀번호 1234) */
export const OWNER = 'owner_a'
export const MECHANIC = 'mech_a'

/** 로그인. 사장 시드 계정은 약관 동의 단계(08 0.6)를 거친다 */
export async function login(page: Page, loginId: string = OWNER) {
  await page.goto('/login')
  await page.getByLabel(/아이디/).fill(loginId)
  await page.locator('#login-pw').fill('1234')
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  if (loginId.startsWith('owner')) {
    await page.getByText('[필수] 차곡 서비스 이용약관에 동의합니다').click()
    await page.getByRole('button', { name: '동의하고 시작하기' }).click()
  }
  await expect(page).not.toHaveURL(/\/login/)
  await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible()
}

/**
 * 앱 안에서 주소만 바꾼다(주소창에 직접 입력한 것과 같은 라우팅). Mock은 새로 고치면 로그인·약관 상태가
 * 처음으로 돌아가므로 page.goto 대신 이것을 쓴다.
 */
export async function nav(page: Page, path: string) {
  await page.evaluate((to) => {
    history.pushState({}, '', to)
    dispatchEvent(new PopStateEvent('popstate'))
  }, path)
}

/** 오늘에서 days일 뒤 이후의 가장 가까운 수요일(YYYY-MM-DD, 브라우저 시간대 기준). 영업일·주말 규칙에 흔들리지 않게 고정 요일을 쓴다 */
export function nextWednesday(days = 2): string {
  const d = new Date(Date.now() + days * 86_400_000)
  while (d.getDay() !== 3) d.setDate(d.getDate() + 1)
  return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
}
