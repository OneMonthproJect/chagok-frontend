import { useId } from 'react'
import { Link } from 'react-router-dom'
import { dateDotText } from '@/shared/lib/date'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import { BRIEFING_TEXT, TASK_LABELS, TASK_PREVIEW, taskCountText } from '../insightsFlow'
import './insights.css'

// 「오늘 운영 브리핑」 본문 (P1-보완 04, API 57, 사장 전용 — 계약 chagok-docs#317 issuecomment-7344348004). 화면(pages/S13)이 놓는다 —
// 사용자 결정(2026-12-03)으로 예약 현황(S-02)에서 빼고 별도 메뉴. 화면 제목(h1) 아래라 이 카드 제목은 「확인할 업무」(h2).
// - 업무 종류는 서버 순서(우선순위) 그대로, 건수·판정 문구도 서버 값 그대로(화면이 다시 세지 않음). 0건이면 「해당 없음」.
// - 대상 줄은 처음 3건만, 나머지는 「외 n건」 → 그 업무 화면. 각 줄·「외 n건」 주소는 화면이 넘기는 함수로 만든다(features는 app/paths를 모름).
//   이동만 하고 예약 등록·연락 발송을 저절로 하지 않는다.
// - 「내일부터 7일 등록 예약」: 날짜별 등록 예약 수와 가장 적은 날 표시(글자 「적음」 — 색만으로 구분하지 않음). 「예약 가능」이 아니라는 안내.
// - 실패하면 안내 + 사람이 누르는 다시 불러오기(POL-125). 이 카드는 사장에게만 그린다(화면이 판단, 막는 것은 서버).
// props: state(useBriefing), itemLink(task, item) → 주소|null, taskLink(task) → 주소|null, reportLink(운영 분석 주소)

function weekdayOf(date) {
  const [y, m, d] = date.split('-').map(Number)
  return '일월화수목금토'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
}

function TaskRow({ task, itemLink, taskLink }) {
  const preview = task.items.slice(0, TASK_PREVIEW)
  const rest = task.count - preview.length
  const more = taskLink(task)
  return (
    <li className={`briefing-task${task.count === 0 ? ' is-empty' : ''}`} data-key={task.key}>
      <div className="briefing-task__head">
        <span className="briefing-task__label">{TASK_LABELS[task.key]}</span>
        <strong className="briefing-task__count">
          {task.count === 0 ? BRIEFING_TEXT.EMPTY_TASK : taskCountText(task.key, task.count, task.targetCount, task.unit)}
        </strong>
      </div>
      {task.count > 0 && <p className="briefing-task__reason">{task.reason}</p>}
      {preview.length > 0 && (
        <ul className="briefing-task__items">
          {preview.map((item, index) => {
            const to = itemLink(task, item)
            const text = [item.customerName, item.plateNumber, item.date ? dateDotText(item.date) : null].filter(Boolean).join(' · ')
            return <li key={`${item.reservationId ?? ''}-${item.vehicleId ?? ''}-${index}`}>{to ? <Link to={to}>{text}</Link> : text}</li>
          })}
          {rest > 0 && (
            <li className="briefing-task__more">{more ? <Link to={more}>{BRIEFING_TEXT.MORE(rest)}</Link> : BRIEFING_TEXT.MORE(rest)}</li>
          )}
        </ul>
      )}
    </li>
  )
}

export default function BriefingCard({ state, itemLink, taskLink, reportLink }) {
  const titleId = useId()
  const { status, data, error, reload } = state
  return (
    <section className="briefing" aria-labelledby={titleId}>
      <header className="briefing__header">
        <div>
          <h2 id={titleId} className="briefing__title">{BRIEFING_TEXT.TASKS_TITLE}</h2>
          {data && (
            <p className="briefing__summary">
              <strong>{BRIEFING_TEXT.CUSTOMERS(data.distinctCustomerCount)}</strong>
              <span className="briefing__note">{BRIEFING_TEXT.CUSTOMERS_NOTE}</span>
            </p>
          )}
        </div>
        {reportLink && (
          <Link className="briefing__report" to={reportLink}>
            {BRIEFING_TEXT.OPEN_REPORT} <span aria-hidden="true">→</span>
          </Link>
        )}
      </header>
      {status === 'error' && <ErrorNotice title={BRIEFING_TEXT.LOAD_FAILED} error={error} onRetry={reload} retryLabel="다시 불러오기" />}
      {!data && status === 'loading' && <Skeleton sizes={[120]} />}
      {data && (
        <div className={`briefing__body${status === 'loading' ? ' is-loading' : ''}`}>
          <ol className="briefing__tasks">
            {data.tasks.map((task) => (
              <TaskRow key={task.key} task={task} itemLink={itemLink} taskLink={taskLink} />
            ))}
          </ol>
          <div className="briefing-slots">
            <h3 className="briefing-slots__title">{BRIEFING_TEXT.SLOTS_TITLE}</h3>
            <ul className="briefing-slots__days">
              {data.slots.days.map((day) => {
                const low = data.slots.lowest.includes(day.date)
                return (
                  <li key={day.date} className={low ? 'is-low' : undefined}>
                    <span className="briefing-slots__date">{`${dateDotText(day.date).slice(5)} (${weekdayOf(day.date)})`}</span>
                    <strong>{day.count}건</strong>
                    {low && <span className="briefing-slots__tag">적음</span>}
                  </li>
                )
              })}
            </ul>
            <p className="briefing__note">{BRIEFING_TEXT.SLOTS_NOTE}</p>
            {data.slots.hint && <p className="briefing-slots__hint">{data.slots.hint}</p>}
          </div>
        </div>
      )}
    </section>
  )
}
