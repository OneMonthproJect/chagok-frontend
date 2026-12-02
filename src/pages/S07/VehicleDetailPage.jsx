import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { PATHS, QUERY, customerPath, visitPath } from '@/app/paths'
import { dateDotText } from '@/shared/lib/date'
import Button from '@/shared/ui/Button.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import ItemStatusList from '@/shared/ui/ItemStatusList.jsx'
import VehicleCustomerHeader from '@/features/customer/components/VehicleCustomerHeader.jsx'
import VehicleEditForm from '@/features/customer/components/VehicleEditForm.jsx'
import {
  GO_HOME_LABEL,
  NOT_FOUND_DESCRIPTION,
  NOT_FOUND_TITLE,
  listSearchFrom,
  parseVehicleId,
} from '@/features/customer/detailFlow'
import LifecycleActions from '@/features/customer/components/LifecycleActions.jsx'
import { EDIT_LABEL } from '@/features/customer/editFlow'
import { INACTIVE_VEHICLE_NOTE, vehicleAction } from '@/features/customer/lifecycleFlow'
import { useLifecycleAction } from '@/features/customer/useLifecycleAction'
import { LOAD_FAILED_MESSAGE, RELOAD_LABEL } from '@/features/customer/searchFlow'
import { useVehicleDetail } from '@/features/customer/useVehicleDetail'
import RecordEditModal from '@/features/maintenance/components/RecordEditModal.jsx'
import RecordRevisionPanel from '@/features/maintenance/components/RecordRevisionPanel.jsx'
import VisitHistory from '@/features/maintenance/components/VisitHistory.jsx'
import VisitHistoryDialog from '@/features/maintenance/components/VisitHistoryDialog.jsx'
import DiagramViewToggle from '@/features/maintenance/components/DiagramViewToggle.jsx'
import VehicleDiagram from '@/features/maintenance/components/VehicleDiagram.jsx'
import VehicleDiagramViews from '@/features/maintenance/components/VehicleDiagramViews.jsx'
import { DEFAULT_DIAGRAM_VIEW, DIAGRAM_NOTE, DIAGRAM_TITLE } from '@/features/maintenance/vehicleDiagramFlow'
import {
  HISTORY_OPEN_LABELS, ITEM_STATUS_NOTE, RECORD_VISIT_LABEL, VISIT_SAVED_MESSAGE, VISIT_SAVED_STATE, itemStatusTableRows,
} from '@/features/maintenance/maintenanceFlow'
import { editPermission, findRecord } from '@/features/maintenance/recordEditFlow'
import { useItemStatus } from '@/features/maintenance/useItemStatus'
import { useVisitHistory } from '@/features/maintenance/useVisitHistory'
import ReservationFormModal from '@/features/reservation/components/ReservationFormModal.jsx'
import { useAssignees } from '@/features/reservation/useAssignees'
import { ROLE_LABEL } from '@/features/auth/api'
import { useMe } from '@/features/auth/useMe'
import { useHomeSummaryContext } from '@/features/home/homeSummaryContext'
import { todaySeoul } from '@/shared/lib/date'
import { useItemOptions } from '@/features/maintenance/useItemOptions'
import './VehicleDetailPage.css'
import Skeleton from '@/shared/ui/Skeleton.jsx'

