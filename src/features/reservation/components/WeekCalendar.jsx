import { OFF_LABEL, dayOff, slotOff } from '../businessHours'
import { useEffect, useRef, useState } from 'react'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { holidaysOn, uncoveredHolidayNotice } from '@/shared/lib/holidays'
import LicensePlate from '@/shared/ui/LicensePlate.jsx'
import { WEEKDAYS, addDays, formatDayLabel, formatWeekLabel, nowSeoul, weekRange, weekdayIndex } from '../dates'
import { WEEK_END_TIME, WEEK_SLOTS, WEEK_START_TIME, hasItems, nowMarker, placeWeek } from '../weekCalendar'
import { slotCountOf, slotStarts, timeRangeText } from '../slots'
import { dayToneClasses } from '../dayTone'
import { canDragReservation, canDropAt, slotDateTime } from '../weekDrag'
import AssigneeLabel from './AssigneeLabel.jsx'
import { assigneeColorClass } from '../assigneeColor'
import PeriodNavigator from './PeriodNavigator.jsx'
import ReservationStatusBadge from './ReservationStatusBadge.jsx'
import './WeekCalendar.css'

// 홈 주 캘린더 (09 S-02 「주 보기」, 04 F-RSV-05, D-63 B08, chagok-frontend#36). 월 보기는 MonthCalendar(#30).
// - 세로 타임라인: 시간(30분 칸, 위→아래) × 날짜(월요일 시작 7열, 가로). 기본 08:00~20:00(시작 칸 08:00~19:30).
//   표 안 스크롤 없이 전체 높이로 펼쳐 페이지 세로 스크롤로 모든 예약을 본다. 08:00 전 시작 예약은 맨 위 줄,
//   20:00 이후 시작 예약은 맨 아래 줄에 보인다(그 줄에 예약이 있을 때만 줄을 그린다). 예약은 시작 칸 하나만 차지한다.
//   폭이 모자라면(패널이 열린 때 등) 표만 가로로 스크롤하고, 열릴 때 오늘 열이 시간 열 바로 옆에 오도록 맞춘다.
//   위 날짜 머리줄은 페이지를 내리면 위에 붙는다(폭이 충분할 때. 요약 줄 아래: --wcal-sticky-top).
// - 오늘 열은 강조하고, 지금이 08:00~20:00이면 그 칸에 현재 시각선(가로선)을 그린다(렌더할 때 한 번 계산, weekCalendar.nowMarker).
// - 카드: 시각·차량번호·고객명 + 담당 색 띠·이름(AssigneeLabel). 상태는 "예약"이 아닐 때만 배지, 처리 필요 표시.
//   모두 08 15 응답 값 그대로 — 상태를 화면에서 계산하지 않는다.
// - 카드를 누르면 onSelectReservation(id) — 상세 패널은 화면(pages)이 연다. 열린 예약 카드는 aria-current.
// - 주 이동(PeriodNavigator, #83): 이전·다음 주는 그 주 월요일(그 주에 오늘이 있으면 오늘)을, "오늘로"는 오늘을,
//   주 표시를 눌러 고른 날짜는 그 날짜를 onSelectDate로 알린다(그 날짜가 속한 주를 보인다).
// - 빈 칸은 비워 둔다(문구 없음, 09 S-02 빈 상태). 불러오는 중에는 표를 그대로 두고 안내 한 줄.
//   실패하면 안내 + 사람이 누르는 다시 시도(onReload, 05 POL-125 자동 재요청 없음).
// - state: usePeriodReservations(주 from·to)의 상태.
// - 요일·공휴일(#110 9절): 날짜 머리칸에 일요일 빨강·토요일 파랑, 공휴일은 빨강 + 공식 명칭(월 보기와 같은 규칙, dayTone).
// - 드래그 이동(P2-B2b, #198): onMoveReservation을 주면 상태 「예약」 카드를 끌어 30분 칸에 놓을 수 있다(HTML 드래그, 라이브러리 없음).
//   놓을 수 있는 칸·없는 칸(지난 날짜·오늘의 지난 칸·같은 칸·맨 앞/뒤 열) 판정은 weekDrag. 놓으면 onMoveReservation(예약, 새 일시)만 부르고
//   확인·저장(08 19)은 화면이 한다. 표는 저장 전에는 바꾸지 않는다(실패하면 카드가 원래 자리에 그대로).
//   키보드·터치는 지금처럼 카드를 눌러 패널의 [변경]으로 바꾼다(드래그는 마우스 지름길). onMoveReservation이 없으면 끌 수 없다.
// 사용: <WeekCalendar date="2026-11-24" today="2026-11-24" state={week.state} selectedId={4}
//        onSelectDate={...} onSelectReservation={...} onReload={week.reload} />

