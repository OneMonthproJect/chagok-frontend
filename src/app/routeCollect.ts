// pages/*/route.jsx 를 모아 라우트·메뉴로 나눈다 (chagok-frontend#17, STARTER 07). 화면 없이 테스트하도록 순수 함수로 둔다.
//
// route.jsx 형식 (default export):
//   { path, element, public?, admin?, roles?, menu? }
//   - public: true  → 로그인 없이, AppLayout 밖 (S-01)
//   - admin: true   → (P1) 서비스 관리자만, AdminLayout 안 (S-10, #128). 메뉴에 넣지 않는다(관리자 화면은 하나)
//   - roles: (P1) 이 역할만 여는 화면(S-09 사장). App.jsx가 RequireRole로 감싸 다른 역할이 주소로 열면 S-02로 보내고(#134),
//            메뉴도 이 역할에게만 보인다. 화면 가드는 편의이고 막는 것은 서버다(403, 06 「메뉴·라우팅으로도 막지만」)
//   - menu: { label, order, icon } → 사이드바·위쪽 탭 항목. 라우트가 있는 화면만 메뉴에 보인다(빈 메뉴 없음)
//   - icon: app/menuIcons.jsx 의 이름 ('home' | 'targets' | 'customers' | 'settings')
//   - menu.roles: 메뉴만 이 역할에게 보인다(없으면 라우트의 roles, 그것도 없으면 모두)
//   - menuGroup: 메뉴 항목이 없는 화면이 켤 메뉴의 path (09 0장 D-89: S-07·S-08 → 「고객·차량」). 메뉴 쪽 activePaths로 모은다
//   - menu.group: 사이드바 묶음 제목(예약 관리·고객 관리·정비소 관리, #144 후속). 순서(order)가 이어지는 항목끼리 묶는다. 라우트·권한과 무관

export interface RouteMenu {
  label: string
  order: number
  icon?: string
  roles?: string[]
  group?: string
}

export interface PageRoute {
  path: string
  element: unknown
  public?: boolean
  admin?: boolean
  /** (P1) 이 역할만 여는 화면. 공개·관리자 화면에는 둘 수 없다 */
  roles?: string[]
  menu?: RouteMenu
  menuGroup?: string
}

export interface MenuItem extends RouteMenu {
  path: string
  /** 이 메뉴를 함께 켜는 다른 화면 path (menuGroup으로 이 메뉴를 가리킨 화면). 없으면 키도 없다 */
  activePaths?: string[]
}

export interface CollectedRoutes {
  publicRoutes: PageRoute[]
  appRoutes: PageRoute[]
  adminRoutes: PageRoute[]
  menu: MenuItem[]
}

/** import.meta.glob(eager) 결과 { 파일경로: { default: route } } 를 받는다 */
export function collectRoutes(modules: Record<string, { default?: PageRoute }>): CollectedRoutes {
  const routes = Object.keys(modules)
    .sort()
    .map((file) => {
      const route = modules[file]?.default
      if (!route || typeof route.path !== 'string' || !route.element) {
        throw new Error(`${file}: route.jsx는 { path, element } 를 default export 해야 합니다`)
      }
      return route
    })

  const seen = new Set<string>()
  for (const route of routes) {
    if (seen.has(route.path)) throw new Error(`같은 경로가 두 번 있습니다: ${route.path}`)
    seen.add(route.path)
    if (route.public && route.admin) throw new Error(`${route.path}: public과 admin을 함께 둘 수 없습니다`)
    if (route.roles !== undefined && (route.public || route.admin || !Array.isArray(route.roles) || route.roles.length === 0)) {
      throw new Error(`${route.path}: roles는 로그인한 정비소 화면에만, 역할 하나 이상으로 둡니다`)
    }
  }

  const menuRoutes = routes.filter((r) => !r.public && !r.admin && r.menu)
  const menuPaths = new Set(menuRoutes.map((r) => r.path))
  for (const route of routes) {
    if (route.menuGroup !== undefined && !menuPaths.has(route.menuGroup)) {
      throw new Error(`${route.path}: menuGroup '${route.menuGroup}'에 해당하는 메뉴가 없습니다`)
    }
  }

  const menu = menuRoutes
    .map((r) => {
      const activePaths = routes.filter((x) => x.menuGroup === r.path).map((x) => x.path)
      const menu = r.menu as RouteMenu
      const roles = menu.roles ?? r.roles
      return { path: r.path, ...menu, ...(roles ? { roles } : {}), ...(activePaths.length > 0 ? { activePaths } : {}) }
    })
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label))

  return {
    publicRoutes: routes.filter((r) => r.public),
    appRoutes: routes.filter((r) => !r.public && !r.admin),
    adminRoutes: routes.filter((r) => r.admin),
    menu,
  }
}

/**
 * 지금 역할에게 보일 메뉴. roles가 없는 항목은 늘 보이고, roles가 있는 항목은 그 역할일 때만 보인다.
 * 역할을 아직 모르면(03 응답 전·실패) roles가 있는 항목을 숨긴다 — 사장 전용 메뉴가 정비사에게 잠깐 보이지 않게.
 */
export function menuForRole(items: MenuItem[], role: string | null | undefined): MenuItem[] {
  return items.filter((item) => item.roles === undefined || (role != null && item.roles.includes(role)))
}
