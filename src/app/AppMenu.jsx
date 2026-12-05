import { Link, NavLink, matchPath, useLocation } from 'react-router-dom'
import ChagokLogo from '@/features/auth/components/ChagokLogo.jsx'
import AppHeader from '@/app/AppHeader.jsx'
import MenuIcon from '@/app/menuIcons.jsx'
import { PATHS } from '@/app/paths'

// 메뉴 (09 0장, 디자인 v3.0, chagok-frontend#17). 항목은 각 화면의 route.jsx 가 menu 로 선언한 것만(routes.js).
//   mode 'expanded' | 'collapsed' → 왼쪽 사이드바, 'top' → 위쪽 줄 + 탭
//   메뉴 항목이 없는 화면(S-07·S-08)은 route.jsx의 menuGroup으로 묶인 메뉴를 켠다(item.activePaths, 09 0장 D-89)
// 사이드바 개선 (#144 후속):
//   - 위: 로고 + 차곡 / CHAGOK, 접기·펼치기 버튼. 그 아래 [+ 예약 등록](onCreate가 있을 때만 — 연결 안 된 버튼 없음)
//   - 메뉴는 route.jsx menu.group(예약 관리·고객 관리·정비소 관리)으로 묶어 제목을 단다. 접히면 제목 대신 구분선
//   - counts[path] = { value, label, unit }: 메뉴 오른쪽 작은 숫자(08 04 값 그대로, 홈 요약 카드와 같은 값). 0·불러오는 중·실패면 숫자를 두지 않는다.
//     숫자는 화면 읽기에서 빼고(aria-hidden) 링크 이름에 「오늘 예약 3건」처럼 붙인다. 접힌 상태 이름 풍선(data-tip)도 같다
//   - 선택 메뉴는 연한 네이비 바탕 + 네이비 글자(그림자 없음). 둥근 모서리는 그대로
export default function AppMenu({ items, mode, onToggle, counts = {}, onCreate }) {
  const { pathname } = useLocation()
  const groupActive = (item) => (item.activePaths ?? []).some((path) => matchPath(path, pathname) !== null)
  const isActive = (active, item) => active || groupActive(item)
  const countOf = (item) => {
    const c = counts[item.path]
    return c && c.value > 0 ? c : null
  }
  /** 링크 이름: 숫자가 있으면 「예약 현황, 오늘 예약 3건」 */
  const nameOf = (item) => {
    const c = countOf(item)
    return c ? `${item.label}, ${c.label} ${c.value}${c.unit}` : item.label
  }

  if (mode === 'top') {
    return (
      <header className="top-bar">
        <div className="top-bar__row">
          <Brand size={32} />
          <div className="top-bar__right">
            {onCreate && <CreateButton className="top-bar__cta" onClick={onCreate} />}
            <AppHeader variant="top" />
          </div>
        </div>
        {items.length > 0 && (
          <nav className="top-tabs" aria-label="주 메뉴">
            {items.map((item) => {
              const c = countOf(item)
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === PATHS.HOME}
                  className={({ isActive: active }) => (isActive(active, item) ? 'active' : undefined)}
                  aria-label={c ? nameOf(item) : undefined}
                >
                  <MenuIcon name={item.icon} size={18} />
                  {item.label}
                  {c && <span className="menu-count" aria-hidden="true">{c.value}</span>}
                </NavLink>
              )
            })}
          </nav>
        )}
      </header>
    )
  }

  const collapsed = mode === 'collapsed'
  return (
    <aside className={`app-sidebar${collapsed ? ' app-sidebar--collapsed' : ''}`}>
      <div className="sidebar-top">
        <Brand size={collapsed ? 36 : 34} withSub />
        <button
          type="button"
          className="sidebar-toggle"
          aria-expanded={!collapsed}
          aria-label={collapsed ? '메뉴 펼치기' : '메뉴 접기'}
          data-tip={collapsed ? '메뉴 펼치기' : undefined}
          onClick={onToggle}
        >
          <MenuIcon name={collapsed ? 'chevronRight' : 'chevronLeft'} size={18} />
        </button>
      </div>

      {onCreate && <CreateButton className="sidebar-cta" onClick={onCreate} tip={collapsed ? '예약 등록' : undefined} />}

      <nav className="sidebar-nav" aria-label="주 메뉴">
        {groupItems(items).map((group) => (
          <div key={group.key} className="sidebar-group" role={group.title ? 'group' : undefined} aria-label={group.title}>
            {group.title && <p className="sidebar-group__title" aria-hidden="true">{group.title}</p>}
            {group.items.map((item) => {
              const c = countOf(item)
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === PATHS.HOME}
                  className={({ isActive: active }) => `sidebar-item${isActive(active, item) ? ' active' : ''}`}
                  aria-label={collapsed || c ? nameOf(item) : undefined}
                  data-tip={nameOf(item).replace(', ', ' · ')}
                >
                  <MenuIcon name={item.icon} />
                  <span className="sidebar-item__label">{item.label}</span>
                  {c && <span className="menu-count" aria-hidden="true">{c.value}</span>}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="sidebar-foot">
        <AppHeader variant="sidebar" />
      </div>
    </aside>
  )
}

/** order 순서 그대로, 이어지는 같은 group끼리 묶는다(group이 없으면 제목 없는 묶음) */
function groupItems(items) {
  const groups = []
  for (const item of items) {
    const last = groups[groups.length - 1]
    if (last && last.title === item.group) last.items.push(item)
    else groups.push({ key: `${item.group ?? ''}:${item.path}`, title: item.group, items: [item] })
  }
  return groups
}

/** [+ 예약 등록] — 사이드바에서 가장 강한 강조. 접힌 사이드바는 + 만 보이고 이름 풍선 */
function CreateButton({ className, onClick, tip }) {
  return (
    <button type="button" className={className} aria-label="예약 등록" data-tip={tip} onClick={onClick}>
      <span className="menu-plus" aria-hidden="true">+</span>
      <span className="sidebar-item__label">예약 등록</span>
    </button>
  )
}

// 로고를 누르면 홈(S-02)으로 (#144). 로그인한 화면(RequireAuth 안)에만 있으므로 가드를 우회하지 않는다.
// 서비스 관리자 홈(S-10)은 P1 #128이 관리자 화면을 만들 때 정한다.
// withSub: 「차곡」 아래 작은 영문 CHAGOK (사이드바). 접히면 글자를 숨기고 로고만 둔다(로고는 숨기지 않음 — 예전 접힘 버그 #144 후속)
function Brand({ size, withSub = false }) {
  return (
    <Link className="sidebar-brand" to={PATHS.HOME} aria-label="차곡 홈">
      <ChagokLogo size={size} />
      <span className="sidebar-brand__text" aria-hidden="true">
        <b>차곡</b>
        {withSub && <small>CHAGOK</small>}
      </span>
    </Link>
  )
}
