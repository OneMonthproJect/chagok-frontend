import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PATHS, vehiclePath } from '@/app/paths'
import { dateDotText, todaySeoul } from '@/shared/lib/date'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import { ROLE_LABEL } from '@/features/auth/api'
import { useMe } from '@/features/auth/useMe'
import { GO_HOME_LABEL, NOT_FOUND_DESCRIPTION, NOT_FOUND_TITLE, parseVehicleId } from '@/features/customer/detailFlow'
import { LOAD_FAILED_MESSAGE, RELOAD_LABEL } from '@/features/customer/searchFlow'
import { useVehicleDetail } from '@/features/customer/useVehicleDetail'
import RecordEditModal from '@/features/maintenance/components/RecordEditModal.jsx'
import RecordRevisionPanel from '@/features/maintenance/components/RecordRevisionPanel.jsx'
import VisitDiagram from '@/features/maintenance/components/VisitDiagram.jsx'
import VisitRecordCard from '@/features/maintenance/components/VisitRecordCard.jsx'
import { CUSTOMER_STATEMENT_LABEL, kmText } from '@/features/maintenance/maintenanceFlow'
import { editPermission, visitPartsPermission } from '@/features/maintenance/recordEditFlow'
import { useItemOptions } from '@/features/maintenance/useItemOptions'
import { useServiceItems } from '@/features/maintenance/useServiceItems'
import { useVisitDetail } from '@/features/maintenance/useVisitDetail'
import { useVisitHistory } from '@/features/maintenance/useVisitHistory'
import { VISIT_DETAIL_TEXT, isOutsideRecent, parseVisitKey, previousRecords, visitSummary } from '@/features/maintenance/visitDetailFlow'
import { useAssignees } from '@/features/reservation/useAssignees'
import VisitPartsSection from './VisitPartsSection.jsx'
import './VisitDetailPage.css'

// S-11 방문 상세 (P1-보완 03-3, chagok-docs#317·#314, 08 55·09·11·13). 읽기 전용 화면 — 기록 입력·삭제 없음, 수정은 기존 M-03.
// - 주소 `/vehicles/:vehicleId/visits/:visitKey` → 55(방문 한 건)가 본문. 새로 고침·주소 공유로도 열린다.
//   주소 형식이 틀리면(vehicleId가 양의 정수가 아니거나 visitKey가 UUID 36자가 아님) 부르지 않고 찾을 수 없음.
//   55의 404(없는 차량·남의 차량·그 차량에 없는 방문, X2·X14)는 「찾을 수 없습니다.」 + 「홈으로」(09 5장, 있는지 드러내지 않음).
// - 함께 부르는 것(영역마다 따로 실패 안내 + 사람이 누르는 다시 불러오기, POL-125):
//   09(차량번호·차종 — 머리와 M-03의 차량 표시), 11 첫 쪽 한 번(항목별 지난 기록, #314 ③ — 새 조회 없이 그 안에서),
//   13(도면의 itemId → code). 각 feature는 이 화면에서만 합친다(CONVENTIONS 7장).
// - 영역: ⓐ 방문 요약(방문일·주행거리·담당·기록 건수·고객 진술 여부) ⓑ 이 방문의 기록 카드 ⓒ 도면 재활용(#314 ②).
// - 기록 수정·수정 이력은 S-07과 같은 규칙(recordEditFlow.editPermission, M-03 37, 38 패널). 저장하면 55·11을 다시 부른다.
//   409면 55만 다시 불러 같은 기록의 최신 version으로 모달을 바꾸고 입력은 둔다(POL-124). 담당 후보는 08 36.
//   LIMIT: M-03 조립(RecordEditDialog)은 S-07과 같은 몇 줄을 이 화면에도 둔다 — 화면끼리 import하지 않는다(CONVENTIONS 7장).
// - ⓓ 사용 부품(P2-E4 2단계, chagok-frontend#223): 83 목록 + 「사용 부품 고치기」(84) — VisitPartsSection. 기록 카드 아래.
// - 「← 차량 상세」는 S-07로 돌아간다(펼친 「더 보기」 상태는 유지하지 않음 — #314 ① 가안 「어렵다면 맨 위로」).

