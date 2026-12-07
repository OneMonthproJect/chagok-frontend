import { defineConfig, devices } from '@playwright/test'

// E2E(브라우저로 실제 화면을 끝까지 눌러 보는 테스트) — 개선가이드 프론트_2 02 테스트·품질.
// 백엔드 없이 돌도록 개발 서버를 Mock 모드(VITE_USE_MOCK=true)로 띄운다. 계정은 Mock 시연 계정(비밀번호 1234, 실제 개인정보 없음).
// LIMIT: Mock은 새로 고치면 서버 상태가 처음으로 돌아가므로(features/auth/mocks LIMIT) 로그인 뒤 화면 이동은 e2e/helpers.ts의 nav(앱 안 이동)로 한다.
//        실제 서버·DB 연동은 여기서 보지 않는다(백엔드 db-test가 맡음).
const PORT = 5174
const isCI = !!process.env.CI

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  // 자동 재시도로 흔들리는 테스트를 숨기지 않는다 — 흔들리면 고친다
  retries: 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1440, height: 900 },
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // 로컬에서 Playwright 브라우저를 따로 받지 않았으면 PW_CHANNEL=chrome 으로 설치된 Chrome을 쓴다
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, channel: process.env.PW_CHANNEL || undefined } }],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/login`,
    env: { VITE_USE_MOCK: 'true' },
    reuseExistingServer: !isCI,
    timeout: 60_000,
  },
})
