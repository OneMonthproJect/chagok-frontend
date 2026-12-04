import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { PATHS, vehiclePath } from '@/app/paths'
import Button from '@/shared/ui/Button.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import AddVehicleInline from '@/features/customer/components/AddVehicleInline.jsx'
import ConsentHistoryDialog from '@/features/customer/components/ConsentHistoryDialog.jsx'
import CustomerEditForm from '@/features/customer/components/CustomerEditForm.jsx'
import CustomerInfoCard from '@/features/customer/components/CustomerInfoCard.jsx'
import CustomerVehicleList from '@/features/customer/components/CustomerVehicleList.jsx'
import VisitHistoryDialog from '@/features/maintenance/components/VisitHistoryDialog.jsx'
import { HISTORY_OPEN_LABELS, historyOpenName } from '@/features/maintenance/maintenanceFlow'
import {
  GO_HOME_LABEL,
  NOT_FOUND_DESCRIPTION,
  NOT_FOUND_TITLE,
  listSearchFrom,
  parseCustomerId,
} from '@/features/customer/detailFlow'
import LifecycleActions from '@/features/customer/components/LifecycleActions.jsx'
import { CONSENT_HISTORY_TEXT } from '@/features/customer/consentHistoryFlow'
import { EDIT_LABEL } from '@/features/customer/editFlow'
import { LIFECYCLE_TEXT, customerActions } from '@/features/customer/lifecycleFlow'
import { LOAD_FAILED_MESSAGE, RELOAD_LABEL } from '@/features/customer/searchFlow'
import { useCustomerDetail } from '@/features/customer/useCustomerDetail'
import { useLifecycleAction } from '@/features/customer/useLifecycleAction'
import { useMe } from '@/features/auth/useMe'
import './CustomerDetailPage.css'
import Skeleton from '@/shared/ui/Skeleton.jsx'

// S-06 고객 상세 (09 S-06·5장, F-CUS-04, 08 07, 디자인 v3.0 Customer-Detail-*).
// - 주소 `/customers/:customerId` → 07. 양의 정수가 아니면 부르지 않고 찾을 수 없음.
// - 404(없는 고객·다른 정비소 고객, X1)는 "찾을 수 없습니다." + "홈으로", 그 밖의 실패는 "불러오지 못했습니다." + 사람이 누르는
//   "다시 불러오기"(09 5장, POL-125). 디자인 v3.0의 "고객 정보를 불러오지 못했습니다."와 다르면 09가 우선(design README).
// - 위쪽 "고객·차량"은 S-05로. S-05 줄에서 왔으면 그때의 검색어·쪽(`?q=&page=`)으로 돌아간다.
// - 차량 카드를 누르면 S-07(#22). S-05에서 가져온 검색(`listSearch`)을 넘겨 S-07의 "고객·차량"도 같은 목록으로 돌아가게 한다.
// - 차량 추가(#21): [차량 추가]를 누르면 차량 영역 머리 아래에 인라인 입력(09 S-06). 저장하면 07을 다시 불러온다.
//   S-05 M-01의 "이 고객에 차량 추가"는 `state.openAddVehicle`로 보내 이 입력을 연 채 시작한다(#19).
// - 고객 수정(#32, 08 22): 고객 정보 카드의 [수정] → 카드 아래 인라인 입력. 저장하면 닫고 07을 다시 불러온다.
//   409 동시 수정이면 07을 다시 불러 카드에 최신 값을 보이고 입력은 그대로 둔다(최신 version은 다시 부른 07 값을 쓴다, POL-124).
//   S-05 M-01의 "기존 고객 수정"은 `state.openEdit`로 보내 이 입력을 연 채 시작한다.
//   다시 불러오기(07)가 실패해도 이전 data를 남겨 입력을 보존하고, 카드 위에 "불러오지 못했습니다." + [다시 불러오기]를 보인다.
// - (P1 #134, F-CUS-10, 09 S-06, 08 8.5) 비활성화·활성화·삭제: 사장(03 role)만 카드 옆에 버튼, 확인 대화상자를 거쳐 43·44·45.
//   활성 고객은 「비활성화」·「삭제」, 비활성 고객은 「활성화」, 익명화 고객은 버튼 없음(lifecycleFlow.customerActions).
//   성공하면 07을 다시 불러 상태를 보이고, 삭제 성공은 S-05(돌아갈 목록)로 가서 완료 안내를 한 번 보인다.
//   409(HAS_HISTORY·HAS_ACTIVE_RESERVATION·INVALID_STATUS_TRANSITION)·404는 서버 문구를 보이고 07을 다시 불러온다.
//   비활성 고객은 「차량 추가」를 막는다(서버도 409). 03을 아직 받지 못했거나 실패하면 버튼을 보이지 않는다(정비사에게 보이면 안 됨).
//   익명화 고객은 「수정」·「차량 추가」도 없다(서버 22·08 409, 09 S-06 💡 chagok-docs#310).
// - (P2-B5, API 66) 「동의 이력」: 카드 옆 버튼 → 읽기 전용 대화상자. 열 때마다 새로 불러와 동의 변경 직후에도 최신이다. 익명화 고객도 본다(이력은 보존).

export default function CustomerDetailPage() {
  const { customerId: rawId } = useParams()
  const location = useLocation()
  const customerId = parseCustomerId(rawId)
  const detail = useCustomerDetail(customerId)
  const { me } = useMe()
  const listSearch = listSearchFrom(location.state)
  const backTo = `${PATHS.CUSTOMERS}${listSearch}`
  const vehicleLink = (vehicle) => ({ to: vehiclePath(vehicle.vehicleId), state: { listSearch } })

  return (
    <div className="s06">
      <header className="s06__header">
        <Link className="s06__back" to={backTo}>
          <span aria-hidden="true">‹</span> 고객·차량
        </Link>
        <h1 className="s06__title">고객 상세</h1>
      </header>
      <CustomerDetailBody
        detail={detail}
        vehicleLink={vehicleLink}
        customerId={customerId}
        isOwner={me?.role === 'OWNER'}
        backTo={backTo}
        openAddVehicle={location.state?.openAddVehicle === true}
        openEdit={location.state?.openEdit === true}
      />
    </div>
  )
}