export default function VisitDetailPage() {
  const params = useParams()
  const vehicleId = parseVehicleId(params.vehicleId)
  const visitKey = parseVisitKey(params.visitKey)
  const visit = useVisitDetail(vehicleId, visitKey)
  const vehicle = useVehicleDetail(visitKey == null ? null : vehicleId)
  const history = useVisitHistory(visitKey == null ? null : vehicleId)
  const items = useServiceItems()
  const { me, error: meError } = useMe()
  const today = todaySeoul()
  const [editId, setEditId] = useState(null) // M-03을 연 기록 id(최신 값은 55에서 찾는다)
  const [revisionRecord, setRevisionRecord] = useState(null)

  const notFound = visit.status === 'notFound'
  const editTarget = editId != null && visit.data ? visit.data.records.find((r) => r.recordId === editId) ?? null : null
  const recordActions = {
    permissionOf: (record) => editPermission(record, me, today, meError != null),
    onEdit: (record) => setEditId(record.recordId),
    onShowRevisions: (record) => setRevisionRecord(record),
  }
  const backTo = vehicleId == null ? PATHS.CUSTOMERS : vehiclePath(vehicleId)
  const plate = vehicle.data ? [vehicle.data.plateNumber, vehicle.data.model].filter(Boolean).join(' · ') : null

  return (
    <div className="s11">
      <header className="s11__header">
        <Link className="s11__back" to={backTo}>
          <span aria-hidden="true">←</span> {VISIT_DETAIL_TEXT.BACK}
        </Link>
        <h1 className="s11__title">{VISIT_DETAIL_TEXT.TITLE}</h1>
        {!notFound && plate && <p className="s11__subtitle">{plate}</p>}
      </header>
      <VisitDetailBody
        visit={visit}
        history={history}
        items={items}
        recordActions={recordActions}
        partsSection={
          visit.data && (
            <VisitPartsSection
              vehicleId={vehicleId}
              visitKey={visitKey}
              permission={visitPartsPermission(visit.data, me, today, meError != null)}
            />
          )
        }
      />
      {/* 409 뒤 55 다시 부르기가 실패해 visit.data가 비어도 모달·입력을 유지한다(POL-124) — 연 기록은 RecordEditDialog가 붙잡는다 */}
      {editId != null && (
        <RecordEditDialog
          record={editTarget}
          // 409 뒤 55가 404(그사이 방문이 없어짐)여도 「기록이 없어짐」으로 막는다 — 열린 모달에서 옛 version으로 저장하지 않게(#192 PM 사후 리뷰 minor)
          missing={editTarget == null && (visit.status === 'ready' || visit.status === 'notFound')}
          reloadFailed={visit.status === 'error'}
          vehicleLabel={vehicle.data?.plateNumber ?? ''}
          today={today}
          refreshing={visit.status === 'loading'}
          onSaved={() => {
            setEditId(null)
            visit.reload()
            history.reload()
          }}
          onConflict={visit.reload}
          onClose={() => setEditId(null)}
        />
      )}
      {visit.data && revisionRecord && (
        <RecordRevisionPanel
          recordId={revisionRecord.recordId}
          title={`${revisionRecord.itemName} · ${dateDotText(revisionRecord.date)}`}
          onClose={() => setRevisionRecord(null)}
        />
      )}
    </div>
  )
}

/** M-03 (기록 수정) — S-07의 같은 이름 조립과 같다. 항목(08 13)·담당 후보(08 36)는 열 때만 부른다 */
function RecordEditDialog({ record, missing, reloadFailed, vehicleLabel, today, refreshing, onSaved, onConflict, onClose }) {
  const itemOptions = useItemOptions()
  const assignees = useAssignees()
  const mechanicOptions = (assignees.data ?? []).map((c) => ({ staffId: c.staffId, label: `${c.name} (${ROLE_LABEL[c.role] ?? c.role})` }))
  // 409 뒤 다시 받은 55에 그 기록이 없으면(그사이 바뀜) 연 때 값을 둘 수 없으니 모달은 missing 안내만 보이게 연 기록을 유지한다
  const [opened] = useState(record)
  const shown = record ?? opened
  if (!shown) return null
  return (
    <RecordEditModal
      key={shown.recordId}
      record={shown}
      missing={missing}
      reloadFailed={reloadFailed}
      vehicleLabel={vehicleLabel}
      items={itemOptions}
      mechanicOptions={mechanicOptions}
      today={today}
      refreshing={refreshing}
      onSaved={onSaved}
      onConflict={onConflict}
      onClose={onClose}
    />
  )
}

