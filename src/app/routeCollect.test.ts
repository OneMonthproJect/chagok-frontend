import { describe, expect, it } from 'vitest'
import { collectRoutes, menuForRole } from '@/app/routeCollect'
import { menuMode } from '@/app/menuMode'

// 앱 골격 (chagok-frontend#17): 라우트 수집·메뉴·메뉴 모양 (화면 없이)
const mod = (route: object) => ({ default: route as never })

describe('collectRoutes', () => {
  it('(P1) admin 라우트는 업무·공개 라우트와 따로 모으고 메뉴에 넣지 않는다 (S-10, #128 31-b)', () => {
    const r = collectRoutes({
      '../pages/S01/route.jsx': mod({ path: '/login', element: 'S01', public: true }),
      '../pages/S02/route.jsx': mod({ path: '/', element: 'S02', menu: { label: '홈', order: 10, icon: 'home' } }),
      '../pages/S10/route.jsx': mod({ path: '/admin', element: 'S10', admin: true, menu: { label: '정비소 관리', order: 90 } }),
    })
    expect(r.adminRoutes.map((x) => x.path)).toEqual(['/admin'])
    expect(r.appRoutes.map((x) => x.path)).toEqual(['/'])
    expect(r.publicRoutes.map((x) => x.path)).toEqual(['/login'])
    expect(r.menu.map((m) => m.path)).toEqual(['/'])
  })

  it('(P1) 라우트 roles(#134): 업무 라우트에 그대로 남고, 메뉴는 menu.roles가 없으면 라우트 roles를 물려받는다', () => {
    const r = collectRoutes({
      '../pages/S02/route.jsx': mod({ path: '/', element: 'S02', menu: { label: '홈', order: 10, icon: 'home' } }),
      '../pages/S09/route.jsx': mod({ path: '/settings', element: 'S09', roles: ['OWNER'], menu: { label: '정비소 설정', order: 90 } }),
    })
    expect(r.appRoutes.find((x) => x.path === '/settings')?.roles).toEqual(['OWNER'])
    expect(r.appRoutes.find((x) => x.path === '/')?.roles).toBeUndefined()
    expect(r.menu.map((m) => [m.path, m.roles])).toEqual([
      ['/', undefined],
      ['/settings', ['OWNER']],
    ])
    expect(menuForRole(r.menu, 'MECHANIC').map((m) => m.path)).toEqual(['/'])
  })

  it.each([
    ['공개 화면', { path: '/login', element: 'S01', public: true, roles: ['OWNER'] }],
    ['관리자 화면', { path: '/admin', element: 'S10', admin: true, roles: ['OWNER'] }],
    ['빈 roles', { path: '/settings', element: 'S09', roles: [] }],
  ])('(P1) roles를 %s에 두면 오류', (_, route) => {
    expect(() => collectRoutes({ '../pages/SX/route.jsx': mod(route) })).toThrow('roles')
  })

  it('(P1) public과 admin을 함께 둔 라우트는 오류', () => {
    expect(() => collectRoutes({ '../pages/S10/route.jsx': mod({ path: '/admin', element: 'S10', admin: true, public: true }) }))
      .toThrow('public과 admin')
  })

  it('공개 라우트와 로그인 라우트를 나누고, 메뉴는 menu를 선언한 화면만 order 순으로', () => {
    const r = collectRoutes({
      '../pages/S05/route.jsx': mod({ path: '/customers', element: 'S05', menu: { label: '고객·차량', order: 30, icon: 'customers' } }),
      '../pages/S01/route.jsx': mod({ path: '/login', element: 'S01', public: true }),
      '../pages/S02/route.jsx': mod({ path: '/', element: 'S02', menu: { label: '홈', order: 10, icon: 'home' } }),
      '../pages/S06/route.jsx': mod({ path: '/customers/:customerId', element: 'S06' }),
    })
    expect(r.publicRoutes.map((x) => x.path)).toEqual(['/login'])
    expect(r.appRoutes.map((x) => x.path)).toEqual(['/', '/customers', '/customers/:customerId'])
    expect(r.menu).toEqual([
      { path: '/', label: '홈', order: 10, icon: 'home' },
      { path: '/customers', label: '고객·차량', order: 30, icon: 'customers' },
    ])
  })

  it('화면이 없으면 메뉴도 비어 있다 (빈 메뉴 항목 없음)', () => {
    const r = collectRoutes({ '../pages/S01/route.jsx': mod({ path: '/login', element: 'S01', public: true, menu: { label: 'x', order: 1 } }) })
    expect(r.menu).toEqual([])
    expect(r.appRoutes).toEqual([])
  })

  it('menuGroup을 둔 화면은 그 메뉴의 activePaths로 모인다 (09 0장 D-89)', () => {
    const r = collectRoutes({
      '../pages/S02/route.jsx': mod({ path: '/', element: 'S02', menu: { label: '홈', order: 10, icon: 'home' } }),
      '../pages/S05/route.jsx': mod({ path: '/customers', element: 'S05', menu: { label: '고객·차량', order: 30, icon: 'customers' } }),
      '../pages/S07/route.jsx': mod({ path: '/vehicles/:vehicleId', element: 'S07', menuGroup: '/customers' }),
      '../pages/S08/route.jsx': mod({ path: '/visits/new', element: 'S08', menuGroup: '/customers' }),
    })
    expect(r.menu).toEqual([
      { path: '/', label: '홈', order: 10, icon: 'home' },
      { path: '/customers', label: '고객·차량', order: 30, icon: 'customers', activePaths: ['/vehicles/:vehicleId', '/visits/new'] },
    ])
  })

  it('menuGroup이 없는 메뉴를 가리키면 바로 알린다', () => {
    expect(() => collectRoutes({
      '../pages/S07/route.jsx': mod({ path: '/vehicles/:vehicleId', element: 'S07', menuGroup: '/customers' }),
    })).toThrow(/menuGroup/)
  })

  it('형식이 틀리거나 경로가 겹치면 바로 알린다', () => {
    expect(() => collectRoutes({ '../pages/S02/route.jsx': mod({ element: 'x' }) })).toThrow(/S02/)
    expect(() => collectRoutes({
      '../pages/A/route.jsx': mod({ path: '/', element: 'a' }),
      '../pages/B/route.jsx': mod({ path: '/', element: 'b' }),
    })).toThrow(/두 번/)
  })
})

