import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TargetList from '@/features/target/components/TargetList.jsx'
import { LOAD_FAILED_MESSAGE, NO_TARGETS_MESSAGE, itemRows, reservationQuery, vehicleOf } from '@/features/target/targetFlow'
import { useTargets } from '@/features/target/useTargets'
import { useMe } from '@/features/auth/useMe'
import { useHomeSummaryContext } from '@/features/home/homeSummaryContext'
import ContactActions from '@/features/contact/components/ContactActions.jsx'
import { contactSavedText, nextStepOf } from '@/features/contact/contactFlow'
import ReservationFormModal from '@/features/reservation/components/ReservationFormModal.jsx'
import { formatFullDate } from '@/features/reservation/dates'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import mascotClipboard from '@/shared/ui/assets/mascot-clipboard.png'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { PATHS, QUERY } from '@/app/paths'
import { useItemOptions } from '@/features/maintenance/useItemOptions'
import Button from '@/shared/ui/Button.jsx'
import { HISTORY_OPEN_LABELS, historyOpenName } from '@/features/maintenance/maintenanceFlow'
import ConsentReleaseDialog from './ConsentReleaseDialog.jsx'
import TargetHistoryDialog from './TargetHistoryDialog.jsx'
import './TargetsPage.css'
import Skeleton from '@/shared/ui/Skeleton.jsx'