// S-07 차량 상세 (09 S-07·5장, F-CUS-05, 08 09·10·11, 디자인 v3.0 S-07-vehicle-detail).
// - 주소 `/vehicles/:vehicleId` → 09(차량·고객, features/customer) · 10(항목 상태, 주행거리 없이 날짜 기준) · 11(방문 이력) 을 함께 부른다.
//   두 feature는 이 화면에서만 합친다(CONVENTIONS 7장). 양의 정수가 아니면 부르지 않고 찾을 수 없음.
// - 상태(미확인/여유/임박/도래)·도래 근거·다음 정비일·다음 km는 서버 값 그대로(재계산 없음). 표는 shared/ui ItemStatusList(table).
// - 404(없는 차량·다른 정비소 차량, X2·X6)는 셋 중 하나라도 404면 "찾을 수 없습니다." + "홈으로"(09 5장, 있는지 드러내지 않음).
//   그 밖의 실패는 영역마다 "불러오지 못했습니다." + 사람이 누르는 "다시 불러오기"(POL-125).
// - 위쪽 "고객·차량"은 S-05로, 고객명은 S-06으로. S-05에서 이어 왔으면 그때의 검색어·쪽(`listSearch`)을 넘긴다.
// - 머리 오른쪽 버튼(09 S-07 버튼, 디자인 v3.0): [예약] → M-02(차량을 채워 염, 09 M-02) · [방문 기록] → S-08(`/visits/new?vehicleId=`).
//   이력이 없을 때의 "방문 기록"(09 5장)도 S-08로. 차량을 불러온 뒤에만 보인다(찾을 수 없음·실패 때는 없음).
//   M-02 저장 뒤 이동은 09에 없어 S-04처럼 닫기만 한다. 같은 차량의 유효 예약(409)이면 S-04처럼 S-02 그 예약 패널로.
// - [수정](#32, 08 23): 차량·고객 머리 아래 인라인 입력(차량만, 고객은 S-06에서). 저장하면 닫고 09를 다시 불러온다.
//   409 동시 수정(그 사이 방문 기록 저장 포함)이면 09를 다시 불러 머리에 최신 값을 보이고 입력은 그대로 둔다(POL-124).
//   LIMIT: 다시 불러오기(09)마저 실패하면 머리 영역이 "불러오지 못했습니다."로 바뀌어 입력이 사라진다(S-06과 같은 한계, 같은 개선 시점).
// - 기록 수정(#34, F-MNT-04, 08 37·38): 정비 이력 줄의 [수정] → M-03, "수정됨" → 수정 이력 패널.
//   [수정] 활성은 로그인 계정(08 03)·기록 담당(11 staff)·오늘(서울)로 미리 알려 주고(recordEditFlow.editPermission) 최종 판정은 서버(403).
//   M-03 담당 후보는 08 36(features/reservation useAssignees)을 이 화면에서 받아 넘긴다(feature끼리 import 금지). 항목은 08 13.
//   저장하면 닫고 11·10을 다시 불러온다(수정 즉시 다음 정비일·상태 반영, H2). 409면 11만 다시 불러 모달의 기록을 최신으로 바꾸고 입력은 둔다.
// - (P1 #134, F-CUS-10, 09 S-07, 08 8.5) [비활성화]/[활성화]: 사장(03 role)만, 확인 대화상자를 거쳐 46·47. 성공하면 09를 다시 부른다.
//   비활성 차량은 [예약]·[방문 기록](이력 없음 버튼 포함)을 막고 안내한다(서버도 409).
//   고객 상태는 08 09 응답에 없어 「고객이 비활성이면 미리 막기」를 하지 못한다 — 46·47의 409 INVALID_STATUS_TRANSITION을 받으면
//   「고객을 먼저 활성화해 주세요」로 안내하고 09를 다시 부른다(#134 ❓, 08이 기준이라 프론트에서 우회하지 않음).
// - (P1 #113, F-CUS-08, D-33, 09 S-07 「약식 도면」) 머리 아래 약식 도면: 이미 부른 10 결과를 그대로 넘긴다(새 요청 없음).
//   읽기 전용이고, 불러오는 중·실패는 점검 주기 표와 같은 방식(영역마다 안내 + 사람이 누르는 다시 불러오기).
//   보기 전환(기본점검·상세도면·함께 보기, chagok-docs#306)은 화면 안에서만 — 저장하지 않고 열 때마다 기본점검. 상세도면은 정적 참고 그림.
// - (P1-보완 03-3, chagok-docs#314 ①) 정비 이력 방문 줄 오른쪽 「상세보기 →」 → S-11 방문 상세(`/vehicles/:vehicleId/visits/:visitKey`).

