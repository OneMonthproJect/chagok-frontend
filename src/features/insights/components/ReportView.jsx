import { useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { dateDotText } from '@/shared/lib/date'
import {
  BUSINESS_SLOT_LABELS, CANCEL_REASON_LABELS,
  CONTACT_RESULT_LABELS, LEAD_TIME_LABELS, PERIOD_PRESETS, RECORD_TYPE_WORDS, REPORT_TABS, REPORT_TEXT, SERIES, STATUS_LABELS, WEEKDAY_LABELS,
  alternativesOf, assigneeProgressText, averageText, bandItemsText, businessDaysText, compareText, deltaText, mileageBandText, noTimeNote, periodText, presetLabel, rateText, recoverySub,
  sampleNote, summaryFor, yearBandText,
} from '../insightsFlow'
import { BarChart, DonutChart, Heatmap, LineChart } from './charts.jsx'
import './insights.css'

// 「운영 분석」 본문 (P1-보완 04, API 58, 사장 전용 — 계약 chagok-docs#317 issuecomment-7344348004).
// - 사용자 결정(2026-12-03): 한 화면에 다 넣지 않고 탭으로 나누고 중요도 순으로 둔다(P2-E3에서 「차량」을 더해 5개).
//   요약(제안 → 주요 지표 → 예약 추이) · 예약(상태 구성 도넛·요일×시간 히트맵) · 고객·연락(방문·연락 결과 도넛·취소 후 미재예약) ·
//   정비·담당(항목별 누적 막대·담당별 묶음 막대). 각 탭 아래 「표로 보기」(그래프 대신 읽을 수 있는 표, 접근성).
// - 그래프는 정보에 맞는 형태와 구분되는 색(charts.jsx). 숫자·비율·제안은 서버 값 그대로 — 비율 null은 「—」(0%가 아님).
// - 이동: 제안·「다음 탭」 버튼은 같은 화면의 탭을 바꾸거나(onChangeTab) 다른 화면으로(Link). 주소는 화면이 넘긴다(features는 app/paths를 모름).
// - P2-E2 1단계(chagok-frontend#221): 차트마다 서버가 만든 요약 1~2문장(summaries)을 그래프 아래에, 주요 지표에 직전 기간 비교(comparison).
//   문장·비교 판단은 서버 값 그대로 — 화면에서 문구를 만들거나 증감을 계산하지 않는다.
// props: report(58 data), tab, onChangeTab(key), presetDays, onChangePreset(n), suggestionTarget(s) → { tab } | { to, note? } | null,
//        vehicleLink(id) → 주소, targetLink, header(제목 줄 — 요약 탭이면 그 바로 아래에 「지금 확인할 것」이 놓이도록 화면이 넘김, #259), loading
// - P2-E2 2단계: 예약 탭에 노쇼(취소와 따로)·취소·노쇼 히트맵·노쇼 미회복 목록, 취소 시점에 30일 방문 회복·반복 취소, 연락 결과에 부재 뒤 재연락.
//   회복 지표는 관찰 기간이 끝난 것만 분모(서버 observed), 관찰 중(pending)은 따로 적는다. 제안 아래 대안 2개(서버 evidence).
// - P2-E3(chagok-frontend#222): 정비·담당 탭에 정비 결과 비교·반복 교체·거절 뒤 교체·담당 부하(평가 아님), 새 「차량」 탭(차종·연식·주행거리 구간·
//   누적 상위). 제조사·연료는 차량 기록에 없어 「정보 없음」, 재점검 예정·경과는 새로 세지 않고 대상 목록(S-04, targetLink)으로 잇는다.
// - 배치 개편(chagok-frontend#259, 사용자 요청 2026-12-07): 「지금 확인할 것」은 제목 아래 전체 너비 2열 카드(한 화면 4개, 넘치면 [이전]·[다음]),
//   길어지는 목록 3곳(취소 후 미재예약·정비 결과와 후속·누적 방문이 많은 차량)은 접기, 탭 줄은 넓은 화면에서 위에 붙는 내비게이션 바,
//   정비·담당 탭은 [담당별 예약 부하 | 담당별 배정] / [항목별 정비 기록 | 정비 결과와 후속],
//   예약 탭은 [예약 상태 구성 | 영업시간 기준] / [취소 시점과 재예약 | 요일·시간대별 예약] 순서. 같은 줄 두 카드는 높이가 같다(그리드 기본 stretch).
//   접기 상태·「지금 확인할 것」 쪽은 화면 상태라 탭을 옮기면 처음(펼침·1쪽)으로 돌아간다(의도 — 주소에 남기지 않음).

const STATUS_ORDER = ['COMPLETED', 'RESERVED', 'IN_PROGRESS', 'CANCELED', 'NO_SHOW']
const CONTACT_ORDER = ['RESERVED', 'ABSENT', 'CONTACTED', 'ALREADY_DONE', 'WRONG_NUMBER', 'REFUSED']
const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']

function Metric({ label, value, sub, sample, compare }) {
  return (
    <div className="report-metric">
      <dt>{label}</dt>
      <dd>
        <strong>{value}</strong>
        {sample && <span className="report-metric__sample">{sample}</span>}
        {sub && <span className="report-metric__sub">{sub}</span>}
        {compare && <span className="report-metric__compare">{compare}</span>}
      </dd>
    </div>
  )
}

/** 제안으로 가는 「확인하기 →」(탭 이동 또는 다른 화면). 대상이 없으면 아무것도 그리지 않는다 */
function SuggestionAction({ suggestion, suggestionTarget, onChangeTab }) {
  const target = suggestion ? suggestionTarget(suggestion) : null
  if (!target) return null
  return (
    <span className="report-suggestions__actions">
      {target.note && <span className="report-muted">{target.note}</span>}
      {target.tab && <button type="button" className="report-link" onClick={() => onChangeTab(target.tab)}>확인하기 <span aria-hidden="true">→</span></button>}
      {target.to && <Link to={target.to}>확인하기 <span aria-hidden="true">→</span></Link>}
    </span>
  )
}

/** 차트 아래 서버 요약(1~2문장) — 관련 제안이 있으면 「확인하기」로 잇는다. 요약이 없으면(예전 응답) 그리지 않는다 */
// suggestionTarget을 넘긴 차트만 「확인하기 →」를 단다 — 09 S-12는 R2·R3·R6(CONTACTS·CANCELED_NOT_REBOOKED·NO_SHOWS)만 그래프 아래에서 이동한다.
// 다른 차트에 suggestionIds가 와도 제안은 요약 탭 「지금 확인할 것」에 있으므로 여기서는 싣지 않는다(계약이 바뀌면 그 차트에도 넘긴다).
function ChartNote({ report, chart, suggestionTarget, onChangeTab }) {
  const summary = summaryFor(report, chart)
  if (!summary) return null
  return (
    <div className="report-summary">
      <p>{summary.sentences.join(' ')}</p>
      {suggestionTarget && summary.suggestionIds.map((id) => (
        <SuggestionAction key={id} suggestion={report.suggestions.find((s) => s.id === id)}
          suggestionTarget={suggestionTarget} onChangeTab={onChangeTab} />
      ))}
    </div>
  )
}

const compareOf = (report, key) => compareText(report.comparison?.find((c) => c.key === key))

/** 비율 칸 아래 분모가 5건 미만이면 「표본 적음(n건)」을 덧붙인 안내(PM 결정 5장 ①) */
function withSample(note, base) {
  const sample = sampleNote(base)
  return sample ? `${note} · ${sample}` : note
}

/**
 * 카드 하나. actions: 제목 줄 오른쪽에 둘 것(지금 확인할 것의 [이전]·[다음]).
 * collapsible: 제목 줄 오른쪽 [접기]·[펼치기](#259) — 처음에는 펼침, 접으면 안내·본문을 숨기고 제목 줄만 남는다.
 * lead: 접어도 남는 윗부분(#269 — 정비 결과와 후속의 비교 표·숫자). 있으면 안내도 함께 남고 children만 접힌다.
 */
function Section({ title, note, className = '', actions = null, collapsible = false, lead = null, children }) {
  const id = useId()
  const bodyId = useId()
  const [open, setOpen] = useState(true)
  const heading = <h2 id={id} className="report-section__title">{title}</h2>
  const noteEl = note && <p className="report-section__note">{note}</p>
  const content = <>{noteEl}{lead}{children}</>
  return (
    <section className={`report-section${className ? ` ${className}` : ''}`} aria-labelledby={id}>
      {actions || collapsible ? (
        <div className="report-section__head">
          {heading}
          <div className="report-section__actions">
            {actions}
            {collapsible && (
              <button type="button" className="report-fold" aria-expanded={open} aria-controls={bodyId}
                aria-label={`${title} ${open ? '접기' : '펼치기'}`} onClick={() => setOpen((v) => !v)}>
                {open ? '접기' : '펼치기'}
              </button>
            )}
          </div>
        </div>
      ) : heading}
      {!collapsible ? content : lead ? (
        <>
          {noteEl}
          {lead}
          <div id={bodyId} className="report-section__body" hidden={!open}>{children}</div>
        </>
      ) : <div id={bodyId} className="report-section__body" hidden={!open}>{content}</div>}
    </section>
  )
}

/** [←] n / m [→] — 「지금 확인할 것」과 목록 쪽 넘김이 같이 쓴다. 막을 때는 aria-disabled(초점이 빠지지 않게) */
function Pager({ label, current, pages, onGo }) {
  if (pages <= 1) return null
  return (
    <div className="report-pager" role="group" aria-label={label}>
      <button type="button" aria-label="이전" aria-disabled={current === 0 || undefined} onClick={() => onGo(current - 1)}><span aria-hidden="true">←</span></button>
      <span className="report-pager__count" aria-live="polite">{`${current + 1} / ${pages}`}</span>
      <button type="button" aria-label="다음" aria-disabled={current === pages - 1 || undefined} onClick={() => onGo(current + 1)}><span aria-hidden="true">→</span></button>
    </div>
  )
}

/** 차량 목록 쪽 넘김(#269): perPage개씩, 넘치면 목록 아래 오른쪽 [←]·[→]. 서버 순서 그대로. 기간을 바꿔 줄면 마지막 쪽으로 */
function PagedList({ items, perPage, label, children }) {
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil(items.length / perPage))
  const current = Math.min(page, pages - 1)
  const go = (next) => { if (next >= 0 && next < pages) setPage(next) }
  return (
    <>
      <ul className="report-list">{items.slice(current * perPage, (current + 1) * perPage).map(children)}</ul>
      {pages > 1 && <div className="report-list-pager"><Pager label={label} current={current} pages={pages} onGo={go} /></div>}
    </>
  )
}

