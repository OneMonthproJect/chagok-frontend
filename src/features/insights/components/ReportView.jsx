import { Link } from 'react-router-dom'
import { dateDotText } from '@/shared/lib/date'
import {
  CONTACT_RESULT_LABELS, PERIOD_PRESETS, RECORD_TYPE_WORDS, REPORT_TEXT, STATUS_LABELS, WEEKDAY_LABELS,
  averageText, barPercent, deltaText, periodText, rateText,
} from '../insightsFlow'
import './insights.css'

// 「운영 분석」 본문 (P1-보완 04, API 58, 사장 전용 — 계약 chagok-docs#317 issuecomment-7344348004).
// - 숫자·비율·제안은 서버 값 그대로(다시 세지 않음). 비율 null은 「—」(계산할 수 없음 — 0%가 아님).
// - 막대는 값 글자와 함께만 쓴다(막대만으로 뜻을 전하지 않음). 표는 caption으로 이름을 단다.
// - 지표마다 기준 설명(분모·기준일·한계)을 함께 보인다 — 예약 수와 방문 수, 고객 수와 차량 수, 기록 수와 방문 수를 섞지 않는다.
// - 기간 버튼(7·30·90일)은 화면이 바꾸고 다시 부른다. 이동은 화면이 넘기는 주소 함수로(features는 app/paths를 모름).
// props: report(58 data), presetDays(지금 고른 n일), onChangePreset(n), suggestionLink(s) → 주소|null, vehicleLink(id) → 주소, loading

function Bar({ value, max }) {
  return (
    <span className="report-bar" aria-hidden="true">
      <span className="report-bar__fill" style={{ width: `${barPercent(value, max)}%` }} />
    </span>
  )
}

function Metric({ label, value, sub }) {
  return (
    <div className="report-metric">
      <dt>{label}</dt>
      <dd>
        <strong>{value}</strong>
        {sub && <span className="report-metric__sub">{sub}</span>}
      </dd>
    </div>
  )
}

function Section({ id, title, note, children }) {
  return (
    <section className="report-section" aria-labelledby={id}>
      <h2 id={id} className="report-section__title">{title}</h2>
      {note && <p className="report-section__note">{note}</p>}
      {children}
    </section>
  )
}