export default function VehicleDetailPage() {
  const { vehicleId: rawId } = useParams()
  const location = useLocation()
  const vehicleId = parseVehicleId(rawId)
  const vehicle = useVehicleDetail(vehicleId)
  const itemStatus = useItemStatus(vehicleId)
  const history = useVisitHistory(vehicleId)
  const listSearch = listSearchFrom(location.state)
  const navigate = useNavigate()
  const [reserving, setReserving] = useState(false)
  const [editing, setEditing] = useState(false)
  const { me, error: meError } = useMe()
  const today = todaySeoul()
  const [recordEdit, setRecordEdit] = useState(null) // { record, visit } — M-03을 연 기록(11에서 읽은 값)
  const [revisionRecord, setRevisionRecord] = useState(null) // 수정 이력 패널을 연 기록
  // S-08 저장 성공으로 왔으면 저장 완료 안내(#110 21절). 화면 상태에서 표시를 지워 새로 고치거나 뒤로 와도 다시 뜨지 않게 한다
  const [savedNotice, setSavedNotice] = useState(location.state?.[VISIT_SAVED_STATE] === true)
  useEffect(() => {
    if (location.state?.[VISIT_SAVED_STATE] !== true) return
    const rest = { ...location.state }
    delete rest[VISIT_SAVED_STATE]
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: Object.keys(rest).length > 0 ? rest : null })
  }, [location, navigate])
  // 이 페이지는 /vehicles/:vehicleId가 바뀌어도 다시 마운트되지 않는다. 다른 차량으로 바뀌면 열려 있던 입력·모달·패널을 닫는다
  // (안 그러면 이전 차량의 기록이 새 차량 화면에서 수정 모달로 남는다)
  const [shownFor, setShownFor] = useState(vehicleId)
  if (shownFor !== vehicleId) {
    setShownFor(vehicleId)
    setReserving(false)
    setEditing(false)
    setRecordEdit(null)
    setRevisionRecord(null)
    setSavedNotice(false)
  }
  // 409 뒤 11을 다시 받으면 같은 기록의 최신 값·version으로 바꾼다. 다시 받는 중에는 연 때 값을 그대로 둔다(입력 유지).
  const latestEdit = recordEdit && history.status === 'ready' ? findRecord(history.visits, recordEdit.record.recordId) : null
  const editTarget = latestEdit ?? recordEdit
  const recordActions = {
    permissionOf: (record) => editPermission(record, me, today, meError != null),
    onEdit: (record, visit) => {
      setSavedNotice(false) // 다른 저장 작업을 시작하면 앞 저장 안내는 닫는다(리뷰 지적, #110)
      setRecordEdit({ record, visit })
    },
    onShowRevisions: (record) => setRevisionRecord(record),
  }

  const lifecycle = useLifecycleAction({ onSuccess: () => vehicle.reload(), onReload: vehicle.reload })
  const notFound = [vehicle.status, itemStatus.status, history.status].includes('notFound')
  const loaded = vehicle.data && !notFound ? vehicle.data : null
  const inactive = loaded?.active === false
  const recordVisit = () =>
    navigate(`${PATHS.VISIT_NEW}?${new URLSearchParams({ [QUERY.VEHICLE_ID]: String(loaded.vehicleId) })}`)
  const notice = lifecycle.notice

  return (
    <div className="s07">
      <header className="s07__header">
        <div>
          <Link className="s07__back" to={`${PATHS.CUSTOMERS}${listSearch}`}>
            <span aria-hidden="true">‹</span> 고객·차량
          </Link>
          <h1 className="s07__title">차량 상세</h1>
        </div>
        {loaded && (
          <div className="s07__actions">
            {!editing && (
              <Button variant="secondary" onClick={() => { setSavedNotice(false); setEditing(true) }}>
                {EDIT_LABEL}
              </Button>
            )}
            <LifecycleActions
              // 09 응답에 active가 없으면(43~47 이전 서버) 버튼을 두지 않는다 — 연결 안 된 버튼 금지(09 0장), S-06의 status 없음과 같은 판단
              actions={me?.role === 'OWNER' && typeof loaded.active === 'boolean' ? [vehicleAction(loaded.active)] : []}
              targetLabel={`${loaded.plateNumber} 차량`}
              onRun={(action) => { setSavedNotice(false); return lifecycle.run(action, loaded.vehicleId) }}
            />
            <Button variant="secondary" disabled={inactive} onClick={() => { setSavedNotice(false); setReserving(true) }}>
              예약
            </Button>
            <Button disabled={inactive} onClick={recordVisit}>{RECORD_VISIT_LABEL}</Button>
          </div>
        )}
      </header>
      {savedNotice && <ErrorNotice tone="success" title={VISIT_SAVED_MESSAGE} />}
      {notice && <ErrorNotice tone={notice.tone} title={notice.title} body={notice.body} error={notice.error} />}
      {inactive && <ErrorNotice tone="info" title={INACTIVE_VEHICLE_NOTE} />}
      <VehicleDetailBody
        vehicle={vehicle}
        itemStatus={itemStatus}
        history={history}
        listSearch={listSearch}
        onRecordVisit={loaded && !inactive ? recordVisit : undefined}
        recordActions={loaded ? recordActions : undefined}
        editForm={
          loaded &&
          editing && (
            <VehicleEditForm
              vehicle={loaded}
              refreshing={vehicle.status === 'loading'}
              onSaved={(kind) => {
                setEditing(false)
                if (kind === 'saved') vehicle.reload()
              }}
              onConflict={vehicle.reload}
              onCancel={() => setEditing(false)}
            />
          )
        }
      />
      {loaded && editTarget && (
        <RecordEditDialog
          target={editTarget}
          missing={recordEdit != null && history.status === 'ready' && latestEdit == null}
          reloadFailed={history.status === 'error'}
          vehicleLabel={loaded.plateNumber}
          today={today}
          refreshing={history.status === 'loading'}
          onSaved={() => {
            setRecordEdit(null)
            history.reload()
            itemStatus.reload() // 수정 즉시 상태·다음 정비일 반영 (H2)
            vehicle.reload() // 주행거리 수정이 차량 최근 주행거리를 올릴 수 있다 (08 37, POL-60)
          }}
          onConflict={history.reload}
          onClose={() => setRecordEdit(null)}
        />
      )}
      {loaded && revisionRecord && (
        <RecordRevisionPanel
          recordId={revisionRecord.recordId}
          title={`${revisionRecord.itemName} · ${dateDotText(revisionRecord.date)}`}
          onClose={() => setRevisionRecord(null)}
        />
      )}
      {loaded && reserving && !inactive && (
        <ReserveModal
          vehicle={loaded}
          me={me}
          onClose={() => setReserving(false)}
          onOpenExisting={(reservationId) => {
            setReserving(false)
            navigate(`${PATHS.HOME}?${new URLSearchParams({ [QUERY.RESERVATION]: String(reservationId) })}`)
          }}
        />
      )}
    </div>
  )
}

