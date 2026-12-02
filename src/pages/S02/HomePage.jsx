import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import DateNavigator from '@/features/reservation/components/DateNavigator.jsx'
import MonthCalendar from '@/features/reservation/components/MonthCalendar.jsx'
import ReservationList from '@/features/reservation/components/ReservationList.jsx'
import ReservationPanel from '@/features/reservation/components/ReservationPanel.jsx'
import ReservationListPanel from '@/features/reservation/components/ReservationListPanel.jsx'
import ReservationFormModal from '@/features/reservation/components/ReservationFormModal.jsx'
import WeekCalendar from '@/features/reservation/components/WeekCalendar.jsx'
import { formatFullDate, isValidDate, todaySeoul, weekRange } from '@/features/reservation/dates'
import { parseReservationId } from '@/features/reservation/panelFlow'
import { useDayReservations, usePeriodReservations } from '@/features/reservation/useDayReservations'
import { useMonthSummary } from '@/features/reservation/useMonthSummary'
import { useReservationPanel } from '@/features/reservation/useReservationPanel'
import SummaryCards from '@/features/home/components/SummaryCards.jsx'
import CustomerStatsCard from '@/features/home/components/CustomerStatsCard.jsx'
import { useHomeSummary } from '@/features/home/useHomeSummary'
import { useHomeSummaryContext } from '@/features/home/homeSummaryContext'
import { useMe } from '@/features/auth/useMe'
import VehiclePicker from '@/features/customer/components/VehiclePicker.jsx'
import CustomerVehicleFormModal from '@/features/customer/components/CustomerVehicleFormModal.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { NAV_STATE, PATHS, QUERY, vehiclePath } from '@/app/paths'
import MenuIcon from '@/app/menuIcons.jsx'
import { appRoutes } from '@/app/routes'
import { emptyDayMessage, listTitle } from './homeText'
import { useServiceItems } from './useServiceItems'
import mascotLaptop from './assets/home-mascot-laptop.png'
import './HomePage.css'