function VisitDetailBody({ visit, history, items, recordActions, partsSection }) {
  const navigate = useNavigate()
  if (visit.status === 'notFound') {
    return (
      <section className="s11__card">
        <EmptyState
          title={NOT_FOUND_TITLE}
          description={NOT_FOUND_DESCRIPTION}
          action={{ label: GO_HOME_LABEL, onClick: () => navigate(PATHS.HOME) }}
        />
      </section>
    )
  }
  if (visit.status === 'error') {
    return (
      <section className="s11__card s11__card--padded">
        <ErrorNotice title={LOAD_FAILED_MESSAGE} error={visit.error} onRetry={visit.reload} retryLabel={RELOAD_LABEL} />
      </section>
    )
  }
  if (!visit.data) {
    return <Skeleton shape="cards" sizes={[120, 360]} />
  }

  const data = visit.data
  const previousStatus = history.status === 'ready' ? 'ready' : history.status === 'loading' ? 'loading' : 'error'
  const totalPages = history.last?.totalPages ?? 0
  const outside = previousStatus === 'ready' && isOutsideRecent(history.visits, data, totalPages)
  return (
    <div className={`s11__body${visit.status === 'loading' ? ' s11__body--refreshing' : ''}`}>
      <VisitSummary visit={data} />
      <section className="s11__card s11__card--padded" aria-labelledby="s11-records-title">
        <h2 id="s11-records-title" className="s11__section-title">
          {VISIT_DETAIL_TEXT.RECORDS_TITLE}
        </h2>
        <div className="s11__records">
          {data.records.map((record) => (
            <VisitRecordCard
              key={record.recordId}
              record={record}
              previous={{
                status: previousStatus,
                items: previousStatus === 'ready' && !outside ? previousRecords(history.visits, data, record.itemId) : [],
                // 11 첫 쪽(10회)만 본다(#314 ③). 쪽이 더 있으면 「없다」고 단정하지 않고 범위를 밝힌다
                partial: previousStatus === 'ready' && totalPages > 1,
                // 이 방문이 첫 쪽 밖이면 지난 기록을 알 수 없으므로 정비 이력으로 안내한다(chagok-frontend#192 PM 사후 리뷰)
                outside,
              }}
              actions={recordActions}
            />
          ))}
        </div>
        {history.status === 'error' && (
          <ErrorNotice title={VISIT_DETAIL_TEXT.PREVIOUS_FAILED} error={history.error} onRetry={history.reload} retryLabel={RELOAD_LABEL} />
        )}
        {history.status === 'ready' && <p className="s11__note">{VISIT_DETAIL_TEXT.PREVIOUS_MORE}</p>}
      </section>
      {partsSection}
      <section className="s11__card s11__card--padded" aria-labelledby="s11-diagram-title">
        <h2 id="s11-diagram-title" className="s11__section-title">
          {VISIT_DETAIL_TEXT.DIAGRAM_TITLE}
        </h2>
        <p className="s11__note">{VISIT_DETAIL_TEXT.DIAGRAM_NOTE}</p>
        {items.status === 'error' ? (
          <ErrorNotice title={VISIT_DETAIL_TEXT.ITEMS_FAILED} error={items.error} onRetry={items.reload} retryLabel={RELOAD_LABEL} />
        ) : items.data ? (
          <VisitDiagram items={items.data} visit={data} />
        ) : (
          <Skeleton sizes={[240]} />
        )}
      </section>
    </div>
  )
}

/** ⓐ 방문 요약 (#314 ②ⓐ) */
function VisitSummary({ visit }) {
  const { recordCount, hasCustomerStatement } = visitSummary(visit)
  return (
    <section className="s11__card s11__card--padded" aria-labelledby="s11-summary-title">
      <h2 id="s11-summary-title" className="s11__section-title">
        {VISIT_DETAIL_TEXT.SUMMARY_TITLE}
      </h2>
      <dl className="s11__summary">
        <div>
          <dt>방문일</dt>
          <dd>{dateDotText(visit.visitDate)}</dd>
        </div>
        <div>
          <dt>주행거리</dt>
          <dd>{kmText(visit.mileage) ?? '—'}</dd>
        </div>
        <div>
          <dt>담당 정비사</dt>
          <dd>{visit.staffName || '—'}</dd>
        </div>
        <div>
          <dt>기록</dt>
          <dd>
            {recordCount}건{hasCustomerStatement && <span className="s11__tag">{CUSTOMER_STATEMENT_LABEL} 포함</span>}
          </dd>
        </div>
      </dl>
    </section>
  )
}
