import MonthCalendar from '@/features/reservation/components/MonthCalendar.jsx'
import WeekCalendar from '@/features/reservation/components/WeekCalendar.jsx'

// S-02 「예약 캘린더」 카드 — "내 담당만" 토글(주 보기만)·[주][월] 전환·주/월 캘린더 (#133 R12에서 HomePage.jsx에서 나눔, 동작 그대로).
// 쿼리·조회는 HomePage가 맡고 이 컴포넌트는 그리기만 한다.
// 보기 값은 HomePage의 ?view= 값과 같다('month' = 월, 그 밖 = 주).
// props: isMonth, mine, meLoaded(03을 받았는지 — 아니면 토글 잠금), meFailed(03 실패 — 잠금 이유 안내),
//   date, today, monthState, weekState, selectedId, onToggleMine, onChangeView('week'|'month'), onSelectDate, onPickDay,
//   onSelectReservation, onReloadMonth, onReloadWeek, onMoveReservation(주 보기 드래그 이동, P2-B2b #198)
export default function HomeCalendarCard({
  isMonth,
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
          {!isMonth && (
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
          )}
          <div className="home-view-switch" role="group" aria-label="보기 전환">
            <button type="button" aria-pressed={!isMonth} onClick={() => onChangeView('week')}>주</button>
            <button type="button" aria-pressed={isMonth} onClick={() => onChangeView('month')}>월</button>
          </div>
        </div>
      </div>
      <div className="home-card__body">
        {isMonth ? (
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
