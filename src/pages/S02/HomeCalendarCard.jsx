import DateNavigator from '@/features/reservation/components/DateNavigator.jsx'
import MonthCalendar from '@/features/reservation/components/MonthCalendar.jsx'
import ReservationList from '@/features/reservation/components/ReservationList.jsx'
import WeekCalendar from '@/features/reservation/components/WeekCalendar.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import { dayTodoTitle, emptyDayMessage } from './homeText'

// S-02 「예약 캘린더」 카드 — "내 담당만" 토글(주·월 같은 자리, P2-E6 #225)·[주][월] 전환·주/월 캘린더 (#133 R12에서 HomePage.jsx에서 나눔, 동작 그대로).
// 쿼리·조회는 HomePage가 맡고 이 컴포넌트는 그리기만 한다.
// 보기 값은 HomePage의 ?view= 값과 같다('month' = 월, 'day' = 일, 그 밖 = 주). [일][주][월] 순서(chagok-frontend#256).
// 일 보기: 날짜 이동 + 그날 예약 목록(15, 서버 순서 그대로). 불러오는 중·실패(다시 시도)·빈 날(09 5장 문구, 오늘·이후면 [예약 등록])을 여기서 그린다.
//   props: isDay, dayState({ kind } — usePeriodReservations), onReloadDay, onCreate
// props: isMonth, mine, meLoaded(03을 받았는지 — 아니면 토글 잠금), meFailed(03 실패 — 잠금 이유 안내),
//   date, today, monthState, weekState, selectedId, onToggleMine, onChangeView('week'|'month'), onSelectDate, onPickDay,
//   onSelectReservation, onReloadMonth, onReloadWeek, onMoveReservation(주 보기 드래그 이동, P2-B2b #198)
export default function HomeCalendarCard({
  isMonth,
  isDay = false,
  dayState = { kind: 'loading' },
  onReloadDay,
  onCreate,
  mine,
  meLoaded,
  meFailed,
  date,
  today,
  monthState,
  weekState,
  selectedId,
  onToggleMine,
  onChangeView,
  onSelectDate,
  onPickDay,
  onSelectReservation,
  onReloadMonth,
  onReloadWeek,
  onMoveReservation,
  hours = null, // P2-E1 69 — 쉬는 날·영업시간 밖 표시(없으면 표시 안 함)
}) {
  return (
    <section className="home-card" aria-labelledby="home-calendar-title">
      <div className="home-card__head">
        <h2 id="home-calendar-title" className="home-card__title">예약 캘린더</h2>
        <div className="home-card__tools">
          <label className="home-mine">
            <button
              type="button"
              role="switch"
              className="home-mine__switch"
              aria-checked={mine}
              disabled={!meLoaded}
              title={meFailed ? '내 계정 정보를 불러오지 못해 쓸 수 없습니다.' : undefined}
              onClick={onToggleMine}
            >
              <i aria-hidden="true" />
            </button>
            내 담당만
          </label>
          <div className="home-view-switch" role="group" aria-label="보기 전환">
            <button type="button" aria-pressed={isDay} onClick={() => onChangeView('day')}>일</button>
            <button type="button" aria-pressed={!isMonth && !isDay} onClick={() => onChangeView('week')}>주</button>
            <button type="button" aria-pressed={isMonth} onClick={() => onChangeView('month')}>월</button>
          </div>
        </div>
      </div>
      <div className="home-card__body">
        {isDay ? (
          <DayTodo date={date} today={today} state={dayState} selectedId={selectedId} onSelectDate={onSelectDate}
            onSelectReservation={onSelectReservation} onReload={onReloadDay} onCreate={onCreate} />
        ) : isMonth ? (
          <MonthCalendar date={date} today={today} state={monthState} onSelectDate={onSelectDate} onPickDay={onPickDay} onReload={onReloadMonth} hours={hours} />
        ) : (
          <WeekCalendar
            date={date}
            today={today}
            state={weekState}
            selectedId={selectedId}
            onSelectDate={onSelectDate}
            onSelectReservation={onSelectReservation}
            onReload={onReloadWeek}
            onMoveReservation={onMoveReservation}
            hours={hours}
          />
        )}
      </div>
    </section>
  )
}

/** 일 보기 본문(#256): 날짜 이동 + 「오늘 할 일 n건」 + 그날 예약 목록 */
function DayTodo({ date, today, state, selectedId, onSelectDate, onSelectReservation, onReload, onCreate }) {
  const title = dayTodoTitle(date, today)
  return (
    <div className="home-day">
      <DateNavigator date={date} today={today} onChange={onSelectDate} />
      <h3 className="home-day__title">
        {title}
        {state.kind === 'ok' && <>{' '}<span className="home-day__count">{`${state.items.length}건`}</span></>}
      </h3>
      <div aria-busy={state.kind === 'loading'}>
        {state.kind === 'loading' && <Skeleton label="예약을 불러오는 중…" sizes={[64, 64, 64]} />}
        {state.kind === 'error' && <ErrorNotice title="예약을 불러오지 못했습니다." error={state.error} onRetry={onReload} />}
        {state.kind === 'ok' && state.items.length === 0 && (
          <EmptyState compact title={emptyDayMessage(date, today)}
            action={date >= today && onCreate ? { label: '예약 등록', onClick: onCreate } : undefined} />
        )}
        {state.kind === 'ok' && state.items.length > 0 && (
          <ReservationList items={state.items} label={title} selectedId={selectedId} onSelect={onSelectReservation} />
        )}
      </div>
    </div>
  )
}