/** 목록 한 쪽 수(#269): 노쇼·정비는 5개, 취소 후 미재예약은 10개 */
export const NO_SHOW_PER_PAGE = 5
export const MAINTENANCE_PER_PAGE = 5
export const CANCELED_PER_PAGE = 10

function TableView({ children }) {
  return (
    <details className="report-details">
      <summary>표로 보기</summary>
      {children}
    </details>
  )
}

function SimpleTable({ caption, head, rows }) {
  return (
    <table className="report-table">
      <caption className="visually-hidden">{caption}</caption>
      <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>
        {rows.map(([label, ...cells]) => (
          <tr key={label}><th scope="row">{label}</th>{cells.map((c, i) => <td key={i}>{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )
}

/** 탭 이동 버튼 줄 — 요약에서 자세한 탭으로 잇는다 */
function NextTabs({ current, onChangeTab }) {
  return (
    <nav className="report-next" aria-label="자세히 보기">
      {REPORT_TABS.filter((t) => t.key !== current).map((t) => (
        <button key={t.key} type="button" onClick={() => onChangeTab(t.key)}>
          {t.label} 자세히 <span aria-hidden="true">→</span>
        </button>
      ))}
    </nav>
  )
}

/** 「지금 확인할 것」 한 화면 줄 수 — 한 열 3줄 (#269) */
export const SUGGESTIONS_PER_PAGE = 3

/**
 * 「지금 확인할 것」 — 요약 탭에서 「운영 분석」 제목 아래 전체 너비(#259). 테두리 한 칸 안의 줄 목록(#269 — 카드에서 바꿈):
 * 줄마다 왼쪽 문장(+ 대안 한 줄), 오른쪽 「확인하기 →」. 한 열에 3줄씩.
 * 3개가 넘으면 제목 줄 오른쪽 화살표 [←]·[→](읽는 이름 「이전」·「다음」, #269)로 넘긴다(서버 순서 그대로 3개씩). 막을 때는 aria-disabled — 초점이 빠지지 않게(Pagination과 같음)
 */
function Suggestions({ report, onChangeTab, suggestionTarget }) {
  const [page, setPage] = useState(0)
  const total = report.suggestions.length
  const pages = Math.max(1, Math.ceil(total / SUGGESTIONS_PER_PAGE))
  const current = Math.min(page, pages - 1) // 기간을 바꿔 제안이 줄면 마지막 쪽으로
  const shown = report.suggestions.slice(current * SUGGESTIONS_PER_PAGE, (current + 1) * SUGGESTIONS_PER_PAGE)
  const go = (next) => { if (next >= 0 && next < pages) setPage(next) }
  const pager = <Pager label="지금 확인할 것 넘기기" current={current} pages={pages} onGo={go} />
  return (
    <Section title="지금 확인할 것" className="report-section--suggestions" actions={pager}>
      {total === 0 ? (
        <p className="report-empty">{REPORT_TEXT.NO_SUGGESTION}</p>
      ) : (
        <ul className="report-suggestions report-suggestions--rows">
          {shown.map((s) => (
            <li key={s.id}>
              <span className="report-suggestions__message">
                {s.message}
                {alternativesOf(s).length > 0 && <span className="report-suggestions__alt">대안: {alternativesOf(s).join(' · ')}</span>}
              </span>
              {/* 안내 → 확인하기 순서로 한 묶음: 안내가 있든 없든 「확인하기 →」가 줄 오른쪽 끝에 선다(#216) */}
              <SuggestionAction suggestion={s} suggestionTarget={suggestionTarget} onChangeTab={onChangeTab} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

function SummaryTab({ report, onChangeTab }) {
  const { reservations, visits, contacts } = report
  return (
    <>
      <Section title="주요 지표">
        <dl className="report-metrics report-metrics--summary">
          <Metric label="예약" value={`${reservations.total}건`} sub={`이전 기간 대비 ${deltaText(reservations.totalChange)}`} />
          <Metric label="취소율" value={rateText(reservations.cancelRate)} sample={sampleNote(reservations.total)}
            sub={`예약 시각 기준 · 취소 ${reservations.byStatus.CANCELED}건 / 예약 ${reservations.total}건`} compare={compareOf(report, 'CANCEL_RATE')} />
          <Metric label="노쇼율" value={rateText(reservations.noShowRate)} sample={sampleNote(reservations.pastReservations)}
            sub={`노쇼 ${reservations.byStatus.NO_SHOW}건 / 지난 예약 ${reservations.pastReservations}건(취소 제외)`} compare={compareOf(report, 'NO_SHOW_RATE')} />
          <Metric label="방문" value={`${visits.visits}회`} sub={`차량 ${visits.visitedVehicles}대 · 고객 ${visits.visitedCustomers}명`}
            compare={compareOf(report, 'VISITS')} />
          <Metric label="재방문 고객" value={rateText(visits.returningRate)} sample={sampleNote(visits.visitedCustomers)}
            sub={`${visits.returningCustomers}명 / 방문 고객 ${visits.visitedCustomers}명`} compare={compareOf(report, 'RETURNING_RATE')} />
          <Metric label="연락 결과 예약함" value={rateText(contacts.byResultRate.RESERVED)} sample={sampleNote(contacts.total)}
            sub={`예약함 ${contacts.byResult.RESERVED}건 / 연락 기록 ${contacts.total}건`} compare={compareOf(report, 'RESERVED_RESULT_RATE')} />
        </dl>
      </Section>

      <Section title="예약 추이" note="날짜별 예약(취소 제외)과 취소 건수입니다. 예약 수는 방문 수와 다릅니다.">
        <LineChart
          ariaLabel="날짜별 예약과 취소 건수 선 그래프"
          labels={report.byDay.map((d) => dateDotText(d.date).slice(5))}
          series={[
            { label: '예약(취소 제외)', color: SERIES[0], values: report.byDay.map((d) => d.reservations) },
            { label: '취소', color: SERIES[1], values: report.byDay.map((d) => d.canceled) },
          ]}
        />
        <TableView>
          <SimpleTable caption="날짜별 예약과 취소" head={['날짜', '예약(취소 제외)', '취소']}
            rows={report.byDay.map((d) => [dateDotText(d.date), `${d.reservations}건`, `${d.canceled}건`])} />
        </TableView>
        <ChartNote report={report} chart="TREND" />
      </Section>
      <NextTabs current="summary" onChangeTab={onChangeTab} />
    </>
  )
}

function ReservationsTab({ report, vehicleLink, suggestionTarget, onChangeTab }) {
  const { reservations } = report
  const hours = report.byWeekdayHour.map((c) => c.hour)
  const cols = hours.length === 0 ? [] : Array.from({ length: Math.max(...hours) - Math.min(...hours) + 1 }, (_, i) => Math.min(...hours) + i)
  const cell = new Map(report.byWeekdayHour.map((c) => [`${c.weekday}-${c.hour}`, c.count]))
  // E1 연동: 운영시간을 아는 날이 있으면 서버가 준 연 칸(openHours) 밖을 빗금으로 — 화면에서 운영시간을 다시 판정하지 않는다
  const hoursKnown = report.businessHours?.knownDays > 0
  const openCells = new Set((report.businessHours?.openHours ?? []).map((o) => `${o.weekday}-${o.hour}`))
  return (
    <div className="report-grid report-grid--two">
      <Section title="예약 상태 구성" note={withSample('예약 시각이 기간 안인 예약을 상태별로 나눈 비율입니다.', reservations.total)}>
        <DonutChart
          ariaLabel="상태별 예약 구성 도넛"
          centerLabel="전체 예약"
          slices={STATUS_ORDER.map((key, i) => ({
            label: STATUS_LABELS[key], value: reservations.byStatus[key], rate: reservations.byStatusRate[key], color: SERIES[i],
          }))}
        />
        <ChartNote report={report} chart="STATUS" />
      </Section>
      {report.businessHours && <BusinessHoursSection report={report} />}
      <CancellationsSection report={report} />
      <Section title="요일·시간대별 예약"
        note={`진할수록 예약이 많습니다(취소 제외). ${hoursKnown ? `${REPORT_TEXT.HEATMAP_CLOSED_NOTE} ` : ''}${REPORT_TEXT.WEEKDAY_NOTE}`}>
        {cols.length === 0 ? <p className="report-empty">기간 안 예약이 없습니다.</p> : (
          <Heatmap
            ariaLabel="요일과 시간대별 예약 수 히트맵"
            rows={cols.map((h) => ({ key: h, label: `${h}시` }))}
            cols={WEEKDAYS.map((w) => ({ key: w, label: WEEKDAY_LABELS[w] }))}
            value={(h, w) => cell.get(`${w}-${h}`) ?? 0}
            muted={hoursKnown ? (h, w) => !openCells.has(`${w}-${h}`) : null}
          />
        )}
        <TableView>
          <SimpleTable caption="요일별 예약 수와 하루 평균" head={['요일', '예약', '하루 평균']}
            rows={report.byWeekday.map((w) => [WEEKDAY_LABELS[w.weekday], `${w.count}건`, `${averageText(w.average)} (${w.days}일)`])} />
          {/* 히트맵 칸 값은 role="img" 안이라 화면 읽기에 안 읽힌다 — 같은 값을 시간×요일 표로 함께 둔다(PM 리뷰 FE#201) — 시간이 행, 요일이 열.
              빗금(영업하지 않은 시간)도 눈으로만 보이지 않게 표 칸에 「(영업 외)」를 붙인다(서버 openHours 그대로) */}
          {cols.length > 0 && (
            <SimpleTable caption="시간대와 요일별 예약 수" head={['시간', ...WEEKDAYS.map((w) => WEEKDAY_LABELS[w])]}
              rows={cols.map((h) => [`${h}시`, ...WEEKDAYS.map((w) => `${cell.get(`${w}-${h}`) ?? 0}건${hoursKnown && !openCells.has(`${w}-${h}`) ? ' (영업 외)' : ''}`)])} />
          )}
        </TableView>
        <ChartNote report={report} chart="WEEKDAY_HOUR" />
      </Section>
      {report.byWeekdayHourOutcome && <OutcomeHeatmapSection report={report} />}
      {report.noShows && <NoShowsSection report={report} vehicleLink={vehicleLink} suggestionTarget={suggestionTarget} onChangeTab={onChangeTab} />}
    </div>
  )
}

/**
 * 영업시간 기준(E1 연동, chagok-backend#233): 영업일만 센 요일 평균, 예약의 그날 운영시간 판정. 숫자·판정은 서버 값 그대로 —
 * 운영시간을 바꿔도 지난 날짜는 그때 운영시간(서버가 변경 이력으로 판정). 미설정·저장 전 기간이면 안내와 서버 문장만.
 */
function BusinessHoursSection({ report }) {
  const b = report.businessHours
  const weekdays = b.byWeekday.filter((w) => w.openDays > 0)
  return (
    <Section title="영업시간 기준" note={REPORT_TEXT.HOURS_NOTE}>
      {!b.configured && <p className="report-empty">{REPORT_TEXT.HOURS_NOT_CONFIGURED}</p>}
      {b.configured && b.knownDays > 0 && (
        <>
          <p className="report-muted">{businessDaysText(b)}</p>
          {weekdays.length === 0 ? <p className="report-empty">기간 안 영업일이 없습니다.</p> : (
            <BarChart
              ariaLabel="요일별 영업일 하루 평균 예약"
              rows={weekdays.map((w) => ({ label: WEEKDAY_LABELS[w.weekday], detail: `${w.count}건 · 영업일 ${w.openDays}일`, values: [w.average ?? 0] }))}
              series={[{ label: '영업일 하루 평균', color: SERIES[0] }]}
            />
          )}
          <ul className="report-hours__slots" aria-label="예약의 그날 운영시간 판정(취소 제외)">
            {Object.entries(BUSINESS_SLOT_LABELS).map(([key, label]) => (key !== 'UNKNOWN' || b.reservationsBySlot.UNKNOWN > 0) && (
              <li key={key}>{label} <strong>{b.reservationsBySlot[key]}건</strong></li>
            ))}
          </ul>
          <TableView>
            <SimpleTable caption="요일별 영업일 하루 평균" head={['요일', '영업일', '예약(취소 제외)', '하루 평균']}
              rows={b.byWeekday.map((w) => [WEEKDAY_LABELS[w.weekday], `${w.openDays}일`, `${w.count}건`, averageText(w.average)])} />
          </TableView>
        </>
      )}
      <ChartNote report={report} chart="BUSINESS_HOURS" />
    </Section>
  )
}

/** #25 요일·시간대별 취소·노쇼(취소 포함 전체 중) — 원인은 기록만으로 알 수 없다 */
function OutcomeHeatmapSection({ report }) {
  const cells = report.byWeekdayHourOutcome
  const hours = cells.map((c) => c.hour)
  const cols = hours.length === 0 ? [] : Array.from({ length: Math.max(...hours) - Math.min(...hours) + 1 }, (_, i) => Math.min(...hours) + i)
  const cell = new Map(cells.map((c) => [`${c.weekday}-${c.hour}`, c]))
  const bad = (w, h) => { const c = cell.get(`${w}-${h}`); return c ? c.canceled + c.noShow : 0 }
  return (
    <Section title="요일·시간대별 취소·노쇼" note="진할수록 취소·노쇼가 많습니다(취소 포함 전체 예약 중). 원인은 기록만으로 알 수 없습니다.">
      {cols.length === 0 ? <p className="report-empty">기간 안 예약이 없습니다.</p> : (
        <Heatmap ariaLabel="요일과 시간대별 취소·노쇼 수 히트맵" rows={cols.map((h) => ({ key: h, label: `${h}시` }))} cols={WEEKDAYS.map((w) => ({ key: w, label: WEEKDAY_LABELS[w] }))} value={(h, w) => bad(w, h)} />
      )}
      <TableView>
        <SimpleTable caption="요일과 시간대별 예약·취소·노쇼" head={['요일·시간', '예약(전체)', '취소', '노쇼']}
          rows={cells.map((c) => [`${WEEKDAY_LABELS[c.weekday]} ${c.hour}시`, `${c.total}건`, `${c.canceled}건`, `${c.noShow}건`])} />
      </TableView>
    </Section>
  )
}

/** 노쇼(#11·#32~#36) — 취소에 합치지 않는다. 손실 시간·금액은 계산하지 않는다 */
function NoShowsSection({ report, vehicleLink, suggestionTarget, onChangeTab }) {
  const n = report.noShows
  return (
    // 접어도 숫자는 남고 아래 차량 목록·요약만 접힌다(#269)
    <Section collapsible title="노쇼와 회복" note="노쇼율은 시각이 지난 예약(취소 제외) 기준입니다. 회복은 관찰 기간이 끝난 노쇼만 셉니다(관찰 중은 따로 표시)." lead={(
      <dl className="report-metrics">
        <Metric label="노쇼" value={`${n.count}건`} sub={`노쇼율 ${rateText(report.reservations.noShowRate)} · 첫 방문 예정 ${n.firstVisitPlanned}건`} />
        <Metric label="반복 노쇼 차량" value={`${n.repeatVehicles}대`} sub="최근 12개월 2회 이상" />
        <Metric label="7일 안 연락" value={rateText(n.contactedWithin7Days.rate)} sample={sampleNote(n.contactedWithin7Days.observed)}
          sub={recoverySub(n.contactedWithin7Days)} />
        <Metric label="14일 안 재예약" value={rateText(n.rebookedWithin14Days.rate)} sample={sampleNote(n.rebookedWithin14Days.observed)}
          sub={recoverySub(n.rebookedWithin14Days)} />
        <Metric label="30일 안 방문" value={rateText(n.visitedWithin30Days.rate)} sample={sampleNote(n.visitedWithin30Days.observed)}
          sub={recoverySub(n.visitedWithin30Days)} />
        <Metric label="같은 시각 다른 방문" value={`${n.slotReused}건`} sub="같은 담당·시각에 방문 완료가 있던 노쇼" />
      </dl>
    )}>
      <h3 className="report-subtitle">{`다시 예약·방문·연락이 없는 차량 ${n.notRecovered.count}대`}</h3>
      {n.notRecovered.items.length === 0 ? <p className="report-empty">해당 차량이 없습니다.</p> : (
        <PagedList items={n.notRecovered.items} perPage={NO_SHOW_PER_PAGE} label="노쇼 차량 목록 넘기기">
          {(item) => (
            <li key={item.vehicleId}>
              <Link to={vehicleLink(item.vehicleId)}>{`${item.customerName} · ${item.plateNumber}`}</Link>
              <span className="report-muted">노쇼 {dateDotText(item.noShowDate)}</span>
            </li>
          )}
        </PagedList>
      )}
      <ChartNote report={report} chart="NO_SHOWS" suggestionTarget={suggestionTarget} onChangeTab={onChangeTab} />
    </Section>
  )
}

/** ㉑ 취소 시각 기준 지표 — 14일 안 재예약 비율·취소 시점 구간(계약 chagok-docs#317 issuecomment-7371208653) */
function CancellationsSection({ report }) {
  const c = report.cancellations
  const noTime = noTimeNote(c.withoutTime)
  return (
    <Section title="취소 시점과 재예약" note={noTime ? `${REPORT_TEXT.CANCELLATION_NOTE} ${noTime}` : REPORT_TEXT.CANCELLATION_NOTE}>
      <dl className="report-metrics">
        <Metric label="취소 뒤 14일 안 재예약" value={rateText(c.rebookedWithin14DaysRate)} sample={sampleNote(c.withTime)}
          sub={`${c.rebookedWithin14Days}건 / 취소 ${c.withTime}건`} />
        {c.visitedWithin30Days && (
          <Metric label="취소 뒤 30일 안 방문" value={rateText(c.visitedWithin30Days.rate)} sample={sampleNote(c.visitedWithin30Days.observed)}
            sub={recoverySub(c.visitedWithin30Days)} />
        )}
        {c.repeatVehicles != null && <Metric label="반복 취소 차량" value={`${c.repeatVehicles}대`} sub="최근 12개월 2회 이상" />}
      </dl>
      {c.withTime === 0 ? <p className="report-empty">취소 시각이 기록된 취소가 없습니다.</p> : (
        <BarChart
          ariaLabel="예약 날짜 기준 취소 시점별 취소 수 막대"
          series={[{ label: '취소', color: SERIES[1] }]}
          rows={LEAD_TIME_LABELS.map((l) => ({ label: l.label, values: [c.leadTime[l.key]] }))}
        />
      )}
      <TableView>
        <SimpleTable caption="예약 날짜 기준 취소 시점별 취소 수" head={['취소 시점', '취소']}
          rows={LEAD_TIME_LABELS.map((l) => [l.label, `${c.leadTime[l.key]}건`])} />
      </TableView>
      {report.cancelReasons && <CancelReasonsBlock reasons={report.cancelReasons} />}
      <ChartNote report={report} chart="CANCELLATIONS" />
    </Section>
  )
}

// P2-E2 3단계: 취소 사유 구성 — 사유는 직원이 고른 분류(선택값)라 원인 판정이 아니고, 미입력은 따로 보인다(지어내지 않음)
function CancelReasonsBlock({ reasons }) {
  return (
    <div className="report-subblock">
      <h4 className="report-subblock__title">취소 사유</h4>
      <p className="report-section__note">{`사유를 고른 취소 ${reasons.recorded}건 · 미입력 ${reasons.notRecorded}건 — 직원이 고른 분류라 원인을 단정하지 않습니다.`}</p>
      {reasons.recorded === 0 ? <p className="report-empty">사유를 고른 취소가 없습니다.</p> : (
        <SimpleTable caption="취소 사유별 건수" head={['사유', '취소']}
          rows={CANCEL_REASON_LABELS.map((l) => [l.label, `${reasons.byReason[l.key] ?? 0}건`])} />
      )}
    </div>
  )
}

function CustomersTab({ report, vehicleLink, suggestionTarget, onChangeTab }) {
  const { visits, contacts } = report
  return (
    <>
      <div className="report-grid report-grid--two">
        <Section title="방문" note={REPORT_TEXT.RETURNING_NOTE}>
          <dl className="report-metrics report-metrics--three">
            <Metric label="방문 고객" value={`${visits.visitedCustomers}명`} sub={`방문 ${visits.visits}회 · 차량 ${visits.visitedVehicles}대`} />
            <Metric label="재방문 고객" value={rateText(visits.returningRate)} sample={sampleNote(visits.visitedCustomers)} sub={`${visits.returningCustomers}명`} />
            <Metric label="연락 결과 예약함" value={rateText(contacts.byResultRate.RESERVED)} sample={sampleNote(contacts.total)}
              sub={`${contacts.byResult.RESERVED}건 / 연락 기록 ${contacts.total}건`} />
          </dl>
          <p className="report-section__note">{REPORT_TEXT.RESERVED_RATE_NOTE}</p>
          <ChartNote report={report} chart="VISITS" />
        </Section>
        <Section title="연락 결과" note={withSample(`기간 안 연락 기록 ${contacts.total}건(고객 ${contacts.contactedCustomers}명)`, contacts.total)}>
          <DonutChart
            ariaLabel="결과별 연락 기록 도넛"
            centerLabel="연락 기록"
            slices={CONTACT_ORDER.map((key, i) => ({
              label: CONTACT_RESULT_LABELS[key], value: contacts.byResult[key], rate: contacts.byResultRate[key], color: SERIES[i],
            }))}
          />
          {contacts.absentFollowUp && (
            <dl className="report-metrics">
              <Metric label="부재 뒤 7일 안 재연락" value={rateText(contacts.absentFollowUp.rate)} sample={sampleNote(contacts.absentFollowUp.observed)}
                sub={recoverySub(contacts.absentFollowUp)} />
            </dl>
          )}
          {report.contactReservations && <ContactReservationsBlock links={report.contactReservations} />}
          <ChartNote report={report} chart="CONTACTS" suggestionTarget={suggestionTarget} onChangeTab={onChangeTab} />
        </Section>
      </div>
      <Section collapsible title={`취소 후 미재예약 ${report.canceledNotRebooked.count}대`} note={REPORT_TEXT.CANCEL_NOTE}>
        {report.canceledNotRebooked.items.length === 0 ? <p className="report-empty">해당 차량이 없습니다.</p> : (
          <PagedList items={report.canceledNotRebooked.items} perPage={CANCELED_PER_PAGE} label="취소 후 미재예약 차량 넘기기">
            {(item) => (
              <li key={item.vehicleId}>
                <Link to={vehicleLink(item.vehicleId)}>{`${item.customerName} · ${item.plateNumber}`}</Link>
                <span className="report-muted">취소된 예약 {dateDotText(item.canceledReservationDate)}</span>
              </li>
            )}
          </PagedList>
        )}
        <ChartNote report={report} chart="CANCELED_NOT_REBOOKED" suggestionTarget={suggestionTarget} onChangeTab={onChangeTab} />
      </Section>
    </>
  )
}

function WorkTab({ report, vehicleLink, targetLink }) {
  const typeKeys = Object.keys(RECORD_TYPE_WORDS)
  return (
    <div className="report-grid report-grid--two">
      {report.assigneeLoads && <AssigneeLoadSection loads={report.assigneeLoads} />}
      <Section title="담당별 배정" note={REPORT_TEXT.ASSIGNEE_NOTE}>
        {report.byAssignee.length === 0 ? <p className="report-empty">기간 안 예약이 없습니다.</p> : (
          <BarChart
            overlay
            ariaLabel="담당별 배정과 방문 완료 겹친 막대"
            series={[{ label: '배정(취소 제외)', color: SERIES[0] }, { label: '방문 완료', color: SERIES[2] }]}
            rows={report.byAssignee.map((a) => ({ label: a.name, detail: assigneeProgressText(a.completed, a.reservations), values: [a.reservations, a.completed] }))}
          />
        )}
        <TableView>
          <SimpleTable caption="담당별 배정과 방문 완료 수" head={['담당', '배정(취소 제외)', '방문 완료']}
            rows={report.byAssignee.map((a) => [a.name, `${a.reservations}건`, `${a.completed}건`])} />
        </TableView>
        <ChartNote report={report} chart="ASSIGNEES" />
      </Section>
      <Section title="항목별 정비 기록" note={REPORT_TEXT.ITEM_NOTE}>
        {report.byItem.length === 0 ? <p className="report-empty">기간 안 정비 기록이 없습니다.</p> : (
          <BarChart
            stacked
            ariaLabel="항목별·구분별 정비 기록 누적 막대"
            series={typeKeys.map((t, i) => ({ label: RECORD_TYPE_WORDS[t], color: SERIES[i] }))}
            rows={report.byItem.map((item) => ({ label: item.name, values: typeKeys.map((t) => item.byType[t]) }))}
          />
        )}
        <TableView>
          <SimpleTable caption="항목별·구분별 정비 기록 수" head={['항목', '합계', ...typeKeys.map((t) => RECORD_TYPE_WORDS[t])]}
            rows={report.byItem.map((item) => [item.name, `${item.total}건`, ...typeKeys.map((t) => item.byType[t])])} />
        </TableView>
        <ChartNote report={report} chart="ITEMS" />
      </Section>
      {report.maintenance && <MaintenanceSection report={report} vehicleLink={vehicleLink} targetLink={targetLink} />}
    </div>
  )
}

/** #40~#42 정비 결과 비교·반복 교체·거절 뒤 교체. 재점검 예정·경과는 대상 목록으로 잇는다(판정은 서버 cycle) */
function MaintenanceSection({ report, vehicleLink, targetLink }) {
  const m = report.maintenance
  const typeKeys = Object.keys(RECORD_TYPE_WORDS)
  return (
    // 접어도 비교 표·두 숫자·차량 목록(5개씩)은 남고, 대상 목록 안내·요약 문장만 접힌다(#269)
    <Section collapsible title="정비 결과와 후속" note="기록 수입니다(방문 수가 아님). 고객의 선택을 평가하지 않습니다." lead={(
      <>
        <SimpleTable caption="구분별 정비 기록 수 — 이번 기간과 직전 기간" head={['구분', '이번 기간', '직전 기간']}
          rows={typeKeys.map((t) => [RECORD_TYPE_WORDS[t], `${m.byType[t]}건`, `${m.previousByType[t]}건`])} />
        <dl className="report-metrics">
          <Metric label="180일 안 다시 교체" value={`${m.repeatReplacements.count}건`} sub={`차량 ${m.repeatReplacements.vehicles}대`} />
          <Metric label="거절 뒤 90일 안 교체" value={rateText(m.declineFollowUp.rate)} sample={sampleNote(m.declineFollowUp.observed)}
            sub={recoverySub(m.declineFollowUp)} />
        </dl>
        {m.repeatReplacements.items.length > 0 && (
          <PagedList items={m.repeatReplacements.items} perPage={MAINTENANCE_PER_PAGE} label="다시 교체 차량 넘기기">
            {(i) => (
              <li key={`${i.vehicleId}-${i.itemName}-${i.date}`}>
                <Link to={vehicleLink(i.vehicleId)}>{`${i.plateNumber} · ${i.itemName}`}</Link>
                <span className="report-muted">{`${dateDotText(i.previousDate)} → ${dateDotText(i.date)}`}</span>
              </li>
            )}
          </PagedList>
        )}
      </>
    )}>
      {targetLink && <p className="report-section__note">재점검 예정·경과 차량은 <Link to={targetLink}>대상 목록</Link>에서 확인합니다.</p>}
      <ChartNote report={report} chart="MAINTENANCE" />
    </Section>
  )
}

/** #43 담당 부하 — 평가·순위가 아니다. 소요 시간이 없어 일정 겹침은 판단하지 않는다 */
function AssigneeLoadSection({ loads }) {
  return (
    <Section title="담당별 예약 부하" note="배정 일정 조정 참고용입니다(업무 평가 아님). 소요 시간 정보가 없어 일정 겹침은 판단하지 않습니다.">
      {loads.length === 0 ? <p className="report-empty">기간 안 예약이 없습니다.</p> : (
        <>
          <SimpleTable caption="담당별 상태와 가장 많은 날" head={['담당', '예약', '진행중', '방문 완료', '노쇼', '가장 많은 날']}
            rows={loads.map((a) => [a.name || '(이름 없음)', `${a.reserved}건`, `${a.inProgress}건`, `${a.completed}건`, `${a.noShow}건`,
              a.peakDate ? `${dateDotText(a.peakDate)} (${a.peakCount}건)` : '—'])} />
          <TableView>
            <SimpleTable caption="담당별 요일 예약 수" head={['담당', ...WEEKDAYS.map((w) => WEEKDAY_LABELS[w])]}
              rows={loads.map((a) => [a.name || '(이름 없음)', ...WEEKDAYS.map((w) => `${a.byWeekday[w] ?? 0}건`)])} />
          </TableView>
        </>
      )}
    </Section>
  )
}

/** P2-E3 차량 탭 — 차종(모델명 그대로)·연식·주행거리 구간(5건 미만 숨김)·누적 상위. 정비소 사례일 뿐 공식 주기·고장률이 아니다 */
function VehiclesTab({ report, vehicleLink }) {
  const v = report.vehicles
  if (!v) return <p className="report-empty">차량 분석 정보가 없습니다.</p>
  const bandRows = (bands, label) => bands.map((b) => [label(b), `${b.sample}건`, bandItemsText(b)])
  return (
    <div className="report-grid report-grid--two">
      <Section title="차종별 방문" note="입력한 모델명 그대로 묶었습니다. 제조사·연료: 정보 없음(차량 기록에 없음).">
        {v.byModel.length === 0 ? <p className="report-empty">기간 안 방문이 없습니다.</p> : (
          <BarChart ariaLabel="차종별 방문 수 가로 막대" unit="회" series={[{ label: '방문', color: SERIES[0] }]}
            rows={v.byModel.map((m) => ({ label: m.model ?? '모델명 미입력', values: [m.visits] }))} />
        )}
        {v.otherVisits > 0 && <p className="report-section__note">{`그 밖의 차종 방문 ${v.otherVisits}회`}</p>}
        <TableView>
          <SimpleTable caption="차종별 차량·방문·기록 수" head={['차종', '차량', '방문', '기록']}
            rows={v.byModel.map((m) => [m.model ?? '모델명 미입력', `${m.vehicles}대`, `${m.visits}회`, `${m.records}건`])} />
        </TableView>
        <ChartNote report={report} chart="VEHICLE_MODELS" />
      </Section>
      <Section title="연식·주행거리별 교체 사례" note="교체 기록이 5건 미만인 구간은 보이지 않습니다. 제조사 권장 주기나 고장률이 아닙니다.">
        {v.yearBands.length === 0 && v.mileageBands.length === 0 ? <p className="report-empty">보여 줄 구간이 없습니다.</p> : (
          <>
            {v.yearBands.length > 0 && (
              <SimpleTable caption="연식 구간별 교체" head={['연식', '교체', '많은 항목']} rows={bandRows(v.yearBands, yearBandText)} />
            )}
            {v.mileageBands.length > 0 && (
              <SimpleTable caption="주행거리 구간별 교체(기록 당시)" head={['주행거리', '교체', '많은 항목']} rows={bandRows(v.mileageBands, mileageBandText)} />
            )}
          </>
        )}
        <p className="report-section__note">
          {`숨긴 구간: 연식 ${v.hiddenYearBands}·주행거리 ${v.hiddenMileageBands} · 연식 미기록 교체 ${v.unknownYear}건 · 주행거리 미기록 교체 ${v.unknownMileage}건`}
        </p>
        <ChartNote report={report} chart="VEHICLE_BANDS" />
      </Section>
      <Section collapsible title="누적 방문이 많은 차량" note="전체 기간 누적(방문은 외부 기록만 있는 날 제외). 비활성·익명화 고객 차량은 빠집니다.">
        {v.top.length === 0 ? <p className="report-empty">해당 차량이 없습니다.</p> : (
          <ul className="report-list">
            {v.top.map((t) => (
              <li key={t.vehicleId}>
                <Link to={vehicleLink(t.vehicleId)}>{`${t.plateNumber}${t.model ? ` · ${t.model}` : ''}`}</Link>
                <span className="report-muted">{`방문 ${t.visits}회 · 기록 ${t.records}건${t.lastVisit ? ` · 최근 ${dateDotText(t.lastVisit)}` : ''}`}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}

export default function ReportView({
  report, tab, onChangeTab, presetDays, onChangePreset, suggestionTarget, vehicleLink, targetLink = null, header = null, loading = false,
}) {
  const tabId = useId()
  const tabRefs = useRef({})
  const showSuggestions = tab === 'summary'

  // 탭 키보드(S-09 설정 탭과 같은 방식): 좌우 화살표·Home·End로 바로 바꾸고 초점을 옮긴다. Tab 키로는 선택된 탭 하나만 들어온다(roving tabindex).
  const onTabKeyDown = (event) => {
    const index = REPORT_TABS.findIndex((t) => t.key === tab)
    const target =
      event.key === 'ArrowRight' ? REPORT_TABS[(index + 1) % REPORT_TABS.length]
        : event.key === 'ArrowLeft' ? REPORT_TABS[(index - 1 + REPORT_TABS.length) % REPORT_TABS.length]
          : event.key === 'Home' ? REPORT_TABS[0]
            : event.key === 'End' ? REPORT_TABS[REPORT_TABS.length - 1]
              : null
    if (!target) return
    event.preventDefault()
    onChangeTab(target.key)
    tabRefs.current[target.key]?.focus()
  }
  return (
    <div className={`report${loading ? ' is-loading' : ''}`} aria-busy={loading}>
      {header}
      {showSuggestions && (
        <div className="report-suggestions-slot">
          <Suggestions report={report} onChangeTab={onChangeTab} suggestionTarget={suggestionTarget} />
        </div>
      )}
      <div className="report-period">
        <div className="report-period__presets" role="group" aria-label="기간">
          {PERIOD_PRESETS.map((days) => (
            <button key={days} type="button" aria-pressed={presetDays === days} onClick={() => onChangePreset(days)}>
              {presetLabel(days)}
            </button>
          ))}
        </div>
        <p className="report-period__text">
          {periodText(report.period.from, report.period.to)} ({report.period.days}일){report.includesToday ? ' · 오늘 포함(진행 중)' : ''} · 비교: 바로 앞 {report.previousPeriod.days}일
        </p>
      </div>

      <div className="report-tabs" role="tablist" aria-label="운영 분석 보기" onKeyDown={onTabKeyDown}>
        {REPORT_TABS.map((t) => (
          <button key={t.key} ref={(el) => { tabRefs.current[t.key] = el }} type="button" role="tab" id={`${tabId}-${t.key}`}
            aria-selected={tab === t.key} tabIndex={tab === t.key ? 0 : -1} aria-controls={`${tabId}-panel`} onClick={() => onChangeTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="report-panel" role="tabpanel" id={`${tabId}-panel`} aria-labelledby={`${tabId}-${tab}`}>
        {tab === 'summary' && <SummaryTab report={report} onChangeTab={onChangeTab} />}
        {tab === 'reservations' && <ReservationsTab report={report} vehicleLink={vehicleLink} suggestionTarget={suggestionTarget} onChangeTab={onChangeTab} />}
        {tab === 'customers' && <CustomersTab report={report} vehicleLink={vehicleLink} suggestionTarget={suggestionTarget} onChangeTab={onChangeTab} />}
        {tab === 'work' && <WorkTab report={report} vehicleLink={vehicleLink} targetLink={targetLink} />}
        {tab === 'vehicles' && <VehiclesTab report={report} vehicleLink={vehicleLink} />}
      </div>
    </div>
  )
}

// P2-E2 3단계: 「예약함」 연락에서 바로 등록한 예약만 센다 — 전환율이 아니다(연결 기능 전 기록·따로 등록한 예약은 세지 않음)
function ContactReservationsBlock({ links }) {
  return (
    <dl className="report-metrics">
      <Metric label="「예약함」 연락에 연결된 예약" value={rateText(links.linkedRate)} sample={sampleNote(links.reservedContacts)}
        sub={`${links.linked}건 / 「예약함」 연락 ${links.reservedContacts}건 · 방문 완료 ${links.visited}건 · 대기 ${links.pending}건`} />
    </dl>
  )
}
