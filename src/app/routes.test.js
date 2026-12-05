// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

// 실제 앱처럼 app/routes(모든 pages/*/route.jsx)를 먼저 불러도 모듈을 읽는 중에 오류가 없어야 한다.
// 화면이 app/routes를 다시 import하면 순환이 생기므로, 모듈 최상단에서 appRoutes·menu를 읽으면 여기서 실패한다
// (#28에서 HomePage가 그렇게 해 개발 서버 홈이 빈 화면이 된 적이 있음).
describe('app/routes 불러오기', () => {
  it('모든 화면 라우트를 순환 없이 모으고, 메뉴는 예약 관리(예약 현황) · 고객 관리(고객·차량 · 재점검 대상) 순서 (#144 후속)', async () => {
    const { adminRoutes, appRoutes, publicRoutes, menu } = await import('@/app/routes')
    expect(publicRoutes.map((r) => r.path)).toContain('/login')
    expect(appRoutes.map((r) => r.path)).toContain('/')
    // (P1) S-10은 서비스 관리자 라우트로만(업무 라우트·메뉴에 없음, #128 31-b). 목록·개설 두 화면을 한 라우트 아래에(#187)
    expect(adminRoutes.map((r) => r.path)).toEqual(['/admin/*'])
    expect(appRoutes.map((r) => r.path)).not.toContain('/admin')
    expect(menu.map((m) => m.path)).not.toContain('/admin')
    expect(menu.map((m) => [m.group, m.label])).toEqual([
      ['예약 관리', '예약 현황'],
      ['고객 관리', '고객·차량'],
      ['고객 관리', '재점검 대상'],
      ['정비소 관리', '오늘 운영 브리핑'], // P1-보완 04 (사장 전용)
      ['정비소 관리', '운영 분석'], // P1-보완 04 (사장 전용)
      ['정비소 관리', '재고관리'], // S-14 P2-E4 1단계 (사장 전용, chagok-docs#335 확정값 2)
      ['정비소 관리', '정비소 설정'],
    ])
  })

  it('(P1) 사장 전용 화면은 S-09·오늘 운영 브리핑·운영 분석(P1-보완 04)·재고관리(S-14 P2-E4) — 라우트·메뉴 모두 OWNER (#134, 09 S-09, chagok-docs#315 ⑯·#335)', async () => {
    const { appRoutes, menu } = await import('@/app/routes')
    expect(appRoutes.filter((r) => r.roles).map((r) => [r.path, r.roles])).toEqual([['/settings', ['OWNER']], ['/insights', ['OWNER']], ['/briefing', ['OWNER']], ['/inventory', ['OWNER']]])
    expect(menu.find((m) => m.path === '/settings').roles).toEqual(['OWNER'])
    expect(menu.find((m) => m.path === '/insights').roles).toEqual(['OWNER'])
    expect(menu.find((m) => m.path === '/briefing').roles).toEqual(['OWNER'])
    expect(menu.find((m) => m.path === '/inventory').roles).toEqual(['OWNER'])
  })
})