function CustomerDetailBody({ detail, vehicleLink, customerId, isOwner, backTo, openAddVehicle, openEdit }) {
  const navigate = useNavigate()
  const [adding, setAdding] = useState(openAddVehicle)
  // P1-보완 03(chagok-docs#317): 차량 카드 「점검 이력 상세보기」 → 공통 「정비 이력」 대화상자. 닫으면 그리지 않는다(다른 차량을 열어도 이전 데이터 없음)
  const [historyVehicle, setHistoryVehicle] = useState(null)
  const [editing, setEditing] = useState(openEdit)
  const [consentHistoryOpen, setConsentHistoryOpen] = useState(false)
  const { status, data, error, reload } = detail
  const lifecycle = useLifecycleAction({
    onSuccess: (action) => {
      if (action === 'deleteCustomer') {
        navigate(backTo, { replace: true, state: { lifecycleNotice: LIFECYCLE_TEXT.deleteCustomer.done } })
        return
      }
      setAdding(false)
      reload()
    },
    onReload: reload,
  })

  if (status === 'notFound') {
    return (
      <section className="s06__card">
        <EmptyState
          title={NOT_FOUND_TITLE}
          description={NOT_FOUND_DESCRIPTION}
          action={{ label: GO_HOME_LABEL, onClick: () => navigate(PATHS.HOME) }}
        />
      </section>
    )
  }

  if (status === 'error' && !data) {
    return (
      <section className="s06__card s06__card--padded">
        <ErrorNotice title={LOAD_FAILED_MESSAGE} error={error} onRetry={reload} retryLabel={RELOAD_LABEL} />
      </section>
    )
  }

  if (!data) {
    return <Skeleton shape="cards" sizes={[104, 260]} />
  }

  const inactive = data.status === 'INACTIVE'
  // 익명화한 고객은 [수정]·[차량 추가]도 없다 — 서버가 22·08을 409로 막아 누르면 늘 실패하는 버튼이 된다
  // (22는 04 K21, 08은 08 「08 차량 추가」 에러 — chagok-docs#310, 09 S-06 💡). 비활성 고객은 수정은 되고 차량 추가만 막는다
  const anonymized = data.status === 'ANONYMIZED'
  const addBlocked = inactive || anonymized
  const notice = lifecycle.notice
  return (
    <div className={`s06__body${status === 'loading' ? ' s06__body--refreshing' : ''}`} aria-busy={status === 'loading'}>
      {notice && <ErrorNotice tone={notice.tone} title={notice.title} body={notice.body} error={notice.error} />}
      <section className="s06__card s06__card--padded">
        {status === 'error' && <ErrorNotice title={LOAD_FAILED_MESSAGE} error={error} onRetry={reload} retryLabel={RELOAD_LABEL} />}
        <div className="s06__info-row">
          <CustomerInfoCard customer={data} />
          <div className="s06__info-actions">
            <Button variant="secondary" size="sm" onClick={() => setConsentHistoryOpen(true)}>
              {CONSENT_HISTORY_TEXT.OPEN}
            </Button>
            {!editing && !anonymized && (
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                {EDIT_LABEL}
              </Button>
            )}
            <LifecycleActions
              actions={isOwner ? customerActions(data.status) : []}
              targetLabel={`${data.name} 고객`}
              onRun={(action) => lifecycle.run(action, data.customerId)}
              size="sm"
            />
          </div>
        </div>
        {editing && !anonymized && (
          <div className="s06__edit">
            <CustomerEditForm
              customer={data}
              refreshing={status === 'loading'}
              onSaved={(kind) => {
                setEditing(false)
                if (kind === 'saved') reload()
              }}
              onConflict={reload}
              onCancel={() => setEditing(false)}
            />
          </div>
        )}
      </section>
      <section className="s06__card">
        <CustomerVehicleList
          vehicles={data.vehicles}
          vehicleLink={vehicleLink}
          vehicleAction={(vehicle) => (
            <Button variant="secondary" size="sm" aria-label={historyOpenName(vehicle.plateNumber, HISTORY_OPEN_LABELS.CUSTOMER)} onClick={() => setHistoryVehicle(vehicle)}>
              {HISTORY_OPEN_LABELS.CUSTOMER}
            </Button>
          )}
          customerStatus={data.status}
          onAddVehicle={adding || addBlocked ? undefined : () => setAdding(true)}
          addForm={
            adding &&
            !addBlocked && (
              <AddVehicleInline
                customerId={customerId}
                onAdded={() => {
                  setAdding(false)
                  reload()
                }}
                onCancel={() => setAdding(false)}
              />
            )
          }
        />
      </section>
      {consentHistoryOpen && <ConsentHistoryDialog customerId={data.customerId} onClose={() => setConsentHistoryOpen(false)} />}
      {historyVehicle && (
        <VisitHistoryDialog
          key={`history-${historyVehicle.vehicleId}`}
          vehicleId={historyVehicle.vehicleId}
          vehicle={{
            status: 'ready',
            plateNumber: historyVehicle.plateNumber,
            model: historyVehicle.model,
            modelYear: historyVehicle.modelYear,
            latestMileage: historyVehicle.latestMileage,
            customerName: data.name,
          }}
          onClose={() => setHistoryVehicle(null)}
        />
      )}
    </div>
  )
}