// S-02 홈 — 캘린더(주 #36 · 월 #30, P0-나머지) + 월 보기에서 고른 날짜의 예약 목록 + 예약 상세 패널 + 예약 등록·변경 M-02
//   (09 S-02·M-02, F-RSV-01·02·03·04·05·06·07, 디자인 v3.0 Home-Core-TodayList·Home-Week·Home-Month·Modal-Create·Modal-Edit).
// - 날짜는 ?date=YYYY-MM-DD (없거나 잘못되면 오늘, 오늘이면 URL에서 뺌). 새로 고쳐도 같은 날짜.
// - 보기는 ?view=month일 때만 월 보기, 그 밖에는 주 보기(09 S-02 기본 주 보기, #36). 캘린더 카드 오른쪽 위 [주][월]로 바꾼다.
//   날짜(?date=)·열린 패널(?reservation=)은 바꿔도 그대로다. 지금 보이는 보기의 API만 부른다.
//   · 주 보기: 그 날짜가 속한 주(월요일 시작)를 08 15로 부르고 카드를 시각 칸에 놓는다. 카드를 누르면 상세 패널. 아래 날짜 목록은 없다.
//   · 월 보기: 그 날짜가 속한 달(08 42 건수), 날짜 칸을 누르면 ?date=가 바뀌어 아래 목록(08 15, P0-핵심 목록 재사용)이 그날로 바뀐다.
//   · "내 담당만" 토글(04 F-RSV-05·09 S-02 「보기 옵션」, docs#146 (c)안): 주 보기에서만 보인다. 기본 전체, 켜면 ?mine=1.
//     주 15에 03 staffId를 assigneeId로 붙인다(화면 필터일 뿐 데이터 권한이 아님, 06). 월 보기는 토글이 없고 42·15 모두 정비소 전체다.
//     03을 아직 못 받았으면 토글은 잠그고, ?mine=1이면 주 15를 받을 때까지 부르지 않는다. 03이 실패하면 토글을 끈 채 잠그고 전체를 보인다.
// - 예약 상세 패널은 ?reservation=<id> (#26). 줄을 누르면 열고(기록 하나 추가), 닫기·Esc·뒤로 가기는 쿼리를 지운다.
//   패널 안 [방문 완료](08 18)가 성공하면 S-08(/visits/new?vehicleId=&reservationId=)로, 409면 패널·목록·캘린더 건수(42)·요약을 다시 불러오고 이동하지 않는다.
//   [상세 이동]은 S-07(/vehicles/:vehicleId). [변경]은 M-02 변경 모드(#25).
//   [취소]·[노쇼](08 20·21, #31)는 확인 대화상자를 거친다. 성공·409 모두 패널·목록·캘린더 건수(42)·요약을 다시 불러온다(자동 재전송 없음).
//   [방문 접수]·[정정](08 39·40, #33)도 같다. 접수 뒤에는 패널에 남는다(S-08 이동은 [방문 완료]만). [이력 보기](41)는 패널이 연다.
//   정정의 상태 선택은 사장만이라 03(useMe)의 역할을 패널에 넘긴다(features끼리 import하지 않고 여기서 조립).
// - [예약 등록](머리·빈 날) → M-02 (#25). 차량은 customer의 VehiclePicker, 신규는 M-01(CustomerVehicleFormModal), 항목은 13 —
//   여기서 조립한다(feature끼리 import 금지). 등록·변경되면 그 날짜 목록으로 옮겨 다시 불러온다.
// - 요약 숫자(#28, 08 04): 오늘 예약·오늘 연락할 고객. [보기 →]는 S-04 라우트가 있을 때만(→ /targets).
//   예약이 바뀌면(등록·변경·취소·노쇼·409) 함께 다시 부른다. 넓은 화면에서는 위에 붙어 있다(sticky, #110 5절).
// - 우측 패널 전환(UI·UX 통합 개선 6절, #110): [오늘 예약] 카드 → ?list=today, 같은 자리 패널이 오늘 예약 목록(08 04 todayReservations,
//   요약 숫자와 같은 응답 — 따로 부르지 않음). 목록·캘린더에서 예약을 누르면 ?reservation=으로 같은 패널이 예약 상세로 바뀐다(list는 지움).
//   카드를 다시 누르면 목록으로 돌아온다. 닫기는 두 쿼리를 함께 지운다. 날짜·보기·선택은 그대로 둔다.
//   월 보기 아래 날짜 목록은 고른 날짜의 목록(날짜 이동 포함)이라 그대로 둔다 — 오늘 목록 패널이 그 기능을 다 대신하지 않는다.
//   단 고른 날짜가 오늘이면 아래 목록을 그리지 않고(15도 부르지 않음) 우측 패널의 오늘 예약 목록만 쓴다 — 같은 목록을 두 곳에 두지 않는다(#144 후속).
//   월 보기에서 오늘 칸을 누르거나 아래 목록의 날짜 이동으로 오늘에 오면, 상세 패널이 열려 있지 않을 때 우측 패널을 오늘 예약 목록으로 연다.
//   달 이동(이전·다음 달·오늘로)은 날짜만 바꾼다(패널을 저절로 열지 않음).
// - 머리 가운데 정비소명(08 03 shopName, #110 4절). 영업 상태·영업시간은 00 범위에서 P2라 보이지 않는다.
// - 사이드바 개선(#144 후속): 메뉴 이름이 「예약 현황」이라 제목도 같다. [+ 예약 등록]은 사이드바(좁은 화면은 위쪽 줄) 하나로 옮겼다 —
//   다른 화면에서 누르면 홈으로 오면서 location.state(NAV_STATE.OPEN_CREATE)로 M-02를 연다(URL·쿼리는 늘리지 않음).
//   요약 숫자(04)는 앱 틀의 공유 요약을 쓴다(사이드바 건수와 같은 값, 한 번만 부름). 틀 밖(단독 테스트)이면 스스로 부른다.
//   고객 집계(P1)는 요약 카드 옆(같은 줄)에 작은 모양으로 둔다.

