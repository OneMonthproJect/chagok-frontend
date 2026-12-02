import DateNavigator from '@/features/reservation/components/DateNavigator.jsx'
import ReservationList from '@/features/reservation/components/ReservationList.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { emptyDayMessage, listTitle } from './homeText'
import mascotLaptop from './assets/home-mascot-laptop.png'
import Skeleton from '@/shared/ui/Skeleton.jsx'

// S-02 월 보기 아래 고른 날짜의 예약 목록 카드(08 15) (#133 R12에서 HomePage.jsx에서 나눔, 동작 그대로).
// 오늘이면 HomePage가 그리지 않는다(우측 패널의 오늘 예약 목록과 겹침, #144 후속).
// props: ref(카드 — 날짜 이동으로 오늘에 오면 초점을 패널로 옮길지 HomePage가 본다), date, today, state(useDayReservations),
//   selectedId, onChangeDate, onRetry, onSelect, onCreate
export default function HomeDayListCard({ ref, date, today, state, selectedId, onChangeDate, onRetry, onSelect, onCreate }) {
  return (
    <section className="home-card" aria-labelledby="home-list-title" ref={ref}>
      <div className="home-card__head">
        <div>
          <h2 id="home-list-title" className="home-card__title">{listTitle(date, today)}</h2>
          <p className="home-card__sub">시각순</p>
        </div>
        <DateNavigator date={date} today={today} onChange={onChangeDate} />
      </div>

      <div className="home-card__body" aria-busy={state.kind === 'loading'}>
        {state.kind === 'loading' && <Skeleton label="예약을 불러오는 중…" />}

        {state.kind === 'error' && (
          <ErrorNotice title="예약을 불러오지 못했습니다." error={state.error} onRetry={onRetry} />
        )}

        {state.kind === 'ok' && state.items.length === 0 && (
          <EmptyState
            title={emptyDayMessage(date, today)}
            illustration={<img className="home-empty__mascot" src={mascotLaptop} alt="" />}
            action={date >= today ? { label: '예약 등록', onClick: onCreate } : undefined}
          />
        )}

        {state.kind === 'ok' && state.items.length > 0 && (
          <ReservationList
            items={state.items}
            label={listTitle(date, today)}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        )}
      </div>
    </section>
  )
}
