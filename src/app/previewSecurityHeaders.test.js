import { describe, expect, it } from 'vitest'
import config, { STATIC_CSP, STATIC_SECURITY_HEADERS } from '../../vite.config.js'

// 화면 정적 파일 보안 헤더 (08 0.1, 11 5장, D-97, chagok-frontend#189). 공개 배포 서버가 없어 `vite preview`에만 붙인다.
// 실제 브라우저에서 CSP 위반이 없는지는 PR의 preview 실측으로 본다(이 시험은 설정 값만).
describe('vite preview 보안 헤더 (D-97)', () => {
  const resolved = config({ mode: 'production', command: 'serve' })

  it('preview에는 CSP·nosniff·frame 차단·Referrer-Policy·Permissions-Policy를 붙이고, 개발 서버에는 붙이지 않는다(HMR)', () => {
    expect(resolved.preview.headers).toEqual(STATIC_SECURITY_HEADERS)
    expect(resolved.server.headers).toBeUndefined()
    expect(STATIC_SECURITY_HEADERS['X-Content-Type-Options']).toBe('nosniff')
    expect(STATIC_SECURITY_HEADERS['X-Frame-Options']).toBe('DENY')
    expect(STATIC_SECURITY_HEADERS['Referrer-Policy']).toBe('no-referrer')
    expect(STATIC_SECURITY_HEADERS['Cross-Origin-Opener-Policy']).toBe('same-origin')
    expect(STATIC_SECURITY_HEADERS['Cross-Origin-Resource-Policy']).toBe('same-origin')
  })

  it('CSP: 스크립트는 자기 출처만(인라인·eval 없음), 외부 출처 없음(글꼴도 같은 출처), 액자 차단, Trusted Types 강제', () => {
    const directives = Object.fromEntries(STATIC_CSP.split('; ').map((d) => [d.split(' ')[0], d.split(' ').slice(1)]))
    expect(directives['script-src']).toEqual(["'self'"])
    expect(directives['default-src']).toEqual(["'self'"])
    expect(directives['style-src']).toEqual(["'self'"])
    expect(directives['font-src']).toEqual(["'self'"])
    expect(directives['connect-src']).toEqual(["'self'"])
    expect(directives['object-src']).toEqual(["'none'"])
    expect(directives['frame-ancestors']).toEqual(["'none'"])
    expect(directives['require-trusted-types-for']).toEqual(["'script'"])
    expect(STATIC_CSP).not.toContain('unsafe-inline')
    expect(STATIC_CSP).not.toContain('unsafe-eval')
  })

  it('preview도 개발 서버처럼 /api·/actuator를 백엔드로 넘긴다(같은 출처, CORS 없음)', () => {
    expect(Object.keys(resolved.preview.proxy)).toEqual(['/api', '/actuator'])
    expect(resolved.preview.proxy).toEqual(resolved.server.proxy)
  })
})
