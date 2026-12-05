import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import { BRIEFING_TEXT, STATUS_LABELS, TASK_LABELS, TASK_PAGE_SIZE, relativeDay, taskCountText } from '../insightsFlow'
import InfoTip from './InfoTip.jsx'
import './briefing.css'

// 「오늘 운영 브리핑」 본문 (P1-보완 04, API 57, 사장 전용 — 계약 chagok-docs#317 issuecomment-7344348004). 화면(pages/S13)이 놓는다.
// 배치는 chagok-frontend#226 목업(2026-12-04):
// - 업무 카드 2열: 미처리 예약·재점검 임박·연락 후 미예약·취소 후 미예약·노쇼 후 미예약(서버 순서 그대로 골라 놓음, 5장이라 마지막 카드는 한 줄 전체). 판정 문구는 제목 옆 (?) 툴팁.
//   재점검 도래·미연락은 1건 이상이면 카드 묶음 위 전체 폭 카드(서버 우선순위 2번째라 묻지 않음), 0건이면 아래 요약 바에 「해당 없음」.
// - 카드 목록은 늘 3줄 높이, 한 쪽 3건, 4건 이상이면 카드 머리에 쪽넘김. 서버가 준 줄(최대 20)보다 건수가 많으면 「외 n건」.
// - 건수·판정 문구·순서는 서버 값 그대로(화면이 다시 세지 않음). 상대 기한 뱃지는 서버 오늘과 기준 날짜의 차이를 글자로 바꾼 것.
// - 「향후 7일」: 날짜별 등록 예약 수와 수에 비례한 막대, 가장 적은 날 글자 「적음」(색만으로 구분하지 않음). 「예약 가능」이 아니라는 안내.
// - 각 줄·「외 n건」 주소는 화면이 넘기는 함수로 만든다(features는 app/paths를 모름). 이동만 하고 예약 등록·연락을 저절로 하지 않는다.
// - 실패하면 안내 + 사람이 누르는 다시 불러오기(POL-125).
// P2-E2 57 확장(계약 chagok-docs#335 issuecomment-7406155741, 확정):
// - 머리 「오늘 먼저: {업무 이름} {카드와 같은 건수 글자}」(사용자 결정 2026-12-05) = 서버 topTask(null이면 줄 없음). 누르면 그 업무 카드로 스크롤·초점.
// - 업무 카드에 「노쇼 후 미예약」(서버 순서 그대로 취소 후 미예약 다음). 카드 수가 홀수면 마지막 카드가 한 줄 전체.
// - 요약 바: 오늘 상태별 건수·오늘 연락 수(today 그대로, 다시 세지 않음), 재고 품절·부족(inventory.total 0이면 숨김) + 재고관리(S-14).
// - 향후 7일: closed 날은 「휴무」 글자(색만으로 구분하지 않음). 「적음」은 서버 lowest 그대로(서버가 휴무를 뺌).
// props: state(useBriefing), itemLink(task, item) → 주소|null, taskLink(task) → 주소|null, inventoryLink → 주소|null

const GRID_KEYS = ['PAST_DUE_RESERVATION', 'SOON_NOT_CONTACTED', 'CONTACTED_NO_RESERVATION', 'CANCELED_NOT_REBOOKED', 'NO_SHOW_NOT_FOLLOWED']
const TONES = {
  PAST_DUE_RESERVATION: 'danger',
  DUE_NOT_CONTACTED: 'danger',
  SOON_NOT_CONTACTED: 'warn',
  CONTACTED_NO_RESERVATION: 'caution',
  CANCELED_NOT_REBOOKED: 'muted',
  NO_SHOW_NOT_FOLLOWED: 'muted',
}

const STATUS_ORDER = ['RESERVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELED', 'NO_SHOW']
const taskDomId = (key) => `briefing-task-${key}`

function weekdayOf(date) {
  const [y, m, d] = date.split('-').map(Number)
  return '일월화수목금토'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
}

const monthDay = (date) => `${date.slice(5, 7)}.${date.slice(8, 10)}`

