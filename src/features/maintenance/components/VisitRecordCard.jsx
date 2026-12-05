import { dateDotText } from '@/shared/lib/date'
import { ItemLabel } from '@/shared/ui/ItemIcon.jsx'
import {
  CUSTOMER_STATEMENT_LABEL, INSPECT_RESULT_LABELS, RECORD_TYPE_LABELS, isCustomerStatement, kmText,
} from '../maintenanceFlow'
import { RECORD_EDIT_TEXT } from '../recordEditFlow'
import { VISIT_DETAIL_TEXT } from '../visitDetailFlow'
import './visitHistory.css'
import './visitRecordCard.css'

// S-11 「이 방문의 기록」 카드 한 장 (P1-보완 03-3, chagok-docs#314 ②ⓑ·③). 기록 1행 = 카드 1장.
// - 항목·구분·점검 결과·고객 진술, 기록 날짜·주행거리·담당·메모 전체를 보인다(S-07 줄에서는 방문과 다를 때만 보이던 값도 모두).
// - 「수정됨」(08 11 edited) → 수정 이력 패널(38), 「수정」 → M-03(37) — S-07 정비 이력과 같은 규칙·같은 문구(recordEditFlow).
//   비활성이어도 초점은 받아 이유를 읽게 aria-disabled. actions가 없으면 두 버튼 모두 그리지 않는다(연결 안 된 버튼 금지).
// - 「이 항목의 지난 기록」: 화면이 넘긴 previous(최대 3건, visitDetailFlow.previousRecords). 날짜·구분·결과만.
// props: record(08 55 records[]), previous: { status: 'loading'|'ready'|'error', items: PreviousRecord[], partial?(11 첫 쪽만 봄),
//          outside?(이 방문이 11 첫 쪽 밖 — 지난 기록 대신 정비 이력 안내) },
//        actions(선택): { permissionOf(record) → { enabled, reason }, onEdit(record), onShowRevisions(record) }

function Fact({ label, children }) {
  return (
    <div className="record-card__fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function previousText(item) {
  return [dateDotText(item.date), RECORD_TYPE_LABELS[item.type], item.inspectResult ? INSPECT_RESULT_LABELS[item.inspectResult] : null]
    .filter(Boolean)
    .join(' · ')
}

export default function VisitRecordCard({ record, previous, actions }) {
  const permission = actions ? actions.permissionOf(record) : null
  const reasonId = `record-card-${record.recordId}-edit-reason`
  const titleId = `record-card-${record.recordId}-title`
  return (
    <article className="record-card" aria-labelledby={titleId}>
      <header className="record-card__head">
        <h3 id={titleId} className="record-card__title">
          <ItemLabel name={record.itemName} />
        </h3>
        <span className={`visit-record__type visit-record__type--${record.type.toLowerCase()}`}>{RECORD_TYPE_LABELS[record.type]}</span>
        {record.inspectResult && (
          <span className={`visit-record__result visit-record__result--${record.inspectResult.toLowerCase()}`}>
            {INSPECT_RESULT_LABELS[record.inspectResult]}
          </span>
        )}
        {isCustomerStatement(record) && <span className="visit-record__source">{CUSTOMER_STATEMENT_LABEL}</span>}
        {actions && (
          <span className="record-card__actions">
            {record.edited && (
              <button
                type="button"
                className="visit-record__edited"
                aria-label={`${record.itemName} ${RECORD_EDIT_TEXT.EDITED} — 수정 이력 보기`}
                onClick={() => actions.onShowRevisions(record)}
              >
                {RECORD_EDIT_TEXT.EDITED}
              </button>
            )}
            <button
              type="button"
              className="visit-record__edit"
              aria-label={`${record.itemName} 기록 ${RECORD_EDIT_TEXT.EDIT}`}
              aria-disabled={permission.enabled ? undefined : 'true'}
              aria-describedby={permission.enabled ? undefined : reasonId}
              title={permission.reason ?? undefined}
              onClick={() => {
                if (permission.enabled) actions.onEdit(record)
              }}
            >
              {RECORD_EDIT_TEXT.EDIT}
            </button>
            {!permission.enabled && (
              <span id={reasonId} className="visually-hidden">
                {permission.reason}
              </span>
            )}
          </span>
        )}
      </header>
      <dl className="record-card__facts">
        <Fact label="기록 날짜">{dateDotText(record.date)}</Fact>
        <Fact label="주행거리">{kmText(record.mileage) ?? '—'}</Fact>
        <Fact label="담당">{record.staff.name}</Fact>
        <Fact label="메모">{record.memo ? <span className="record-card__memo">{record.memo}</span> : '—'}</Fact>
      </dl>
      <section className="record-card__previous" aria-label={`${record.itemName} ${VISIT_DETAIL_TEXT.PREVIOUS_TITLE}`}>
        <h4 className="record-card__previous-title">{VISIT_DETAIL_TEXT.PREVIOUS_TITLE}</h4>
        {previous.status === 'loading' && <p className="record-card__previous-note">불러오는 중…</p>}
        {previous.status === 'error' && <p className="record-card__previous-note">{VISIT_DETAIL_TEXT.PREVIOUS_FAILED}</p>}
        {previous.status === 'ready' && previous.outside && <p className="record-card__previous-note">{VISIT_DETAIL_TEXT.OUTSIDE_RECENT}</p>}
        {previous.status === 'ready' && !previous.outside &&
          (previous.items.length === 0 ? (
            <p className="record-card__previous-note">
              {previous.partial ? VISIT_DETAIL_TEXT.NO_PREVIOUS_RECENT : VISIT_DETAIL_TEXT.NO_PREVIOUS}
            </p>
          ) : (
            <ol className="record-card__previous-list">
              {previous.items.map((item) => (
                <li key={item.recordId}>{previousText(item)}</li>
              ))}
            </ol>
          ))}
      </section>
    </article>
  )
}