/** M-02 (차량을 채워 염). 예약 목적 항목(08 13)은 M-02를 열 때만 부른다. 로그인 계정(08 03, 담당 기본값 #37)은 화면이 받아 둔 값 */
function ReserveModal({ vehicle, me, onClose, onOpenExisting }) {
  const items = useItemOptions()
  const homeSummary = useHomeSummaryContext() // 사이드바 건수(08 04, #144 후속) — 등록 뒤 다시 부른다(앱 틀 밖이면 null)
  return (
    <ReservationFormModal
      mode="create"
      initialVehicle={{ vehicleId: vehicle.vehicleId, plateNumber: vehicle.plateNumber, customerName: vehicle.customer.name }}
      items={items}
      login={me}
      onSaved={() => {
        homeSummary?.reload()
        onClose()
      }}
      onClose={onClose}
      onOpenExisting={onOpenExisting}
    />
  )
}

/**
 * M-03 (기록 수정). 항목(08 13)·담당 후보(08 36)는 열 때만 부른다. 후보를 받기 전·실패면 지금 담당만 고를 수 있다
 * (나머지 칸은 고칠 수 있음 — 담당 칸은 RecordEditModal이 지금 담당을 한 줄 더해 비지 않는다).
 */
function RecordEditDialog({ target, missing, reloadFailed, vehicleLabel, today, refreshing, onSaved, onConflict, onClose }) {
  const items = useItemOptions()
  const assignees = useAssignees()
  const mechanicOptions = (assignees.data ?? []).map((c) => ({ staffId: c.staffId, label: `${c.name} (${ROLE_LABEL[c.role] ?? c.role})` }))
  return (
    <RecordEditModal
      key={target.record.recordId}
      record={target.record}
      missing={missing}
      reloadFailed={reloadFailed}
      vehicleLabel={vehicleLabel}
      items={items}
      mechanicOptions={mechanicOptions}
      today={today}
      refreshing={refreshing}
      onSaved={onSaved}
      onConflict={onConflict}
      onClose={onClose}
    />
  )
}