function PersonIcon() {
  return (
    <svg className="briefing-icon" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
      <circle cx="8" cy="7" r="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M2.5 16.5c.6-2.8 2.8-4.5 5.5-4.5s4.9 1.7 5.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M13.5 4.2a3 3 0 0 1 0 5.6M15.5 12.4c1 .8 1.7 2.2 2 4.1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function Chevron() {
  return (
    <svg className="briefing-icon" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M8 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function TaskCard({ task, today, itemLink, taskLink, wide = false }) {
  const titleId = useId()
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil(task.items.length / TASK_PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const rows = task.items.slice(current * TASK_PAGE_SIZE, (current + 1) * TASK_PAGE_SIZE)
  const rest = task.count - task.items.length
  const more = taskLink(task)
  const label = TASK_LABELS[task.key]
  return (
    <section
      id={taskDomId(task.key)}
      tabIndex={-1}
      className={`briefing-task tone-${TONES[task.key]}${wide ? ' is-wide' : ''}${task.count === 0 ? ' is-empty' : ''}`}
      data-key={task.key}
      aria-labelledby={titleId}
    >
      <header className="briefing-task__head">
        <h3 id={titleId} className="briefing-task__label">{label}</h3>
        <InfoTip label={`${label} 기준`} text={task.reason} />
        <div className="briefing-task__side">
          {task.items.length > TASK_PAGE_SIZE && (
            <nav className="briefing-pager" aria-label={`${label} 쪽`}>
              <button type="button" aria-label={BRIEFING_TEXT.PREV_PAGE} disabled={current === 0} onClick={() => setPage(current - 1)}>‹</button>
              <span aria-live="polite">{BRIEFING_TEXT.PAGE(current + 1, pages)}</span>
              <button type="button" aria-label={BRIEFING_TEXT.NEXT_PAGE} disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>›</button>
            </nav>
          )}
          <strong className="briefing-task__count">{taskCountText(task.key, task.count, task.targetCount, task.unit)}</strong>
        </div>
      </header>
      <ul className="briefing-task__items">
        {task.count === 0 && <li className="briefing-task__none">{BRIEFING_TEXT.EMPTY_TASK}</li>}
        {rows.map((item, index) => {
          const to = itemLink(task, item)
          const badge = relativeDay(task.key, item.date, today)
          const body = (
            <>
              <PersonIcon />
              <span className="briefing-row__who">{[item.customerName, item.plateNumber].filter(Boolean).join(' · ')}</span>
              <span className="briefing-row__date">{monthDay(item.date)}</span>
              {badge && <span className={`briefing-badge tone-${badge.tone}`}>{badge.text}</span>}
              {to && <Chevron />}
            </>
          )
          return (
            <li key={`${item.reservationId ?? ''}-${item.vehicleId ?? ''}-${item.customerId}-${index}`} className="briefing-row">
              {to ? <Link to={to}>{body}</Link> : <span className="briefing-row__static">{body}</span>}
            </li>
          )
        })}
      </ul>
      {rest > 0 && (
        <p className="briefing-task__more">{more ? <Link to={more}>{BRIEFING_TEXT.MORE(rest)}</Link> : BRIEFING_TEXT.MORE(rest)}</p>
      )}
    </section>
  )
}

function FirstTask({ task }) {
  const go = () => {
    const el = document.getElementById(taskDomId(task.key))
    el?.scrollIntoView?.({ block: 'center' })
    el?.focus({ preventScroll: true })
  }
  return (
    <p className="briefing-first" data-key={task.key}>
      <span className="briefing-first__label">{BRIEFING_TEXT.FIRST}</span>
      <button type="button" className="briefing-first__go" onClick={go}>
        {BRIEFING_TEXT.FIRST_TASK(TASK_LABELS[task.key], taskCountText(task.key, task.count, task.targetCount, task.unit))} <span aria-hidden="true">↓</span>
      </button>
    </p>
  )
}

function SummaryBar({ due, todayTask, today, inventory, taskLink, inventoryLink }) {
  const dueLink = due ? taskLink(due) : null
  const todayLink = todayTask ? taskLink(todayTask) : null
  return (
    <div className="briefing-bar">
      {due && (
        <p className="briefing-bar__item" data-key={due.key}>
          {due.count === 0 ? (
            <>
              <span className="briefing-bar__icon is-ok" aria-hidden="true">✓</span>
              {BRIEFING_TEXT.DUE_NONE}
            </>
          ) : (
            <>
              <span className="briefing-bar__icon is-alert" aria-hidden="true">!</span>
              {dueLink ? (
                <Link to={dueLink}>{BRIEFING_TEXT.DUE_SOME(taskCountText(due.key, due.count, due.targetCount, due.unit))}</Link>
              ) : (
                BRIEFING_TEXT.DUE_SOME(taskCountText(due.key, due.count, due.targetCount, due.unit))
              )}
            </>
          )}
        </p>
      )}
      {todayTask && (
        <p className="briefing-bar__item briefing-bar__today" data-key={todayTask.key}>
          <svg className="briefing-icon" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
            <rect x="3" y="4.5" width="14" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M3 8.5h14M7 3v3M13 3v3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span>{BRIEFING_TEXT.TODAY(todayTask.count)}</span>
          {/* LIMIT: chagok-backend#233(57 확장) 머지 전 서버 응답에는 today·inventory·days[].closed가 없다 — 그동안 칸을 숨기고(closed는 휴무 아님),
              BE#233 머지 뒤 이 가드를 지운다(타입은 계약대로 필수, PR 본문 「단순화 기록」) */}
          {today && (
            <span className="briefing-bar__status">
              <span className="visually-hidden">{`${BRIEFING_TEXT.TODAY_STATUS}: `}</span>
              {STATUS_ORDER.map((key) => `${STATUS_LABELS[key]} ${today.byStatus[key]}`).join(' · ')}
              {` · ${BRIEFING_TEXT.TODAY_CONTACTS(today.contacts)}`}
            </span>
          )}
          {todayLink && (
            <Link className="briefing-bar__more" to={todayLink}>
              {BRIEFING_TEXT.TODAY_MORE} <span aria-hidden="true">→</span>
            </Link>
          )}
        </p>
      )}
      {inventory && inventory.total > 0 && (
        <p className="briefing-bar__item briefing-bar__inventory">
          <span>{BRIEFING_TEXT.INVENTORY(inventory.out, inventory.low)}</span>
          {inventoryLink && (
            <Link className="briefing-bar__more" to={inventoryLink}>
              {BRIEFING_TEXT.INVENTORY_MORE} <span aria-hidden="true">→</span>
            </Link>
          )}
        </p>
      )}
    </div>
  )
}

function Slots({ slots }) {
  const titleId = useId()
  const max = Math.max(1, ...slots.days.map((d) => d.count))
  return (
    <section className="briefing-slots" aria-labelledby={titleId}>
      <h2 id={titleId} className="briefing-slots__title">{BRIEFING_TEXT.SLOTS_TITLE}</h2>
      <p className="briefing__note">{BRIEFING_TEXT.SLOTS_BASIS}</p>
      <ul className="briefing-slots__days">
        {slots.days.map((day) => {
          const low = slots.lowest.includes(day.date)
          const classes = [low && 'is-low', day.count === 0 && 'is-zero', day.closed && 'is-closed'].filter(Boolean).join(' ')
          return (
            <li key={day.date} className={classes || undefined}>
              <div className="briefing-slots__top">
                <span className="briefing-slots__date">{`${monthDay(day.date)} (${weekdayOf(day.date)})`}</span>
                <span className="briefing-slots__count">
                  <strong>{day.count}건</strong>
                  {day.closed && <span className="briefing-slots__tag is-closed">{BRIEFING_TEXT.SLOTS_CLOSED}</span>}
                  {low && <span className="briefing-slots__tag">{BRIEFING_TEXT.SLOTS_LOW}</span>}
                </span>
              </div>
              <span className="briefing-slots__bar" aria-hidden="true">
                <span style={{ width: `${(day.count / max) * 100}%` }} />
              </span>
            </li>
          )
        })}
      </ul>
      <p className="briefing__note">{BRIEFING_TEXT.SLOTS_NOTE}</p>
      {slots.hint && <p className="briefing-slots__hint">{slots.hint}</p>}
    </section>
  )
}

export default function BriefingCard({ state, itemLink, taskLink, inventoryLink = null }) {
  const titleId = useId()
  const { status, data, error, reload } = state
  const byKey = new Map((data?.tasks ?? []).map((t) => [t.key, t]))
  const due = byKey.get('DUE_NOT_CONTACTED')
  const grid = (data?.tasks ?? []).filter((t) => GRID_KEYS.includes(t.key))
  // 「전체 n건」 = 오늘 예약을 뺀 업무 건수의 합(서버 건수를 더하기만 함)
  const total = (data?.tasks ?? []).filter((t) => t.key !== 'TODAY_RESERVATIONS').reduce((sum, t) => sum + t.count, 0)
  const first = data?.topTask ? byKey.get(data.topTask) : null
  return (
    <>
      <section className="briefing" aria-labelledby={titleId}>
        <header className="briefing__header">
          <h2 id={titleId} className="briefing__title">{BRIEFING_TEXT.TASKS_TITLE}</h2>
          {data && <span className="briefing__total">{BRIEFING_TEXT.TOTAL(total)}</span>}
        </header>
        {status === 'error' && <ErrorNotice title={BRIEFING_TEXT.LOAD_FAILED} error={error} onRetry={reload} retryLabel="다시 불러오기" />}
        {!data && status === 'loading' && <Skeleton sizes={[120]} />}
        {data && (
          <div className={`briefing__body${status === 'loading' ? ' is-loading' : ''}`}>
            {first && <FirstTask task={first} />}
            {due && due.count > 0 && <TaskCard task={due} today={data.date} itemLink={itemLink} taskLink={taskLink} wide />}
            <div className="briefing__grid">
              {grid.map((task) => (
                <TaskCard key={task.key} task={task} today={data.date} itemLink={itemLink} taskLink={taskLink} />
              ))}
            </div>
            <SummaryBar
              due={due && due.count === 0 ? due : null}
              todayTask={byKey.get('TODAY_RESERVATIONS')}
              today={data.today}
              inventory={data.inventory}
              taskLink={taskLink}
              inventoryLink={inventoryLink}
            />
          </div>
        )}
      </section>
      {data && <Slots slots={data.slots} />}
    </>
  )
}