/** 레인 하나의 가로 위치(칸 안쪽 2px 여백 안에서 1/lanes 폭). 카드 줄(grid)과 이어지는 띠(absolute)가 같은 식을 써서 세로로 맞는다 */
function laneStyle({ lane, lanes }) {
  const width = `(100% - 4px) / ${lanes}`
  return { left: `calc(2px + ${width} * ${lane})`, width: lane < lanes - 1 ? `calc(${width} - 2px)` : `calc(${width})` }
}

/** 예약이 이 칸 아래로 이어지는지 (2칸 이상이고 다음 칸이 표 안) — 카드 아래 모서리를 띠와 붙인다 */
function continuesBelow(r, slot) {
  if (slotCountOf(r) < 2) return false
  const next = slotStarts(r.reservedAt.slice(11, 16), slotCountOf(r))[1]
  return slot === undefined ? next >= WEEK_START_TIME && next < WEEK_END_TIME : next < WEEK_END_TIME
}

function ReservationCard({ reservation, selected, onSelect, drag, lane = null, joined = false }) {
  const r = reservation
  const color = assigneeColorClass(r.assignee) // 색 띠는 라벨과 같은 색 클래스(규칙 한 곳)
  const classes = ['wcal-card']
  if (color) classes.push(color)
  if (r.status === 'CANCELED' || r.status === 'NO_SHOW') classes.push('is-ended')
  if (selected) classes.push('is-selected')
  if (joined) classes.push('is-joined')
  const draggable = drag !== null && canDragReservation(r)
  if (draggable && drag.draggingId === r.reservationId) classes.push('is-dragging')
  const itemClasses = []
  if (draggable) itemClasses.push('wcal__card-item', 'is-draggable')
  if (lane && lane.lane < lane.lanes - 1) itemClasses.push('wcal__card-item--gap')
  // draggable은 카드 버튼이 아니라 감싼 li에 둔다 — 브라우저(Firefox 등)에 따라 button 요소에서는 끌기가 시작되지 않는다(#204 리뷰)
  return (
    <li
      className={itemClasses.length > 0 ? itemClasses.join(' ') : undefined}
      style={lane ? { gridColumn: lane.lane + 1 } : undefined}
      draggable={draggable || undefined}
      onDragStart={
        draggable
          ? (event) => {
              event.dataTransfer.effectAllowed = 'move'
              event.dataTransfer.setData('text/plain', String(r.reservationId))
              drag.start(r)
            }
          : undefined
      }
      onDragEnd={draggable ? drag.end : undefined}
    >
      <button
        type="button"
        className={classes.join(' ')}
        aria-current={selected ? 'true' : undefined}
        data-reservation-id={r.reservationId}
        onClick={() => onSelect(r.reservationId)}
      >
        <span className="wcal-card__time">{timeRangeText(r.reservedAt, slotCountOf(r))}</span>
        <LicensePlate number={r.plateNumber} compact className="wcal-card__plate" />
        <span className="wcal-card__name">{r.customerName}</span>
        <AssigneeLabel assignee={r.assignee} />
        {r.status !== 'RESERVED' && <ReservationStatusBadge status={r.status} />}
        {r.needsAction && <em className="wcal-card__needs-action">처리 필요</em>}
      </button>
    </li>
  )
}