describe('menuMode (디자인 v3.0 RWD)', () => {
  it('폭으로 정한다: ≥1440 펼침, 1024~1439 접힘, <1024 위쪽 탭', () => {
    expect(menuMode(1920, null)).toBe('expanded')
    expect(menuMode(1440, null)).toBe('expanded')
    expect(menuMode(1366, null)).toBe('collapsed')
    expect(menuMode(1024, null)).toBe('collapsed')
    expect(menuMode(1023, null)).toBe('top')
    expect(menuMode(768, null)).toBe('top')
  })

  it('사용자가 고르면 그 선택을 유지하되, 좁은 화면은 항상 위쪽 탭', () => {
    expect(menuMode(1366, true)).toBe('expanded')
    expect(menuMode(1920, false)).toBe('collapsed')
    expect(menuMode(768, true)).toBe('top')
  })
})

describe('menuForRole (#115, 09 S-09 「정비사에게는 메뉴가 보이지 않는다」)', () => {
  const items = [
    { path: '/', label: '홈', order: 10, icon: 'home' },
    { path: '/settings', label: '설정', order: 90, icon: 'settings', roles: ['OWNER'] },
  ]

  it('roles가 없는 메뉴는 늘, roles가 있는 메뉴는 그 역할일 때만', () => {
    expect(menuForRole(items, 'OWNER').map((i) => i.path)).toEqual(['/', '/settings'])
    expect(menuForRole(items, 'MECHANIC').map((i) => i.path)).toEqual(['/'])
  })

  it('역할을 아직 모르면(03 응답 전·실패) 역할 메뉴를 숨긴다', () => {
    expect(menuForRole(items, null).map((i) => i.path)).toEqual(['/'])
    expect(menuForRole(items, undefined).map((i) => i.path)).toEqual(['/'])
  })
})
