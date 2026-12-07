import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import ReservationListPanel from '@/features/reservation/components/ReservationListPanel.jsx'
import WeekMoveDialog from '@/features/reservation/components/WeekMoveDialog.jsx'
import { formatFullDate, isValidDate, todaySeoul, weekRange } from '@/features/reservation/dates'
import { parseReservationId } from '@/features/reservation/panelFlow'
import { usePeriodReservations } from '@/features/reservation/useDayReservations'
import { useMonthSummary } from '@/features/reservation/useMonthSummary'
import SummaryCards from '@/features/home/components/SummaryCards.jsx'
import CustomerStatsCard from '@/features/home/components/CustomerStatsCard.jsx'
import { useHomeSummary } from '@/features/home/useHomeSummary'
import { useHomeSummaryContext } from '@/features/home/homeSummaryContext'
import { useMe } from '@/features/auth/useMe'
import ShopTodayInfo from '@/features/shop/components/ShopTodayInfo.jsx'
import { useBusinessHours, useShopProfile } from '@/features/shop/useShopData'
import { NAV_STATE, PATHS, QUERY, vehiclePath } from '@/app/paths'
import MenuIcon from '@/app/menuIcons.jsx'
import { emptyDayMessage, listTitle } from './homeText'
import { useItemOptions } from '@/features/maintenance/useItemOptions'
import HomeCalendarCard from './HomeCalendarCard.jsx'
import DateNavigator from '@/features/reservation/components/DateNavigator.jsx'
import HomeReservationPanel from './HomeReservationPanel.jsx'
import HomeCreateModals from './HomeCreateModals.jsx'
import './HomePage.css'