/**
 * 한 칸(시각 × 날짜 또는 맨 위·맨 아래 줄)의 카드들. nowOffset: 현재 시각선의 칸 안 위치(0~1, 위에서 아래).
 * drop: 끄는 중일 때만 { ok, over, onOver, onLeave, onDrop } — ok면 놓을 수 있는 칸, over면 지금 그 위.
 */
/**
 * 2칸 이상 예약의 덩어리 띠(chagok-frontend#220 후속). 칸 안에 absolute로 칸 높이를 꽉 채워, 시작 칸 카드 아래부터 끝 칸까지
 * 칸 경계 없이 한 덩어리로 보이게 한다. kind: 'head'(시작 칸, 카드 뒤에서 카드 아래를 채움) · 'mid' · 'end'(끝 칸, 아래 모서리 둥금).
 * 화면 읽기는 시작 칸 카드의 「10:00~11:30」으로 안다(aria-hidden). 띠를 누르면 그 예약을 연다(마우스 지름길, 키보드는 카드).
 */
function Strips({ strips, lanes, onSelect }) {
  return (
    <ul className="wcal__strips" aria-hidden="true">
      {strips.map(({ r, kind }) => {
        const lane = lanes[r.reservationId] ?? { lane: 0, lanes: 1 }
        const classes = ['wcal__strip', `wcal__strip--${kind}`]
        const color = assigneeColorClass(r.assignee)
        if (color) classes.push(color)
        if (r.status === 'CANCELED' || r.status === 'NO_SHOW') classes.push('is-ended')
        return (
          <li
            key={r.reservationId}
            className={classes.join(' ')}
            style={laneStyle(lane)}
            data-lane={`${lane.lane}/${lane.lanes}`}
            title={`${timeRangeText(r.reservedAt, slotCountOf(r))} ${r.customerName}`}
            onClick={() => onSelect(r.reservationId)}
          />
        )
      })}
    </ul>
  )
}

/** 이 칸에서 덩어리 띠를 그릴 예약: 이어지는 예약(mid·end) + 이 칸에서 시작해 아래로 이어지는 예약(head) */
function stripsOf(items, continued, slot) {
  const strips = []
  for (const r of continued ?? []) {
    const last = slotStarts(r.reservedAt.slice(11, 16), slotCountOf(r)).at(-1)
    strips.push({ r, kind: last === slot || slot === WEEK_SLOTS.at(-1) ? 'end' : 'mid' })
  }
  for (const r of items ?? []) if (continuesBelow(r, slot)) strips.push({ r, kind: 'head' })
  return strips
}

function Cell({ items, continued = null, slot, lanes = {}, selectedId, onSelect, nowOffset = null, isToday = false, drag, drop = null, off = null }) {
  const strips = stripsOf(items, continued, slot)
  const laneCount = Math.max(1, ...[...(items ?? []), ...(continued ?? [])].map((r) => lanes[r.reservationId]?.lanes ?? 1))
  const line = nowOffset === null ? null : <span className="wcal__now" style={{ top: `${nowOffset * 100}%` }} aria-hidden="true" />
  const classes = ['wcal__cell']
  if (isToday) classes.push('is-today')
  if (off) classes.push('is-off') // P2-E1: 영업시간 밖·휴게·휴무 칸 음영 + 화면 읽기 글자
  if (drop) classes.push(drop.ok ? 'is-drop-ok' : 'is-drop-blocked')
  if (drop?.ok && drop.over) classes.push('is-drop-over')
  const dropProps = drop?.ok
    ? {
        onDragOver: (event) => {
          event.preventDefault() // 놓기 허용
          event.dataTransfer.dropEffect = 'move'
          drop.onOver()
        },
        onDragLeave: (event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) drop.onLeave() // 칸 안 카드로 들어갈 때는 그대로
        },
        onDrop: (event) => {
          event.preventDefault()
          drop.onDrop()
        },
      }
    : {}
  return (
    <td className={classes.join(' ')} title={off ? OFF_LABEL[off] : undefined} {...dropProps}>
      {off && <span className="visually-hidden">{OFF_LABEL[off]}</span>}
      {line}
      {strips.length > 0 && <Strips strips={strips} lanes={lanes} onSelect={onSelect} />}
      {items && items.length > 0 && (
        <ul
          className={laneCount > 1 ? 'wcal__cards wcal__cards--lanes' : 'wcal__cards'}
          style={laneCount > 1 ? { gridTemplateColumns: `repeat(${laneCount}, minmax(0, 1fr))` } : undefined}
        >
          {items.map((r) => (
            <ReservationCard
              key={r.reservationId}
              reservation={r}
              selected={r.reservationId === selectedId}
              onSelect={onSelect}
              drag={drag}
              lane={laneCount > 1 ? lanes[r.reservationId] ?? null : null}
              joined={continuesBelow(r, slot)}
            />
          ))}
        </ul>
      )}
    </td>
  )
}