export default function ReportView({ report, presetDays, onChangePreset, suggestionLink, vehicleLink, loading = false }) {
  const { reservations, visits, contacts } = report
  const maxWeekday = Math.max(0, ...report.byWeekday.map((w) => w.count))
  const maxHour = Math.max(0, ...report.byHour.map((h) => h.count))
  const maxAssignee = Math.max(0, ...report.byAssignee.map((a) => a.reservations))
  return (
    <div className={`report${loading ? ' is-loading' : ''}`} aria-busy={loading}>
      <div className="report-period">
        <div className="report-period__presets" role="group" aria-label="기간">
          {PERIOD_PRESETS.map((days) => (
            <button key={days} type="button" aria-pressed={presetDays === days} onClick={() => onChangePreset(days)}>
              최근 {days}일
            </button>
          ))}
        </div>
        <p className="report-period__text">
          {periodText(report.period.from, report.period.to)} ({report.period.days}일) · 비교: 바로 앞 {report.previousPeriod.days}일
          ({periodText(report.previousPeriod.from, report.previousPeriod.to)})
        </p>
      </div>

      <Section id="report-suggestions" title="제안" note={report.sampleSufficient ? null : REPORT_TEXT.SAMPLE_LOW}>
        {report.suggestions.length === 0 ? (
          <p className="report-empty">{REPORT_TEXT.NO_SUGGESTION}</p>
        ) : (
          <ul className="report-suggestions">
            {report.suggestions.map((s) => {
              const to = suggestionLink(s)
              return (
                <li key={s.id}>
                  <span>{s.message}</span>
                  {to && <Link to={to}>확인하기 <span aria-hidden="true">→</span></Link>}
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      <Section id="report-summary" title="주요 지표">
        <dl className="report-metrics">
          <Metric label="예약" value={`${reservations.total}건`} sub={`이전 기간 대비 ${deltaText(reservations.total, reservations.previousTotal)}`} />
          <Metric label="취소율" value={rateText(reservations.cancelRate)} sub={`취소 ${reservations.byStatus.CANCELED}건 / 예약 ${reservations.total}건`} />
          <Metric label="노쇼율" value={rateText(reservations.noShowRate)} sub="지난 예약 중(취소 제외)" />
          <Metric label="방문" value={`${visits.visits}회`} sub={`차량 ${visits.visitedVehicles}대 · 고객 ${visits.visitedCustomers}명`} />
          <Metric label="재방문 고객" value={rateText(visits.returningRate)} sub={`${visits.returningCustomers}명 / 방문 고객 ${visits.visitedCustomers}명`} />
          <Metric label="연락 후 예약" value={rateText(contacts.conversionRate)} sub={`${contacts.convertedCustomers}명 / 연락한 고객 ${contacts.contactedCustomers}명`} />
        </dl>
        <p className="report-section__note">{REPORT_TEXT.RETURNING_NOTE}</p>
        <p className="report-section__note">{REPORT_TEXT.CONVERSION_NOTE}</p>
      </Section>

      <Section id="report-status" title="예약 상태" note="예약 시각이 기간 안인 예약입니다(예약 수와 방문 수는 다릅니다).">
        <table className="report-table">
          <caption className="visually-hidden">상태별 예약 건수</caption>
          <thead><tr><th scope="col">상태</th><th scope="col">건수</th></tr></thead>
          <tbody>
            {Object.entries(STATUS_LABELS).map(([key, label]) => (
              <tr key={key}><th scope="row">{label}</th><td>{reservations.byStatus[key]}건</td></tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section id="report-weekday" title="요일별 예약" note={REPORT_TEXT.WEEKDAY_NOTE}>
        <table className="report-table report-table--bars">
          <caption className="visually-hidden">요일별 예약 수와 하루 평균(취소 제외)</caption>
          <thead><tr><th scope="col">요일</th><th scope="col">예약</th><th scope="col">하루 평균</th></tr></thead>
          <tbody>
            {report.byWeekday.map((w) => (
              <tr key={w.weekday}>
                <th scope="row">{WEEKDAY_LABELS[w.weekday]}</th>
                <td><Bar value={w.count} max={maxWeekday} />{w.count}건</td>
                <td>{averageText(w.average)} <span className="report-muted">({w.days}일)</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section id="report-hour" title="시간대별 예약" note="예약 시각의 시(時)별 건수입니다(취소 제외). 예약이 없는 시간대는 표에 없습니다.">
        {report.byHour.length === 0 ? <p className="report-empty">기간 안 예약이 없습니다.</p> : (
          <table className="report-table report-table--bars">
            <caption className="visually-hidden">시간대별 예약 수</caption>
            <thead><tr><th scope="col">시간</th><th scope="col">예약</th></tr></thead>
            <tbody>
              {report.byHour.map((h) => (
                <tr key={h.hour}><th scope="row">{h.hour}시</th><td><Bar value={h.count} max={maxHour} />{h.count}건</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section id="report-contacts" title="연락 결과" note={`기간 안 연락 기록 ${contacts.total}건(고객 ${contacts.contactedCustomers}명)`}>
        <table className="report-table">
          <caption className="visually-hidden">결과별 연락 기록 수</caption>
          <thead><tr><th scope="col">결과</th><th scope="col">건수</th></tr></thead>
          <tbody>
            {Object.entries(CONTACT_RESULT_LABELS).map(([key, label]) => (
              <tr key={key}><th scope="row">{label}</th><td>{contacts.byResult[key]}건</td></tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section id="report-canceled" title={`취소 후 미재예약 ${report.canceledNotRebooked.count}대`} note={REPORT_TEXT.CANCEL_NOTE}>
        {report.canceledNotRebooked.items.length === 0 ? <p className="report-empty">해당 차량이 없습니다.</p> : (
          <ul className="report-list">
            {report.canceledNotRebooked.items.map((item) => (
              <li key={item.vehicleId}>
                <Link to={vehicleLink(item.vehicleId)}>{`${item.customerName} · ${item.plateNumber}`}</Link>
                <span className="report-muted">취소된 예약 {dateDotText(item.canceledReservationDate)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="report-assignee" title="담당별 배정" note={REPORT_TEXT.ASSIGNEE_NOTE}>
        {report.byAssignee.length === 0 ? <p className="report-empty">기간 안 예약이 없습니다.</p> : (
          <table className="report-table report-table--bars">
            <caption className="visually-hidden">담당 정비사별 예약(취소 제외)과 방문 완료 건수</caption>
            <thead><tr><th scope="col">담당</th><th scope="col">배정</th><th scope="col">방문 완료</th></tr></thead>
            <tbody>
              {report.byAssignee.map((a) => (
                <tr key={a.staffId}>
                  <th scope="row">{a.name}</th>
                  <td><Bar value={a.reservations} max={maxAssignee} />{a.reservations}건</td>
                  <td>{a.completed}건</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section id="report-items" title="항목별 정비 기록" note={REPORT_TEXT.ITEM_NOTE}>
        {report.byItem.length === 0 ? <p className="report-empty">기간 안 정비 기록이 없습니다.</p> : (
          <table className="report-table">
            <caption className="visually-hidden">항목별·구분별 정비 기록 수</caption>
            <thead>
              <tr>
                <th scope="col">항목</th><th scope="col">합계</th>
                {Object.values(RECORD_TYPE_WORDS).map((w) => <th key={w} scope="col">{w}</th>)}
              </tr>
            </thead>
            <tbody>
              {report.byItem.map((item) => (
                <tr key={item.itemId}>
                  <th scope="row">{item.name}</th>
                  <td>{item.total}건</td>
                  {Object.keys(RECORD_TYPE_WORDS).map((t) => <td key={t}>{item.byType[t]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  )
}
