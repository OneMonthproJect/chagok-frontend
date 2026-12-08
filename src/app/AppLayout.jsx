import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import AppMenu from '@/app/AppMenu.jsx'
import { menu } from '@/app/routes'
import { menuForRole } from '@/app/routeCollect'
import { useMe } from '@/features/auth/useMe'
import MeProvider from '@/features/auth/MeProvider.jsx'
import HomeSummaryProvider from '@/features/home/HomeSummaryProvider.jsx'
import { useHomeSummaryContext } from '@/features/home/homeSummaryContext'
import { useMorningAlert } from '@/features/home/useMorningAlert'
import { todaySeoul } from '@/shared/lib/date'
import { menuMode } from '@/app/menuMode'
import { usePrefetchHeavyScreens } from '@/app/usePrefetchHeavyScreens'
import { NAV_STATE, PATHS } from '@/app/paths'
import './AppLayout.css'

// 로그인한 화면의 틀: 메뉴 + 본문 Outlet (09 0장, FRONTEND_STRUCTURE 2장·7장, chagok-frontend#17).
// 사이드바 접힘 선택은 화면 상태에만 둔다(새로 고치면 폭 기준으로 다시 정함, 브라우저 저장소 안 씀).
// 토스트 자리(ToastHost)는 공통 Toast(#18)가 생긴 뒤 더한다.
// 사이드바 개선(#144 후속):
//   - 홈 요약(08 04)을 여기서 한 번 불러(HomeSummaryProvider) 메뉴 건수와 S-02 요약 카드가 같은 값을 쓴다.
//     다시 부르는 때: 홈(S-02)·재점검 대상(S-04)으로 들어올 때(예전처럼 홈에 올 때마다 최신), 예약을 바꾼 화면이 reload()할 때,
//     화면을 옮길 때 마지막 응답 날짜가 오늘(서울)과 다를 때(자정 넘김). 주기적으로 부르거나 실패를 자동 재시도하지 않는다(POL-125).
//   - 무거운 화면(14·57·58)의 첫 응답은 틀이 뜬 뒤 한 번만 미리 받아 서버 캐시를 채운다(usePrefetchHeavyScreens). 주기 호출·재시도 없음(POL-125).
//   - [+ 예약 등록]: 홈이면 그 자리에서, 다른 화면이면 홈으로 옮기며 M-02를 연다(NAV_STATE.OPEN_CREATE, M-02 조립은 S-02 그대로).
//     사장·정비사 모두 보인다(06: 둘 다 예약 등록 가능. 서비스 관리자는 이 틀 밖 AdminLayout). 03 응답을 기다리지 않는다(예전 머리 버튼과 같음).
//   - LIMIT: S-06(동의·비활성화)·S-08(정비 기록)에서 바뀐 「오늘 연락할 고객」은 홈·재점검 대상에 들어갈 때 메뉴 건수에 반영된다
//     (주기 호출을 하지 않음, POL-125). 실시간이 필요하면 별도 결정.
export default function AppLayout() {
  return (
    <MeProvider>
      <HomeSummaryProvider>
        <AppShell />
      </HomeSummaryProvider>
    </MeProvider>
  )
}

function AppShell() {
  const width = useViewportWidth()
  const [userExpanded, setUserExpanded] = useState(null)
  const mode = menuMode(width, userExpanded)
  // 역할별 메뉴(S-09는 사장만, #115). 03은 로그인 가드(RequireAuth)가 한 번 불러 MeProvider로 넘기고 머리·메뉴·화면이 같이 쓴다
  // (#133 R8, 07-1 B안 — 새로 고침당 1회). 가드 밖에서 이 틀만 그리면(화면 단독 시험) MeProvider가 직접 부른다.
  const { me } = useMe()
  const items = menuForRole(menu, me?.role)
  const location = useLocation()
  const navigate = useNavigate()
  const summary = useHomeSummaryContext()
  useSummaryRefresh(location.pathname, summary)
  // 사장 아침 알림 (F-NTF-01, #115): 탭이 열려 있는 동안 하루 1회. 누르면 S-04.
  // 04는 알림 차례일 때 그 훅이 따로 한 번 부른다(하루 1회라 공유 요약을 기다리거나 다시 부르게 하지 않음)
  useMorningAlert(me?.role === 'OWNER', () => navigate(PATHS.TARGETS))
  // 무거운 화면(14·57·58)의 첫 응답을 미리 받아 서버 캐시를 채운다 — 화면을 열 때 바로 뜬다
  usePrefetchHeavyScreens(me?.role)

  const data = summary?.state.kind === 'ok' ? summary.state.data : null
  const counts = data
    ? {
        [PATHS.HOME]: { value: data.todayReservationCount, label: '오늘 예약', unit: '건' },
        [PATHS.TARGETS]: { value: data.todayContactCount, label: '오늘 연락할 고객', unit: '명' },
      }
    : {}

  function openCreate() {
    const state = { [NAV_STATE.OPEN_CREATE]: true }
    if (location.pathname === PATHS.HOME) {
      navigate({ pathname: PATHS.HOME, search: location.search }, { replace: true, state: { ...location.state, ...state } })
    } else {
      navigate(PATHS.HOME, { state })
    }
  }

  return (
    <div className="app-shell">
      {/* 본문 바로가기 (WCAG 2.4.1 블록 건너뛰기, 개선가이드 프론트_2 05 접근성): 키보드 첫 Tab에 나타나고, 누르면 메뉴 11개를 건너뛰어 본문으로 */}
      <a className="skip-link" href="#main-content">본문 바로가기</a>
      <AppMenu
        items={items}
        mode={mode}
        onToggle={() => setUserExpanded(mode !== 'expanded')}
        counts={counts}
        onCreate={openCreate}
      />
      <main id="main-content" tabIndex={-1} className={`app-main app-main--${mode}`}>
        <Outlet />
      </main>
    </div>
  )
}

/**
 * 홈·재점검 대상에 들어올 때·날짜가 바뀌었을 때 공유 요약을 다시 부른다. 첫 화면은 Provider가 이미 부르므로 건너뛴다.
 * 이전 경로와 비교한다 — 개발 모드 StrictMode가 effect를 두 번 돌려도 같은 경로면 다시 부르지 않는다
 */
function useSummaryRefresh(pathname, summary) {
  const prevPathRef = useRef(pathname)
  const summaryRef = useRef(summary)
  summaryRef.current = summary
  useEffect(() => {
    if (prevPathRef.current === pathname) return
    prevPathRef.current = pathname
    const current = summaryRef.current
    if (!current) return
    const stale = current.state.kind === 'ok' && current.state.data.date !== todaySeoul()
    if (pathname === PATHS.HOME || pathname === PATHS.TARGETS || stale) current.reload() // 건수와 같은 숫자를 보이는 두 화면
  }, [pathname])
}

function useViewportWidth() {
  const [width, setWidth] = useState(() => window.innerWidth)
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return width
}