export default function WeekCalendar({
  date,
  today,
  state,
  selectedId = null,
  now = nowSeoul(),
  onSelectDate,
  onSelectReservation,
  onReload,
  onMoveReservation,
  hours = null, // P2-E1 69(선택) — 영업시간 밖·휴게·휴무 칸 표시. 막는 것은 서버 16·19
}) {
  const [dragging, setDragging] = useState(null) // 끄는 중인 예약(15 목록 항목)
  const [overKey, setOverKey] = useState(null) // 지금 끌고 있는 칸 "날짜 시각"
  const drag = onMoveReservation
    ? {
        draggingId: dragging?.reservationId ?? null,
        start: (reservation) => setDragging(reservation),
        end: () => {
          setDragging(null)
          setOverKey(null)
        },
      }
    : null

  const { days, from, to } = weekRange(date)
  const scrollRef = useRef(null)
  const todayInWeek = days.includes(today)
  const alignedLeft = useRef(0)
  // 표가 가로로 넘칠 때(좁은 칸·패널 열림): 주가 바뀌면 오늘 열이 시간 열 바로 옆에 오게 맞춘다. 오늘이 이 주에 없으면 맨 왼쪽.
  // 폭이 바뀔 때(패널 열고 닫기)도 사람이 직접 옮기지 않았다면 다시 맞춘다
  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return undefined
    const align = () => {
      const head = todayInWeek ? scroller.querySelector(`th[data-date="${today}"]`) : null
      const corner = scroller.querySelector('.wcal__corner')
      const left = head && scroller.scrollWidth > scroller.clientWidth ? head.offsetLeft - (corner?.offsetWidth ?? 0) : 0
      scroller.scrollLeft = left
      alignedLeft.current = scroller.scrollLeft
    }
    align()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(() => {
      if (Math.abs(scroller.scrollLeft - alignedLeft.current) < 2) align()
    })
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [from, today, todayInWeek])
  const placement = placeWeek(state.kind === 'ok' ? state.items : [], days)
  const label = formatWeekLabel(from, to)
  const marker = nowMarker(now)
  const showBefore = hasItems(placement.before)
  const showAfter = hasItems(placement.after)
  const holidayNotice = uncoveredHolidayNotice([from, to])

  /** 그 주로 옮길 때 고를 날짜: 그 주에 오늘이 있으면 오늘, 아니면 월요일 */
  function moveWeek(weeks) {
    const target = addDays(from, weeks * 7)
    onSelectDate(weekRange(target).days.includes(today) ? today : target)
  }

  /** 끄는 중일 때 그 칸의 놓기 정보. 맨 위·맨 아래 줄(slot 없음)은 놓을 수 없다 */
  function dropOf(day, slot) {
    if (!drag || !dragging) return null
    const key = `${day} ${slot}`
    // P2-E1: 쉬는 칸(음영)에도 놓을 수 있다 — hours는 홈을 연 때 읽은 69라 낡을 수 있어 막지 않고, 확인창 안내 + 서버 19(400 OUTSIDE_BUSINESS_HOURS)가 판정한다
    const ok = slot !== undefined && canDropAt(dragging, day, slot, now)
    return {
      ok,
      over: overKey === key,
      onOver: () => {
        if (overKey !== key) setOverKey(key)
      },
      onLeave: () => setOverKey((current) => (current === key ? null : current)),
      onDrop: () => {
        const moved = dragging
        drag.end()
        onMoveReservation(moved, slotDateTime(day, slot))
      },
    }
  }

  const cell = (key, byDate, day, slot) => (
    <Cell
      key={`${key}-${day}`}
      items={byDate?.[day]}
      continued={slot ? placement.continued[slot]?.[day] : null}
      slot={slot}
      lanes={placement.lanes}
      selectedId={selectedId}
      onSelect={onSelectReservation}
      nowOffset={marker && slot === marker.slot && day === marker.date ? marker.offset : null}
      isToday={day === today}
      drag={drag}
      drop={dropOf(day, slot)}
      off={slot ? slotOff(day, slot, hours) : dayOff(day, hours)}
    />
  )

  return (
    <div className={`wcal${dragging ? ' is-dragging' : ''}`}>
      <div className="wcal__head">
        <PeriodNavigator
          unit="week"
          label={label}
          date={date}
          today={today}
          onMove={moveWeek}
          onToday={() => onSelectDate(today)}
          onPick={onSelectDate}
          classPrefix="wcal"
        />
      </div>

      {holidayNotice && <p className="wcal__holiday-notice">{holidayNotice}</p>}
      {state.kind === 'loading' && <p className="wcal__status" role="status">예약을 불러오는 중…</p>}
      {state.kind === 'error' && (
        <ErrorNotice title="예약을 불러오지 못했습니다." error={state.error} onRetry={onReload} />
      )}

      <div className="wcal__scroll" ref={scrollRef}>
        <table className="wcal__table" aria-label={`${label} 예약 주간 표`} aria-busy={state.kind === 'loading' || state.refreshing === true}>
          <thead>
            <tr>
              <th scope="col" className="wcal__corner"><span className="visually-hidden">시간</span></th>
              {days.map((day) => {
                const holidays = holidaysOn(day)
                const dayClasses = ['wcal__day', ...dayToneClasses(day, holidays)]
                if (day === today) dayClasses.push('is-today')
                return (
                  <th key={day} scope="col" className={dayClasses.join(' ')} data-date={day}>
                    <span className="visually-hidden">
                      {formatDayLabel(day)}
                      {holidays.map((h) => `, ${h.name}`).join('')}
                      {day === today ? ', 오늘' : ''}
                    </span>
                    <span aria-hidden="true">
                      <span className="wcal__weekday">{WEEKDAYS[weekdayIndex(day)]}</span>
                      <span className="wcal__date">{Number(day.slice(8, 10))}</span>
                      {holidays.map((h) => (
                        <span key={h.name} className="wcal__holiday">{h.name}</span>
                      ))}
                      {dayOff(day, hours) && <span className="wcal__off">{OFF_LABEL[dayOff(day, hours)]}</span>}
                    </span>
                    {dayOff(day, hours) && <span className="visually-hidden">{`, ${OFF_LABEL[dayOff(day, hours)]}`}</span>}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {showBefore && (
              <tr>
                <th scope="row" className="wcal__time wcal__time--edge">08:00 전</th>
                {days.map((day) => cell('before', placement.before, day))}
              </tr>
            )}
            {WEEK_SLOTS.map((slot) => (
              <tr key={slot}>
                <th scope="row" className={`wcal__time${slot.endsWith(':00') ? ' is-hour' : ''}`}>{slot}</th>
                {days.map((day) => cell(slot, placement.slots[slot], day, slot))}
              </tr>
            ))}
            {showAfter && (
              <tr>
                <th scope="row" className="wcal__time wcal__time--edge">20:00 이후</th>
                {days.map((day) => cell('after', placement.after, day))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