function VehicleDetailBody({ vehicle, itemStatus, history, listSearch, onRecordVisit, recordActions, editForm }) {
  const navigate = useNavigate()
  // P1-보완 03(chagok-docs#317): 공통 「정비 이력」 대화상자(읽기 전용). 닫으면 그리지 않아 상태가 남지 않는다
  const [historyOpen, setHistoryOpen] = useState(false)

  if ([vehicle.status, itemStatus.status, history.status].includes('notFound')) {
    return (
      <section className="s07__card">
        <EmptyState
          title={NOT_FOUND_TITLE}
          description={NOT_FOUND_DESCRIPTION}
          action={{ label: GO_HOME_LABEL, onClick: () => navigate(PATHS.HOME) }}
        />
      </section>
    )
  }

  if (vehicle.status === 'error') {
    return (
      <section className="s07__card s07__card--padded">
        <ErrorNotice title={LOAD_FAILED_MESSAGE} error={vehicle.error} onRetry={vehicle.reload} retryLabel={RELOAD_LABEL} />
      </section>
    )
  }

  if (!vehicle.data) {
    return <Skeleton shape="cards" sizes={[150, 360]} />
  }

  const customer = vehicle.data.customer
  return (
    <div className="s07__body">
      <section className={`s07__card s07__card--padded${vehicle.status === 'loading' ? ' s07__card--refreshing' : ''}`}>
        <VehicleCustomerHeader
          vehicle={vehicle.data}
          customerLink={{ to: customerPath(customer.customerId), state: { listSearch } }}
        />
        {editForm && <div className="s07__edit">{editForm}</div>}
      </section>
      <DiagramArea key={vehicle.data.vehicleId} itemStatus={itemStatus} />
      <div className="s07__columns">
        <section className="s07__card" aria-labelledby="s07-item-status-title">
          <header className="s07__section-header">
            <h2 id="s07-item-status-title" className="s07__section-title">
              점검 주기
            </h2>
            <p className="s07__section-meta">{ITEM_STATUS_NOTE}</p>
          </header>
          <ItemStatusSection itemStatus={itemStatus} />
        </section>
        <section className="s07__card">
          <VisitHistorySection
            vehicleId={vehicle.data.vehicleId}
            history={history}
            onRecordVisit={onRecordVisit}
            recordActions={recordActions}
            onOpenDetail={() => setHistoryOpen(true)}
          />
        </section>
      </div>
      {historyOpen && (
        <VisitHistoryDialog
          key={`history-${vehicle.data.vehicleId}`} // 같은 부모의 DiagramArea(key=vehicleId)와 겹치지 않게
          vehicleId={vehicle.data.vehicleId}
          vehicle={{
            status: 'ready',
            plateNumber: vehicle.data.plateNumber,
            model: vehicle.data.model,
            modelYear: vehicle.data.modelYear,
            latestMileage: vehicle.data.latestMileage,
            customerName: customer.name,
          }}
          onClose={() => setHistoryOpen(false)}
        />
      )}
    </div>
  )
}

