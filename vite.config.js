import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

// 화면 정적 파일의 보안 헤더 (08 0.1·11 5장, D-97). 공개 배포 서버가 없어(D-87) 빌드 결과를 띄우는 `vite preview`에만 붙인다.
// 개발 서버(HMR)는 인라인 스크립트·웹소켓을 써서 이 CSP와 맞지 않으므로 그대로 둔다.
// LIMIT: 실제 배포 서버에는 아직 없다(설정만, 실환경 검증 미완 — D-97 PM 조건). 배포 방식(리버스 프록시 / 백엔드가 dist 서빙)이 정해지면 같은 값을 그 서버에 옮기고 확인한다(11 5장).
// LIMIT: `connect-src 'self'`라 VITE_API_BASE_URL을 다른 출처(예: 별도 API 도메인)로 두면 브라우저가 API 호출을 막는다. 그 경우 그 출처를 connect-src에 더하고
//        백엔드 CORS 허용 출처(chagok.cors.allowed-origins)도 함께 맞춘다 — 배포 방식이 정해질 때 다시 확인(chagok-frontend#190 PM 사후 리뷰).
// 외부 자원은 Pretendard 글꼴(cdn.jsdelivr.net, index.html)뿐이다. 외부 스크립트·자원을 더하면 여기 출처를 함께 더한다.
export const STATIC_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://cdn.jsdelivr.net",
  "font-src 'self' https://cdn.jsdelivr.net",
  "img-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

export const STATIC_SECURITY_HEADERS = {
  'Content-Security-Policy': STATIC_CSP,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}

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
  }
})