/** ?view= 값 (09 S-02 월/주 전환). 기본(주)은 URL에 넣지 않는다 */
const VIEW_MONTH = 'month'

/** ?mine= 값 ("내 담당만" 켬). 기본(전체)은 URL에 넣지 않는다 */
const MINE_ON = '1'

/** ?list= 값: 우측 패널을 오늘 예약 목록으로 (#110 6절) */
const LIST_TODAY = 'today'

/** 패널을 목록에서 열었는지(이때만 닫기 = 뒤로 가기). 주소로 바로 들어왔으면 쿼리만 지운다 */
const PANEL_FROM_LIST = 'panelFromList'

/**
 * S-04 화면이 있을 때만 [보기 →]를 그린다(연결 안 된 버튼 없음).
 * app/routes는 이 파일(S-02 route.jsx)을 불러오면서 만들어지므로(순환), 모듈을 읽는 시점이 아니라 그릴 때 확인한다.
 */
function hasTargetsPage() {
  return appRoutes.some((route) => route.path === PATHS.TARGETS)
}

export default function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const today = todaySeoul()
  const queryDate = searchParams.get(QUERY.DATE)
  const date = isValidDate(queryDate) ? queryDate : today
  const isMonth = searchParams.get(QUERY.VIEW) === VIEW_MONTH
  // 정정 상태 선택(#33)·M-02 담당 기본값·재배정 가능 구간(#37)·"내 담당만"(#36) — 08 03 staffId·role. 한 번만 부른다
  const { me, error: meError } = useMe()
  const meFailed = me === null && meError !== null
  const mine = !isMonth && searchParams.get(QUERY.MINE) === MINE_ON && !meFailed // 월 보기에서는 쿼리가 남아 있어도 끈 것
  // 월 보기 아래 날짜 목록 카드. 오늘이면 우측 패널의 오늘 예약 목록(04)과 겹치므로 두지 않는다(#144 후속)
  const showDayList = isMonth && date !== today
  const { state, reload: reloadList } = useDayReservations(date, showDayList)
  const month = useMonthSummary(date, isMonth)
  const weekPeriod = weekRange(date)
  const week = usePeriodReservations(weekPeriod.from, weekPeriod.to, !isMonth && (!mine || me !== null), mine ? me?.staffId : undefined)
  const sharedSummary = useHomeSummaryContext()
  const ownSummary = useHomeSummary(sharedSummary === null) // 앱 틀 안이면 부르지 않는다
  const summary = sharedSummary ?? ownSummary
  const reservationId = parseReservationId(searchParams.get(QUERY.RESERVATION)) // undefined면 상세 아님
  const todayListOpen = reservationId === undefined && searchParams.get(QUERY.LIST) === LIST_TODAY
  const panelOpen = reservationId !== undefined || todayListOpen
  const openedFromList = location.state?.[PANEL_FROM_LIST] === true
  const items = useServiceItems()
  const [createOpen, setCreateOpen] = useState(false)
  const [registerQuery, setRegisterQuery] = useState(null) // M-01을 열 때의 검색어 (null = 닫힘)
  const pickVehicleRef = useRef(null) // M-02 안의 차량 선택 함수 (M-01로 새로 등록한 차량을 채울 때)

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
    month.reload()
    week.reload()
    summary.reload()
  }
  // 비동기 완료 뒤에는 그 사이 바뀐 날짜·기간의 reload를 써야 한다(호출 시점 클로저는 이전 기간을 다시 부른다)
  const reloadRef = useRef(reload)
  reloadRef.current = reload
  const reloadLatest = () => reloadRef.current()

  /** [주]·[월] 전환: 날짜·패널 쿼리는 그대로 두고 view만 바꾼다 */
  function changeView(next) {
    const params = new URLSearchParams(searchParams)
    if (next === VIEW_MONTH) params.set(QUERY.VIEW, VIEW_MONTH)
    else params.delete(QUERY.VIEW)
    // 패널을 연 채 보기를 바꾸면 닫기는 뒤로 가기가 아니라 쿼리 지우기(뒤로 가면 이전 보기로 돌아가므로, changeDate와 같은 규칙)
    setSearchParams(params, { replace: true, state: null })
  }

  /** "내 담당만" 켜기·끄기 (주 보기만). 날짜·보기·패널 쿼리는 그대로 */
  function toggleMine() {
    const params = new URLSearchParams(searchParams)
    if (mine) params.delete(QUERY.MINE)
    else params.set(QUERY.MINE, MINE_ON)
    setSearchParams(params, { replace: true, state: null }) // changeView와 같은 규칙
  }

  function changeDate(next) {
    const params = new URLSearchParams(searchParams)
    if (next === today) params.delete(QUERY.DATE)
    else params.set(QUERY.DATE, next)
    // 패널을 연 채 날짜를 바꾸면 닫기는 뒤로 가기가 아니라 쿼리 지우기(뒤로 가면 이전 날짜로 돌아가므로)
    setSearchParams(params, { replace: true, state: null })
  }

  /**
   * 월 보기에서 날짜 고르기(날짜 칸·아래 목록의 날짜 이동). 오늘이면 아래 목록이 없으므로 우측 패널을 오늘 예약 목록으로 연다.
   * 예약 상세가 열려 있으면 changeDate처럼 패널은 그대로 둔다. 기록은 changeDate와 같이 바꿔 쓴다(닫기 = 쿼리 지우기)
   */
  function selectMonthDate(next) {
    if (next !== today) {
      changeDate(next)
      return
    }
    const params = new URLSearchParams(searchParams)
    params.delete(QUERY.DATE)
    if (reservationId === undefined) params.set(QUERY.LIST, LIST_TODAY) // 목록 패널은 열릴 때 제목으로 초점을 옮긴다
    // 상세가 열린 채 아래 목록 안(날짜 이동)에서 오늘로 오면 그 카드가 사라진다 → 초점을 상세 패널 제목으로(#133 R2-b와 같은 방식)
    else if (dayListRef.current?.contains(document.activeElement)) focusPanelRef.current = true
    setSearchParams(params, { replace: true, state: null })
  }

  const dayListRef = useRef(null) // 월 보기 아래 목록 카드
  const focusPanelRef = useRef(false)
  useEffect(() => {
    if (showDayList || !focusPanelRef.current) return
    focusPanelRef.current = false
    document.getElementById('rsv-panel-title')?.focus()
  }, [showDayList])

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

  /** [오늘 예약] 카드: 우측 패널을 오늘 예약 목록으로 (#110 6절) */
  function openTodayList() {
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
    }
  }

  function handleCreated(saved) {
    setCreateOpen(false)
    showSaved(saved)
  }

  /** 409 같은 차량 유효 예약 → 기존 예약 상세 패널 */
  function openExisting(id) {
    setCreateOpen(false)
    openReservation(id)
  }

  function renderVehiclePicker({ value, onChange }) {
    pickVehicleRef.current = onChange
    return <VehiclePicker value={value} onChange={onChange} onRegister={(query) => setRegisterQuery(query ?? '')} />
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
          </div>
        )}
      </header>

      {/* 요약 줄(요약 카드 + 고객 집계)과 우측 패널은 같은 그리드의 첫 행에서 시작한다(#144). 둘 다 sticky top이 같아서
          요약 줄 높이(줄바꿈·폭·배율)가 바뀌어도 패널을 고정 높이만큼 내려 붙일 필요가 없다 */}
      <div className="home-layout">
        <div className="home-summary-row">
          <SummaryCards
            state={summary.state}
            onReload={summary.reload}
            onOpenToday={openTodayList}
            todayActive={todayListOpen}
            onShowTargets={hasTargetsPage() ? () => navigate(PATHS.TARGETS) : undefined}
          />
          {/* P1 고객 집계 (09 S-02, F-STAT-01, #116) — 요약 카드 옆으로 옮김(#144 후속) */}
          <CustomerStatsCard today={today} compact />
        </div>

        <div className="home-main">
          <section className="home-card" aria-labelledby="home-calendar-title">
            <div className="home-card__head">
              <h2 id="home-calendar-title" className="home-card__title">예약 캘린더</h2>
              <div className="home-card__tools">
                {!isMonth && (
                  <label className="home-mine">
                    <button
                      type="button"
                      role="switch"
                      className="home-mine__switch"
                      aria-checked={mine}
                      disabled={me === null}
                      title={meFailed ? '내 계정 정보를 불러오지 못해 쓸 수 없습니다.' : undefined}
                      onClick={toggleMine}
                    >
                      <i aria-hidden="true" />
                    </button>
                    내 담당만
                  </label>
                )}
                <div className="home-view-switch" role="group" aria-label="보기 전환">
                  <button type="button" aria-pressed={!isMonth} onClick={() => changeView('week')}>주</button>
                  <button type="button" aria-pressed={isMonth} onClick={() => changeView(VIEW_MONTH)}>월</button>
                </div>
              </div>
            </div>
            <div className="home-card__body">
              {isMonth ? (
                <MonthCalendar date={date} today={today} state={month.state} onSelectDate={changeDate} onPickDay={selectMonthDate} onReload={month.reload} />
              ) : (
                <WeekCalendar
                  date={date}
                  today={today}
                  state={week.state}
                  selectedId={reservationId ?? null}
                  onSelectDate={changeDate}
                  onSelectReservation={openReservation}
                  onReload={week.reload}
                />
              )}
            </div>
          </section>

          {showDayList && (
            <section className="home-card" aria-labelledby="home-list-title" ref={dayListRef}>
              <div className="home-card__head">
                <div>
                  <h2 id="home-list-title" className="home-card__title">{listTitle(date, today)}</h2>
                  <p className="home-card__sub">시각순</p>
                </div>
                <DateNavigator date={date} today={today} onChange={selectMonthDate} />
              </div>

              <div className="home-card__body" aria-busy={state.kind === 'loading'}>
                {state.kind === 'loading' && <p className="home-state">예약을 불러오는 중…</p>}

                {state.kind === 'error' && (
                  <ErrorNotice title="예약을 불러오지 못했습니다." error={state.error} onRetry={reloadList} />
                )}

                {state.kind === 'ok' && state.items.length === 0 && (
                  <EmptyState
                    title={emptyDayMessage(date, today)}
                    illustration={<img className="home-empty__mascot" src={mascotLaptop} alt="" />}
                    action={date >= today ? { label: '예약 등록', onClick: () => setCreateOpen(true) } : undefined}
                  />
                )}

                {state.kind === 'ok' && state.items.length > 0 && (
                  <ReservationList
                    items={state.items}
                    label={listTitle(date, today)}
                    selectedId={reservationId ?? null}
                    onSelect={openReservation}
                  />
                )}
              </div>
            </section>
          )}
        </div>

        {/* 오늘 예약 목록과 예약 상세는 같은 자리(공통 패널 칸)를 쓴다 — 전환해도 너비·높이·위치가 같다(#144) */}
        {panelOpen && (
          <div className="home-panel-slot">
            {todayListOpen && (
              <ReservationListPanel
                title="오늘 예약"
                state={summary.state.kind === 'ok' ? { kind: 'ok', items: summary.state.data.todayReservations } : summary.state}
                onClose={closePanel}
                onRetry={summary.reload}
                onSelect={openReservation}
                emptyTitle={emptyDayMessage(today, today)}
                emptyAction={{ label: '예약 등록', onClick: () => setCreateOpen(true) }}
                failTitle="오늘 예약을 불러오지 못했습니다."
              />
            )}

            {reservationId !== undefined && (
              <HomeReservationPanel
                reservationId={reservationId}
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

      {createOpen && (
        <ReservationFormModal
          mode="create"
          initialDate={date}
          items={items}
          login={me}
          vehiclePicker={renderVehiclePicker}
          onSaved={handleCreated}
          onClose={() => setCreateOpen(false)}
          onOpenExisting={openExisting}
        />
      )}

      {registerQuery !== null && (
        <CustomerVehicleFormModal
          initialQuery={registerQuery}
          context="reservation"
          stacked
          onCreated={(created) => {
            pickVehicleRef.current?.({ vehicleId: created.vehicleId, plateNumber: created.plateNumber, customerId: created.customerId, customerName: created.name })
            setRegisterQuery(null)
          }}
          onClose={() => setRegisterQuery(null)}
        />
      )}
    </div>
  )
}

/**
 * 패널이 열렸을 때만 17을 부른다. 409 뒤에는 목록도 다시 불러 같은 상태를 보인다(목록·패널이 어긋나지 않게).
 * [변경] → M-02 변경 모드: 패널이 읽은 예약(version·담당 포함)으로 열고, 저장되면 패널·목록을 다시 불러온다.
 * M-02의 409(같은 차량 유효 예약·담당 중복)에서 [기존/겹친 예약 보기] → 그 예약의 패널로 바꾼다(#37).
 */
function HomeReservationPanel({ reservationId, items, login, onClose, onConflict, onStatusChanged, onCompleted, onEdited, onOpenVehicle, onOpenReservation }) {
  const role = login?.role ?? null // 정정 대화상자의 상태 선택(#33)
  const panel = useReservationPanel(reservationId)
  const [editTarget, setEditTarget] = useState(null)

  async function complete() {
    const result = await panel.complete()
    if (result.kind === 'completed') onCompleted(result.data)
    else if (result.kind === 'conflict') onConflict()
  }

  /** [취소]·[노쇼] 확인 뒤 (#31). 패널은 hook이 다시 읽고, 목록·요약은 바뀌었거나(성공) 어긋났을 수 있어(409) 다시 부른다 */
  async function changeStatus(action) {
    const result = await panel.changeStatus(action)
    if (result.kind === 'changed') onStatusChanged()
    else if (result.kind === 'conflict') onConflict()
  }

  /** [방문 접수]·[정정] (#33). 결과는 패널(대화상자)이 쓰고, 여기서는 목록·요약만 맞춘다 */
  async function start(body, options) {
    const result = await panel.start(body, options)
    if (result.kind === 'changed') onStatusChanged()
    else if (result.kind === 'conflict') onConflict()
    return result
  }

  async function correct(body, options) {
    const result = await panel.correct(body, options)
    if (result.kind === 'changed') onStatusChanged()
    else if (result.kind === 'conflict') onConflict()
    return result
  }

  function openEdit(data) {
    setEditTarget({
      reservationId: data.reservation.reservationId,
      version: data.reservation.version,
      reservedAt: data.reservation.reservedAt,
      purpose: data.reservation.purpose,
      vehicle: { vehicleId: data.vehicle.vehicleId, plateNumber: data.vehicle.plateNumber, customerName: data.customer.name },
      assignee: data.reservation.assignee ?? null,
    })
  }

  return (
    <>
      <ReservationPanel
        panel={panel}
        role={role}
        onClose={onClose}
        onComplete={complete}
        onEdit={openEdit}
        onStatusChange={changeStatus}
        onStart={start}
        onCorrect={correct}
        onOpenVehicle={onOpenVehicle}
      />
      {editTarget && (
        <ReservationFormModal
          mode="edit"
          target={editTarget}
          items={items}
          login={login}
          onSaved={(saved) => {
            setEditTarget(null)
            panel.reload()
            onEdited(saved)
          }}
          onClose={() => setEditTarget(null)}
          onOpenExisting={(id) => {
            setEditTarget(null)
            onOpenReservation(id)
          }}
        />
      )}
    </>
  )
}