function ItemStatusSection({ itemStatus }) {
  const { status, data, error, reload } = itemStatus
  if (status === 'error') {
    return (
      <div className="s07__section-body">
        <ErrorNotice title={LOAD_FAILED_MESSAGE} error={error} onRetry={reload} retryLabel={RELOAD_LABEL} />
      </div>
    )
  }
  if (!data) return <Skeleton sizes={[240]} className="s07__section-loading" />
  return <ItemStatusList variant="table" items={itemStatusTableRows(data.items)} loading={status === 'loading'} />
}

/**
 * 약식 도면(#113): 보기 전환(기본점검·상세도면·함께 보기, chagok-docs#306). 보기는 저장하지 않는다 —
 * 차량마다 key로 새로 그려 열 때마다 기본점검. 기본점검은 점검 주기 표와 같은 10 결과·같은 불러오기 상태를 쓴다.
 */
function DiagramArea({ itemStatus }) {
  const [view, setView] = useState(DEFAULT_DIAGRAM_VIEW)
  return (
    <section className="s07__card s07__card--diagram" aria-labelledby="s07-diagram-title">
      <header className="s07__section-header s07__section-header--split">
        <div>
          <h2 id="s07-diagram-title" className="s07__section-title">
            {DIAGRAM_TITLE}
          </h2>
          <p className="s07__section-meta">{DIAGRAM_NOTE}</p>
        </div>
        <DiagramViewToggle value={view} onChange={setView} />
      </header>
      <div className="s07__section-body">
        <VehicleDiagramViews view={view} basic={<DiagramBasic itemStatus={itemStatus} />} />
      </div>
    </section>
  )
}

function DiagramBasic({ itemStatus }) {
  const { status, data, error, reload } = itemStatus
  if (status === 'error') {
    return <ErrorNotice title={LOAD_FAILED_MESSAGE} error={error} onRetry={reload} retryLabel={RELOAD_LABEL} />
  }
  if (!data) {
    return <Skeleton sizes={[240]} />
  }
  return <VehicleDiagram items={data.items} loading={status === 'loading'} />
}

function VisitHistorySection({ vehicleId, history, onRecordVisit, recordActions, onOpenDetail }) {
  const { status, visits, last, error, reload, hasMore, loadingMore, moreError, loadMore } = history
  if (status === 'error') {
    return (
      <div className="s07__section-body">
        <ErrorNotice title={LOAD_FAILED_MESSAGE} error={error} onRetry={reload} retryLabel={RELOAD_LABEL} />
      </div>
    )
  }
  if (status === 'loading' || !last) {
    return <Skeleton sizes={[240]} className="s07__section-loading" />
  }
  return (
    <VisitHistory
      visits={visits}
      visitCount={last.visitCount}
      hasMore={hasMore}
      loadingMore={loadingMore}
      moreError={moreError}
      onLoadMore={loadMore}
      onRecordVisit={onRecordVisit}
      recordActions={recordActions}
      // 방문 줄 「상세보기 →」 → S-11 (P1-보완 03-3, chagok-docs#314 ①). 주소는 app/paths 한 곳
      visitLink={(visit) => visitPath(vehicleId, visit.visitKey)}
      // 이력이 있을 때만(비어 있으면 화면에 이미 「정비 이력이 없습니다.」가 보인다)
      headerAction={
        visits.length > 0 && (
          <Button variant="secondary" size="sm" onClick={onOpenDetail}>
            {HISTORY_OPEN_LABELS.VEHICLE}
          </Button>
        )
      }
    />
  )
}
