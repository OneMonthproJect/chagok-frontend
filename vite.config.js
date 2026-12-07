import { defineConfig, loadEnv } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

// 화면 정적 파일의 보안 헤더 (08 0.1·11 5장, D-97). 공개 배포 서버가 없어(D-87) 빌드 결과를 띄우는 `vite preview`에만 붙인다.
// 개발 서버(HMR)는 인라인 스크립트·웹소켓을 써서 이 CSP와 맞지 않으므로 그대로 둔다.
// LIMIT: 실제 배포 서버에는 아직 없다(설정만, 실환경 검증 미완 — D-97 PM 조건). 배포 방식(리버스 프록시 / 백엔드가 dist 서빙)이 정해지면 같은 값을 그 서버에 옮기고 확인한다(11 5장).
// LIMIT: `connect-src 'self'`라 VITE_API_BASE_URL을 다른 출처(예: 별도 API 도메인)로 두면 브라우저가 API 호출을 막는다. 그 경우 그 출처를 connect-src에 더하고
//        백엔드 CORS 허용 출처(chagok.cors.allowed-origins)도 함께 맞춘다 — 배포 방식이 정해질 때 다시 확인(chagok-frontend#190 PM 사후 리뷰).
// 외부 자원은 없다(글꼴 Pretendard도 npm 패키지로 함께 빌드해 같은 출처). 외부 스크립트·자원을 더하면 여기 출처를 함께 더한다.
export const STATIC_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  // Trusted Types: innerHTML·eval 같은 위험한 DOM 대입을 브라우저가 막는다(DOM 기반 XSS 차단). 우리 코드·React는 이 대입을 쓰지 않는다
  // (dangerouslySetInnerHTML 0건, 11개 화면을 강제 모드로 돌려 위반 0건 — 개선가이드 프론트_2 07 보안). 새로 쓰면 브라우저 콘솔에 위반이 뜬다
  "require-trusted-types-for 'script'",
].join('; ')

export const STATIC_SECURITY_HEADERS = {
  'Content-Security-Policy': STATIC_CSP,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  // 다른 출처 창(window.open 등)과 창 참조를 끊는다(탭 가로채기·창 간 정보 누출 방지). 우리 화면은 다른 출처 팝업을 쓰지 않는다
  'Cross-Origin-Opener-Policy': 'same-origin',
  // 우리 정적 파일(JS·글꼴·그림)을 다른 출처 페이지가 끌어다 쓰지 못하게 한다
  'Cross-Origin-Resource-Policy': 'same-origin',
}
// LIMIT: HSTS(Strict-Transport-Security)는 HTTPS 배포 서버에서만 뜻이 있어 여기(로컬 http preview)에 두지 않는다. 배포 방식이 정해지면 그 서버에 더한다

// 개발 서버와 preview 서버는 /api·/actuator 요청을 백엔드로 넘긴다 (CORS 설정 없이 같은 주소처럼 사용).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_DEV_PROXY_TARGET || 'http://localhost:8080'
  const proxy = {
    '/api': { target, changeOrigin: true },
    '/actuator': { target, changeOrigin: true },
  }
  return {
    plugins: [react()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      proxy,
    },
    preview: {
      proxy,
      headers: STATIC_SECURITY_HEADERS,
    },
    // 테스트 공통 준비: 서버 상태 캐시를 테스트마다 비운다 (src/test/setup.ts)
    // e2e/는 브라우저 E2E(Playwright, npm run e2e)라 vitest가 집어 가지 않게 뺀다
    test: {
      setupFiles: ['src/test/setup.ts'],
      exclude: [...configDefaults.exclude, 'e2e/**'],
    },
  }
})