// S-02 홈 — 캘린더(주 #36 · 월 #30, P0-나머지) + 우측 패널(오늘 예약·월 보기에서 고른 날짜의 예약 목록·예약 상세) + 예약 등록·변경 M-02
//   (09 S-02·M-02, F-RSV-01·02·03·04·05·06·07, 디자인 v3.0 Home-Core-TodayList·Home-Week·Home-Month·Modal-Create·Modal-Edit).
// - 날짜는 ?date=YYYY-MM-DD (없거나 잘못되면 오늘, 오늘이면 URL에서 뺌). 새로 고쳐도 같은 날짜.
// - 보기는 ?view=month면 월, ?view=day면 일, 그 밖에는 주 보기(09 S-02 기본 주 보기, #36). 캘린더 카드 오른쪽 위 [일][주][월]로 바꾼다.
//   · 일 보기(chagok-frontend#256, 사용자 요청 2026-12-07): 그날(기본 오늘) 할 일 = 그날 예약 목록(08 15 from=to=그날, 서버 순서·취소 포함)을
//     캘린더 카드 안에 날짜 이동과 함께 보인다. 줄을 누르면 우측 패널이 예약 상세. 「내 담당만」은 주·월과 같다(15 assigneeId).
//     월 보기 그날 목록 패널(?list=day)과 같은 15 조회(같은 날짜·담당)라 따로 부르지 않는다.
//   날짜(?date=)·열린 패널(?reservation=)은 바꿔도 그대로다. 지금 보이는 보기의 API만 부른다.
//   · 주 보기: 그 날짜가 속한 주(월요일 시작)를 08 15로 부르고 카드를 시각 칸에 놓는다. 카드를 누르면 상세 패널. 아래 날짜 목록은 없다.
//   · 월 보기: 그 날짜가 속한 달(08 42 건수), 날짜 칸을 누르면 ?date=가 바뀌고 우측 패널이 그날 목록(08 15, P0-핵심 목록 재사용)이 된다.
//   · "내 담당만" 토글(04 F-RSV-05·09 S-02 「보기 옵션」, docs#146 (c)안, 월 보기 확장 P2-E6 #225): 주·월 같은 자리·이름·동작. 기본 전체, 켜면 ?mine=1.
//     보기 전환·날짜 이동에도 ?mine=1이 남는다. 15에 03 staffId를 assigneeId로 붙인다(화면 필터일 뿐 데이터 권한이 아님, 06).
//     월 보기는 42에 담당 필터가 없어 15(assigneeId)를 받아 날짜별로 센다(monthCount). 월 보기의 그날 목록(15)도 내 담당만.
//     03을 아직 못 받았으면 토글은 잠그고, ?mine=1이면 15를 받을 때까지 부르지 않는다. 03이 실패하면 토글을 끈 채 잠그고 전체를 보인다.
// - 예약 상세 패널은 ?reservation=<id> (#26). 줄을 누르면 열고(기록 하나 추가), 닫기·Esc·뒤로 가기는 쿼리를 지운다.
//   패널 안 [방문 완료](08 18)가 성공하면 S-08(/visits/new?vehicleId=&reservationId=)로, 409면 패널·목록·캘린더 건수(42)·요약을 다시 불러오고 이동하지 않는다.
//   [상세 이동]은 S-07(/vehicles/:vehicleId). [변경]은 M-02 변경 모드(#25).
//   [취소]·[노쇼](08 20·21, #31)는 확인 대화상자를 거친다. 성공·409 모두 패널·목록·캘린더 건수(42)·요약을 다시 불러온다(자동 재전송 없음).
//   [방문 접수]·[정정](08 39·40, #33)도 같다. 접수 뒤에는 패널에 남는다(S-08 이동은 [방문 완료]만). [이력 보기](41)는 패널이 연다.
//   정정의 상태 선택은 사장만이라 03(useMe)의 역할을 패널에 넘긴다(features끼리 import하지 않고 여기서 조립).
// - [예약 등록](머리·빈 날) → M-02 (#25). 차량은 customer의 VehiclePicker, 신규는 M-01(CustomerVehicleFormModal), 항목은 13 —
//   여기서 조립한다(feature끼리 import 금지). 등록·변경되면 그 날짜 목록으로 옮겨 다시 불러온다.
// - 요약 숫자(#28, 08 04): 오늘 예약·오늘 연락할 고객. [보기 →]는 S-04(/targets)로.
//   예약이 바뀌면(등록·변경·취소·노쇼·409) 함께 다시 부른다. 넓은 화면에서는 위에 붙어 있다(sticky, #110 5절).
// - 우측 패널 전환(UI·UX 통합 개선 6절, #110): [오늘 예약] 카드 → ?list=today, 같은 자리 패널이 오늘 예약 목록(08 04 todayReservations,
//   요약 숫자와 같은 응답 — 따로 부르지 않음). 목록·캘린더에서 예약을 누르면 ?reservation=으로 같은 패널이 예약 상세로 바뀐다(list는 지움).
//   카드를 다시 누르면 목록으로 돌아온다. 닫기는 두 쿼리를 함께 지운다. 날짜·보기·선택은 그대로 둔다.
//   주·달 이동(이전·다음·오늘로)은 날짜만 바꾼다 — 패널을 저절로 열지 않고, 열린 「오늘 예약」도 그대로 둔다(그날 목록 패널이 오늘에 오면 「오늘 예약」으로).
// - 머리 가운데 정비소명(08 03 shopName, #110 4절) + 그 옆 오늘 운영시간·정비소 전화·대표자 전화(사장만)(P2-E1 67, chagok-frontend#220).
//   캘린더는 운영시간(69)으로 쉬는 날·영업시간 밖 칸을 표시한다. 운영시간이 없거나 못 읽으면 표시만 빠진다.
// - 사이드바 개선(#144 후속): 메뉴 이름이 「예약 현황」이라 제목도 같다. [+ 예약 등록]은 사이드바(좁은 화면은 위쪽 줄) 하나로 옮겼다 —
//   다른 화면에서 누르면 홈으로 오면서 location.state(NAV_STATE.OPEN_CREATE)로 M-02를 연다(URL·쿼리는 늘리지 않음).
//   요약 숫자(04)는 앱 틀의 공유 요약을 쓴다(사이드바 건수와 같은 값, 한 번만 부름). 틀 밖(단독 테스트)이면 스스로 부른다.
//   고객 집계(P1)는 요약 카드 옆(같은 줄)에 작은 모양으로 둔다.
// - 파일 나눔(#133 R12, 동작 그대로): 이 파일은 쿼리·조회·다시 부르기와 배치만. 캘린더 카드(HomeCalendarCard)·
//   예약 상세 패널(HomeReservationPanel)·예약 등록 M-02+M-01(HomeCreateModals)은 같은 폴더의 파일이 그린다.
// - (#144 후속 2026-12-03) 월 보기에서 고른 날짜의 예약 목록도 캘린더 아래 카드가 아니라 우측 패널(?list=day)에 — 오늘 예약·예약 상세와
//   같은 칸. 패널 머리에 날짜 이동, 줄을 누르면 같은 패널이 상세로, 날짜를 고르면(상세가 열려 있어도) 그날 목록으로. 오늘은 「오늘 예약」(?list=today).
// - 주 보기 드래그 이동(P2-B2b, #198): 「예약」 카드를 30분 칸에 놓으면 확인 대화상자(WeekMoveDialog) → 08 19(일시 + 목록의 version).
//   성공하면 목록·캘린더·요약과 열린 패널을 다시 부른다(등록·변경과 같은 reload). 409 동시 수정·상태 바뀜이면 다시 부르기만 한다.