// S-04 재점검 대상 (09 S-04, F-TGT-01, 08 14, 디자인 v3.0 Reinspection, chagok-frontend#27) — 시나리오 A: 대상 목록 → 연락 → 예약.
// - 머리: 기준일(서버 asOf) · 대상 차량 수. 줄은 서버 순서 그대로(도래 먼저 → 다음 정비일 이른 순), 미동의 고객은 서버가 뺀다.
// - [예약 등록] → M-02(차량 채움 + 그 차량의 점검 대상 항목 안내·예약 목적 강조, #110 10절 — 체크는 사람이). 등록되면 목록을 다시 불러 "예약 있음"으로 바뀐다. 409 같은 차량 유효 예약 → S-02 패널.
// - "예약 있음 · 일시" → S-02(/?date=&reservation=)에서 예약 상세 패널.
// - P1 (F-CON-01·02, #114, chagok-docs#263): 줄마다 [문자 초안](28)·[결과 기록](29). 저장되면 위에 완료 안내를 보이고 목록을 다시 불러
//   「연락함(날짜)」 꼬리표(14 contactedAt)를 서버 값으로 바꾼다. 이어서 예약함 → M-02, 이미 정비함 → S-08(외부 정비 기록은 S-08에서 고른다),
//   연락 거부 → 동의 해제 확인 대화상자(자동 해제 아님, 해제하면 목록을 다시 불러와 빠짐).
// - 범위 밖(이 이슈에서 만들지 않음): 필터·정렬·검색 탭(09 S-04에 없음).
// - 항목 목록(13)은 S-02와 같은 useItemOptions를 쓴다(M-02 예약 목적, #133 R1).
export default function TargetsPage() {
  const navigate = useNavigate()
  const { state, reload } = useTargets()
  const items = useItemOptions()
  const { me } = useMe() // M-02 담당 기본값 (08 03, #37)
  // 사이드바 건수(08 04, #144 후속): 예약 등록·동의 철회는 「오늘 연락할 고객」을 바꾸므로 공유 요약을 다시 부른다(앱 틀 밖이면 null)
  const homeSummary = useHomeSummaryContext()
  const [reserveTarget, setReserveTarget] = useState(null)
  const [consentTarget, setConsentTarget] = useState(null)
  const [contactNotice, setContactNotice] = useState(null)
  // P1-보완 03(chagok-docs#317): 「점검 이력」 → 공통 정비 이력 대화상자(읽기 전용). 닫으면 그리지 않는다
  const [historyTarget, setHistoryTarget] = useState(null)

  function openReservation(active) {
    const q = reservationQuery(active)
    navigate(`${PATHS.HOME}?${new URLSearchParams({ [QUERY.DATE]: q.date, [QUERY.RESERVATION]: q.reservation })}`)
  }

  function afterContact(target, result, contactId) {
    const step = nextStepOf(result)
    if (step === 'visit') {
      navigate(`${PATHS.VISIT_NEW}?${new URLSearchParams({ [QUERY.VEHICLE_ID]: String(target.vehicleId) })}`)
      return
    }
    setContactNotice(contactSavedText(target.customerName, result))
    reload() // 「연락함(날짜)」 꼬리표는 서버 값(14 contactedAt)
    // P2-E2 3단계: 「예약함」 연락 id를 M-02 등록에 실어 연락 → 예약을 잇는다(16 contactLogId)
    if (step === 'reservation') setReserveTarget({ ...target, contactLogId: contactId ?? null })
    else if (step === 'consent') setConsentTarget(target)
  }

  function renderContact(target) {
    return (
      <ContactActions
        customerId={target.customerId}
        customerName={target.customerName}
        onRecorded={(result, contactId) => afterContact(target, result, contactId)}
        onDraftUnavailable={reload}
      />
    )
  }

  function renderHistory(target) {
    return (
      <Button
        variant="secondary"
        size="sm"
        aria-label={historyOpenName(target.plateNumber, HISTORY_OPEN_LABELS.TARGET)}
        onClick={() => setHistoryTarget(target)}
      >
        {HISTORY_OPEN_LABELS.TARGET}
      </Button>
    )
  }

  const data = state.kind === 'ok' ? state.data : null

  return (
    <div className="targets-page">
      <header className="targets-page__header">
        <h1>재점검 대상</h1>
        {data && (
          <p>
            기준일 {formatFullDate(data.asOf)} · 대상 차량 {data.items.length}대 · 안내 수신 동의 고객만
          </p>
        )}
      </header>

      {contactNotice && <ErrorNotice tone="success" title={contactNotice} />}

      <div aria-busy={state.kind === 'loading'}>
        {state.kind === 'loading' && <Skeleton label="재점검 대상을 불러오는 중…" sizes={[72, 72, 72]} />}
        {state.kind === 'error' && <ErrorNotice title={LOAD_FAILED_MESSAGE} error={state.error} onRetry={reload} />}
        {data && data.items.length === 0 && (
          <EmptyState title={NO_TARGETS_MESSAGE} illustration={<img src={mascotClipboard} alt="" width="96" height="96" />} />
        )}
        {data && data.items.length > 0 && (
          <TargetList items={data.items} onReserve={setReserveTarget} onOpenReservation={openReservation} renderContact={renderContact} renderHistory={renderHistory} />
        )}
      </div>

      {historyTarget && (
        <TargetHistoryDialog key={`history-${historyTarget.vehicleId}`} target={historyTarget} onClose={() => setHistoryTarget(null)} />
      )}

      {consentTarget && (
        <ConsentReleaseDialog
          target={consentTarget}
          onClose={() => setConsentTarget(null)}
          onReleased={() => {
            setConsentTarget(null)
            reload()
            homeSummary?.reload()
          }}
        />
      )}

      {reserveTarget && (
        <ReservationFormModal
          mode="create"
          initialVehicle={vehicleOf(reserveTarget)}
          targetItems={itemRows(reserveTarget.targetItems)}
          targetItemIds={reserveTarget.targetItems.map((i) => i.itemId)}
          contactLogId={reserveTarget.contactLogId}
          items={items}
          login={me}
          onSaved={() => {
            setReserveTarget(null)
            reload()
            homeSummary?.reload()
          }}
          onClose={() => setReserveTarget(null)}
          onOpenExisting={(reservationId) => {
            setReserveTarget(null)
            navigate(`${PATHS.HOME}?${new URLSearchParams({ [QUERY.RESERVATION]: String(reservationId) })}`)
          }}
        />
      )}
    </div>
  )
}