/** ?view= 값 (09 S-02 일/주/월 전환). 기본(주)은 URL에 넣지 않는다 */
const VIEW_MONTH = 'month'
const VIEW_DAY = 'day' // chagok-frontend#256

/** ?mine= 값 ("내 담당만" 켬). 기본(전체)은 URL에 넣지 않는다 */
const MINE_ON = '1'

/** ?list= 값: 우측 패널을 오늘 예약 목록으로 (#110 6절) */
const LIST_TODAY = 'today'
/** ?list=day — 고른 날짜(오늘 아님)의 예약 목록을 우측 패널에 (#144 후속 2026-12-03) */
const LIST_DAY = 'day'

/** 패널을 목록에서 열었는지(이때만 닫기 = 뒤로 가기). 주소로 바로 들어왔으면 쿼리만 지운다 */
const PANEL_FROM_LIST = 'panelFromList'

// 요약 줄 축소(PC): 아래로 내려가면 세로 여백이 줄어 낮아지고 맨 위로 오면 원래 높이. 두 문턱(내려갈 때 120px, 올라올 때 60px)을 달리 둬서
// 문턱 근처에서 스크롤이 조금 흔들려도 켜졌다 꺼졌다 하지 않는다. 낮아진 만큼 아래 내용 위에 여백을 둬 문서 높이는 그대로(아래 effect) — 스크롤 길이가 안 바뀌어 떨리지 않는다.
const COMPACT_ENTER_Y = 120
const COMPACT_EXIT_Y = 60

export default function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [summaryCompact, setSummaryCompact] = useState(false)
  const summaryRowRef = useRef(null)
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      setSummaryCompact((prev) => (prev ? y > COMPACT_EXIT_Y : y > COMPACT_ENTER_Y))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  // 요약 줄 높이: 보통(펼친) 높이와 줄어든 높이를 재서 CSS 변수로 넘긴다(HomePage.css).
  // --home-summary-delta = 줄어든 만큼(줄어든 동안 .home-main 위 여백 → 문서 높이가 그대로라 스크롤이 떨리지 않음),
  // --home-summary-c = 줄어든 줄 높이(주 캘린더 날짜 머리줄이 붙는 높이). 클래스를 잠깐 뗐다 붙여 재지만 같은 동기 구간이라 화면에는 안 보인다.
  // 좁은 화면(CSS가 줄이지 않음)은 두 높이가 같아 delta 0. 줄어드는 순간 그려지기 전에 맞추려고 layout effect.
  useLayoutEffect(() => {
    const row = summaryRowRef.current
    const layout = row?.parentElement
    if (!row || !layout) return undefined
    const measure = () => {
      const wasCompact = row.classList.contains('is-compact')
      row.classList.add('is-compact')
      const compactHeight = row.offsetHeight
      row.classList.remove('is-compact')
      const fullHeight = row.offsetHeight
      if (wasCompact) row.classList.add('is-compact')
      layout.style.setProperty('--home-summary-c', `${compactHeight}px`)
      layout.style.setProperty('--home-summary-delta', wasCompact ? `${Math.max(0, fullHeight - compactHeight)}px` : '0px')
      layout.style.setProperty('--home-summary-full', `${fullHeight}px`) // 일 보기 캘린더 카드 최소 높이(우측 패널을 주·월과 같은 높이로)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    return () => observer.disconnect()
  }, [summaryCompact])
  const today = todaySeoul()
  const queryDate = searchParams.get(QUERY.DATE)
  const date = isValidDate(queryDate) ? queryDate : today
  const isMonth = searchParams.get(QUERY.VIEW) === VIEW_MONTH
  const isDay = searchParams.get(QUERY.VIEW) === VIEW_DAY
  // 정정 상태 선택(#33)·M-02 담당 기본값·재배정 가능 구간(#37)·"내 담당만"(#36) — 08 03 staffId·role. 한 번만 부른다
  const { me, error: meError } = useMe()
  // P2-E1(67·69): 머리의 오늘 운영 정보와 캘린더 쉬는 칸. 실패하면 그 표시만 빠진다(홈의 다른 칸은 그대로, 오류 안내 없음 — 부가 정보)
  const shopProfile = useShopProfile(me !== null)
  const businessHours = useBusinessHours(me !== null)
  const meFailed = me === null && meError !== null
  const mine = searchParams.get(QUERY.MINE) === MINE_ON && !meFailed // 주·월 모두(#225)
  const reservationId = parseReservationId(searchParams.get(QUERY.RESERVATION)) // undefined면 상세 아님
  // 고른 날짜의 예약 목록은 캘린더 아래 카드가 아니라 우측 패널(오늘 예약·예약 상세와 같은 칸, #144 후속 2026-12-03).
  // 월 보기에서만 연다(주 보기는 주 15가 그 날을 이미 담고 있다). 오늘이면 같은 패널의 「오늘 예약」(04)을 쓰므로 15를 부르지 않는다
  // 「내 담당」이 켜져 있으면 오늘도 그날 목록(15 assigneeId)으로 연다 — 「오늘 예약」(04)은 정비소 전체라 칸 건수와 어긋난다(#225)
  const dayListOpen = isMonth && reservationId === undefined && searchParams.get(QUERY.LIST) === LIST_DAY && (date !== today || mine)
  const mineReady = !mine || me !== null // ?mine=1이면 03 staffId를 받을 때까지 부르지 않는다
  const mineId = mine ? me?.staffId : undefined
  // 그날 목록(15): 월 보기 우측 패널(?list=day)과 일 보기 카드가 같은 조회를 쓴다(#256)
  const { state, reload: reloadList } = usePeriodReservations(date, date, (dayListOpen || isDay) && mineReady, mineId)
  const month = useMonthSummary(date, isMonth && mineReady, mineId)
  const weekPeriod = weekRange(date)
  const week = usePeriodReservations(weekPeriod.from, weekPeriod.to, !isMonth && !isDay && mineReady, mineId)
  const sharedSummary = useHomeSummaryContext()
  const ownSummary = useHomeSummary(sharedSummary === null) // 앱 틀 안이면 부르지 않는다
  const summary = sharedSummary ?? ownSummary
  const todayListOpen = reservationId === undefined && searchParams.get(QUERY.LIST) === LIST_TODAY
  // 「오늘 예약」 패널 + 「내 담당만」(chagok-frontend#264, 사용자 결정 2026-12-07 — #228 리뷰의 「카드로 연 패널은 정비소 전체」를 바꿈):
  // 보기와 관계없이 오늘의 내 담당 예약(15 from=to=오늘 assigneeId)을 보인다. 끄면 04 todayReservations(정비소 전체) 그대로.
  // 위쪽 카드 숫자는 04 전체 요약 그대로라 패널 제목으로 구분한다(「오늘 예약 · 내 담당」).
  const todayMine = usePeriodReservations(today, today, todayListOpen && mine && mineReady, mineId)
  const panelOpen = reservationId !== undefined || todayListOpen || dayListOpen
  const openedFromList = location.state?.[PANEL_FROM_LIST] === true
  const items = useItemOptions()
  const [createOpen, setCreateOpen] = useState(false)
  const [move, setMove] = useState(null) // 주 보기 드래그 이동 확인 { reservation, reservedAt }
  const [panelKey, setPanelKey] = useState(0) // 옮긴 예약의 상세 패널이 열려 있으면 새로 읽게 한다

  // 사이드바·위쪽 줄 [+ 예약 등록](app/AppMenu)이 보낸 요청: M-02를 열고, 새로 고침·뒤로 가기로 다시 열리지 않게 표시를 지운다
  const createRequested = location.state?.[NAV_STATE.OPEN_CREATE] === true
  useEffect(() => {
    if (!createRequested) return
    setCreateOpen(true)
    const rest = { ...location.state }
    delete rest[NAV_STATE.OPEN_CREATE]
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: Object.keys(rest).length > 0 ? rest : null })
  }, [createRequested, location, navigate])

  /** 목록·캘린더(주 15 / 월 42)·요약을 함께 다시 부른다 (예약이 바뀐 뒤). 보이지 않는 보기는 부르지 않는다 */
  function reload() {
    reloadList()
    todayMine.reload()
    month.reload()
    week.reload()
    summary.reload()
  }
  // 비동기 완료 뒤에는 그 사이 바뀐 날짜·기간의 reload를 써야 한다(호출 시점 클로저는 이전 기간을 다시 부른다)
  const reloadRef = useRef(reload)
  reloadRef.current = reload
  const reloadLatest = () => reloadRef.current()

  /** [일]·[주]·[월] 전환: 날짜·패널 쿼리는 그대로 두고 view만 바꾼다(주는 기본이라 뺀다) */
  function changeView(next) {
    const params = new URLSearchParams(searchParams)
    if (next === VIEW_MONTH || next === VIEW_DAY) params.set(QUERY.VIEW, next)
    else params.delete(QUERY.VIEW)
    // 그날 목록 패널(?list=day)은 월 보기 것 — 다른 보기로 가면 지운다(그대로 두면 [월]로 돌아올 때 패널이 다시 열림, PM 리뷰 FE#263)
    if (next !== VIEW_MONTH && params.get(QUERY.LIST) === LIST_DAY) params.delete(QUERY.LIST)
    // 패널을 연 채 보기를 바꾸면 닫기는 뒤로 가기가 아니라 쿼리 지우기(뒤로 가면 이전 보기로 돌아가므로, changeDate와 같은 규칙)
    setSearchParams(params, { replace: true, state: null })
  }

  /**
   * "내 담당만" 켜기·끄기 (주·월, #225). 날짜·보기는 그대로.
   * 월 보기에서 오늘의 목록 패널이 열려 있으면 selectMonthDate와 같은 규칙으로 패널을 바꾼다:
   * 켜면 「오늘 예약」(정비소 전체) → 그날 목록(내 담당), 끄면 그날 목록 → 「오늘 예약」. 그대로 두면 칸 건수와 어긋나거나 패널이 닫힌다
   * (#228 리뷰의 「카드로 연 패널은 정비소 전체」는 chagok-frontend#264에서 바꿈: 「오늘 예약」 패널도 「내 담당」이면 15 assigneeId — todayMine)
   * 토글은 「지금 보는 오늘 목록을 새 필터에 맞춘다」로 정했다 — URL에 카드·칸 중 어디서 열었는지 남기지 않으므로 둘을 가르지 않는다
   */
  function toggleMine() {
    const params = new URLSearchParams(searchParams)
    if (mine) params.delete(QUERY.MINE)
    else params.set(QUERY.MINE, MINE_ON)
    if (isMonth && date === today && reservationId === undefined) {
      const list = params.get(QUERY.LIST)
      if (!mine && list === LIST_TODAY) params.set(QUERY.LIST, LIST_DAY)
      else if (mine && list === LIST_DAY) params.set(QUERY.LIST, LIST_TODAY)
    }
    refreshSummaryIfTodayList(params)
    setSearchParams(params, { replace: true, state: null }) // changeView와 같은 규칙
  }

  function changeDate(next) {
    const params = new URLSearchParams(searchParams)
    if (next === today) params.delete(QUERY.DATE)
    else params.set(QUERY.DATE, next)
    // 날짜 목록 패널이 열린 채 오늘로 오면 같은 패널을 「오늘 예약」으로. 「오늘 예약」은 다른 날로 가도 그대로 둔다
    // (주·달 이동은 날짜만 바꾼다 — 09 S-02, #110 6절. 패널 안 날짜 이동은 selectMonthDate)
    if (params.get(QUERY.LIST) === LIST_DAY && next === today && !mine) params.set(QUERY.LIST, LIST_TODAY)
    refreshSummaryIfTodayList(params)
    // 패널을 연 채 날짜를 바꾸면 닫기는 뒤로 가기가 아니라 쿼리 지우기(뒤로 가면 이전 날짜로 돌아가므로)
    setSearchParams(params, { replace: true, state: null })
  }

  /**
   * 월 보기에서 날짜 고르기(날짜 칸·패널의 날짜 이동). 우측 패널을 그날 예약 목록으로 연다 — 오늘이면 「오늘 예약」, 아니면 그날 목록.
   * 예약 상세가 열려 있어도 날짜를 고르면 같은 패널이 그날 목록으로 바뀐다(#144 후속 2026-12-03).
   * 기록: 패널이 닫혀 있으면 새로 남겨 브라우저 뒤로 가기 한 번에 패널이 닫히고(고르기 전 날짜로), 이미 열려 있으면 바꿔 쓴다.
   * [닫기]는 어느 쪽이든 쿼리만 지워 고른 날짜에 머문다 — 날짜가 바뀌므로 showPanel의 「닫기 = 뒤로 가기」를 쓰지 않는다(changeDate와 같은 이유)
   */
  function selectMonthDate(next) {
    const params = new URLSearchParams(searchParams)
    if (next === today) params.delete(QUERY.DATE)
    else params.set(QUERY.DATE, next)
    params.delete(QUERY.RESERVATION)
    params.set(QUERY.LIST, next === today && !mine ? LIST_TODAY : LIST_DAY) // 목록 패널은 열릴 때 제목으로 초점을 옮긴다. 내 담당이면 오늘도 그날 목록(#225)
    refreshSummaryIfTodayList(params)
    setSearchParams(params, { replace: panelOpen, state: null })
  }

  /** 같은 패널을 연다(이미 열려 있으면 내용만 바꿔 뒤로 가기 한 번에 닫히게) */
  function showPanel(params) {
    if (panelOpen) setSearchParams(params, { replace: true, state: location.state })
    else setSearchParams(params, { state: { [PANEL_FROM_LIST]: true } })
  }

  function openReservation(id) {
    const params = new URLSearchParams(searchParams)
    params.set(QUERY.RESERVATION, String(id))
    params.delete(QUERY.LIST) // 목록에서 골랐으면 같은 패널이 상세로 바뀐다
    showPanel(params)
  }

  /**
   * 공유 요약(04)이 어제 날짜면 사람이 누른 이 시점에 한 번 다시 부른다(#288 m9). 홈을 열어 둔 채 자정을 넘기면
   * 머리·캘린더는 새 날짜인데 「오늘 예약 N건」·오늘 패널은 어제 값으로 남기 때문. 타이머·주기 호출은 두지 않는다(05 POL-125).
   */
  function refreshSummaryIfStale() {
    if (summary.state.kind === 'ok' && summary.state.data.date !== todaySeoul()) summary.reload()
  }
  /** 날짜 칸·날짜 이동·「내 담당」 끄기로 「오늘 예약」 패널(04 todayReservations)을 열 때도 같은 확인을 한다(#288 m9 나머지) */
  function refreshSummaryIfTodayList(params) {
    if (params.get(QUERY.LIST) === LIST_TODAY && !params.has(QUERY.RESERVATION)) refreshSummaryIfStale()
  }

  /** [오늘 예약] 카드: 우측 패널을 오늘 예약 목록으로 (#110 6절) */
  function openTodayList() {
    refreshSummaryIfStale()
    const params = new URLSearchParams(searchParams)
    params.delete(QUERY.RESERVATION)
    params.set(QUERY.LIST, LIST_TODAY)
    showPanel(params)
  }

  function closePanel() {
    if (openedFromList) {
      navigate(-1)
      return
    }
    const params = new URLSearchParams(searchParams)
    params.delete(QUERY.RESERVATION)
    params.delete(QUERY.LIST)
    setSearchParams(params, { replace: true })
  }

  /** 등록·변경 뒤: 그 날짜 목록으로 옮기거나(다른 날) 다시 불러온다(같은 날) */
  function showSaved(saved) {
    const savedDate = saved.reservedAt.slice(0, 10)
    if (savedDate === date) reload()
    else {
      changeDate(savedDate) // 날짜가 바뀌면 목록은 새로 불린다(다른 달·주면 캘린더도)
      month.reload() // 같은 달·주면 조회 기간이 같아 저절로 다시 부르지 않는다. 다른 달·주면 새 기간 응답이 이 요청을 덮는다
      week.reload()
      summary.reload()
      todayMine.reload()
    }
  }

  function handleCreated(saved) {
    setCreateOpen(false)
    showSaved(saved)
  }

  /** 드래그 이동 뒤(성공·409): 목록·캘린더·요약을 다시 부르고, 그 예약의 패널이 열려 있으면 새로 읽는다 */
  function reloadAfterMove(movedId) {
    reloadLatest()
    if (movedId === reservationId) setPanelKey((k) => k + 1)
  }

  /** 409 같은 차량 유효 예약 → 기존 예약 상세 패널 */
  function openExisting(id) {
    setCreateOpen(false)
    openReservation(id)
  }

  return (
    <div className={`home-page${panelOpen ? ' has-panel' : ''}`}>
      <header className="page-header">
        <div>
          <h1>예약 현황</h1>
          <p>{formatFullDate(today)}</p>
        </div>
        {me && (
          <div className="home-shop" aria-label="정비소">
            <MenuIcon name="shop" size={18} />
            <b>{me.shopName}</b>
            <ShopTodayInfo profile={shopProfile.data} />
          </div>
        )}
      </header>

      {/* 요약 줄(요약 카드 + 고객 집계)과 우측 패널은 같은 그리드의 첫 행에서 시작한다(#144). 둘 다 sticky top이 같아서
          요약 줄 높이(줄바꿈·폭·배율)가 바뀌어도 패널을 고정 높이만큼 내려 붙일 필요가 없다 */}
      <div className={`home-layout${isDay ? ' is-day' : ''}`}>
        <div ref={summaryRowRef} className={`home-summary-row${summaryCompact ? ' is-compact' : ''}`}>
          <SummaryCards
            state={summary.state}
            onReload={summary.reload}
            onOpenToday={openTodayList}
            todayActive={todayListOpen}
            onShowTargets={() => navigate(PATHS.TARGETS)}
          />
          {/* P1 고객 집계 (09 S-02, F-STAT-01, #116) — 요약 카드 옆으로 옮김(#144 후속) */}
          <CustomerStatsCard today={today} compact />
        </div>

        <div className="home-main">
          <HomeCalendarCard
            hours={businessHours.data}
            isMonth={isMonth}
            isDay={isDay}
            dayState={state}
            onReloadDay={reloadList}
            onCreate={() => setCreateOpen(true)}
            mine={mine}
            meLoaded={me !== null}
            meFailed={meFailed}
            date={date}
            today={today}
            monthState={month.state}
            weekState={week.state}
            selectedId={reservationId ?? null}
            onToggleMine={toggleMine}
            onChangeView={changeView}
            onSelectDate={changeDate}
            onPickDay={selectMonthDate}
            onSelectReservation={openReservation}
            onReloadMonth={month.reload}
            onReloadWeek={week.reload}
            onMoveReservation={(reservation, reservedAt) => setMove({ reservation, reservedAt })}
          />
        </div>

        {/* 오늘 예약 목록·고른 날짜 목록·예약 상세는 같은 자리(공통 패널 칸)를 쓴다 — 전환해도 너비·높이·위치가 같다(#144) */}
        {panelOpen && (
          <div className="home-panel-slot">
            {dayListOpen && (
              <ReservationListPanel
                title={listTitle(date, today)}
                toolbar={<DateNavigator date={date} today={today} onChange={selectMonthDate} />}
                state={state}
                onClose={closePanel}
                onRetry={reloadList}
                onSelect={openReservation}
                emptyTitle={emptyDayMessage(date, today)}
                emptyAction={date >= today ? { label: '예약 등록', onClick: () => setCreateOpen(true) } : undefined}
                failTitle="예약을 불러오지 못했습니다."
              />
            )}
            {todayListOpen && (
              <ReservationListPanel
                title={mine ? '오늘 예약 · 내 담당' : '오늘 예약'}
                state={mine ? todayMine.state
                  : summary.state.kind === 'ok' ? { kind: 'ok', items: summary.state.data.todayReservations } : summary.state}
                onClose={closePanel}
                onRetry={mine ? todayMine.reload : summary.reload}
                onSelect={openReservation}
                emptyTitle={emptyDayMessage(today, today)}
                emptyAction={{ label: '예약 등록', onClick: () => setCreateOpen(true) }}
                failTitle="오늘 예약을 불러오지 못했습니다."
              />
            )}

            {reservationId !== undefined && (
              <HomeReservationPanel
                key={panelKey}
                reservationId={reservationId}
                hours={businessHours.data}
                items={items}
                login={me}
                onClose={closePanel}
                onConflict={reloadLatest}
                onStatusChanged={reloadLatest}
                onEdited={showSaved}
                onCompleted={(done) => {
                  const params = new URLSearchParams({
                    [QUERY.VEHICLE_ID]: String(done.vehicleId),
                    [QUERY.RESERVATION_ID]: String(done.reservationId),
                  })
                  navigate(`${PATHS.VISIT_NEW}?${params}`)
                }}
                onOpenVehicle={(vehicleId) => navigate(vehiclePath(vehicleId))}
                onOpenReservation={openReservation}
              />
            )}
          </div>
        )}
      </div>

      {move && (
        <WeekMoveDialog
          move={move}
          onMoved={() => reloadAfterMove(move.reservation.reservationId)}
          onConflict={() => reloadAfterMove(move.reservation.reservationId)}
          onClose={() => setMove(null)}
          hours={businessHours.data}
          role={me?.role ?? null}
        />
      )}

      {createOpen && (
        <HomeCreateModals
          initialDate={date}
          items={items}
          login={me}
          hours={businessHours.data}
          onSaved={handleCreated}
          onClose={() => setCreateOpen(false)}
          onOpenExisting={openExisting}
        />
      )}
    </div>
  )
}
