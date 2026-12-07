import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import TargetList from '@/features/target/components/TargetList.jsx'
import {
  LOAD_FAILED_MESSAGE, NO_MATCH_MESSAGE, NO_TARGETS_MESSAGE, STATUS_FILTER_OPTIONS, TARGET_SORT_OPTIONS,
  applyTargetListOptions, dueVehicleCount, effectiveItemFilter, hasTargetFilter, itemFilterFromUrl, itemFilterOptions, itemRows, reservationQuery, statusFilterFromUrl, vehicleOf,
} from '@/features/target/targetFlow'
import CustomerSearchBox from '@/features/customer/components/CustomerSearchBox.jsx'
import { SEARCH_DELAY_MS } from '@/features/customer/searchFlow'
import { useDebouncedValue } from '@/features/customer/useCustomerSearch'
import ListControls from '@/shared/ui/ListControls.jsx'
import Pagination from '@/shared/ui/Pagination.jsx'
import { PAGE_SIZE, slicePage } from '@/shared/lib/paging'
import { sizeFromUrl, sortFromUrl } from '@/shared/lib/listQuery'
import { useTargets } from '@/features/target/useTargets'
import { useMe } from '@/features/auth/useMe'
import { useHomeSummaryContext } from '@/features/home/homeSummaryContext'
import ContactActions from '@/features/contact/components/ContactActions.jsx'
import { contactSavedText, nextStepOf } from '@/features/contact/contactFlow'
import ReservationFormModal from '@/features/reservation/components/ReservationFormModal.jsx'
import { formatFullDate } from '@/features/reservation/dates'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import mascotClipboard from '@/shared/ui/assets/mascot-clipboard.webp'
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
// - 목록 도구(chagok-frontend#257, 사용자 요청 2026-12-07 — 예전 「필터·정렬·검색 없음·쪽 나누기 제외」를 바꿈):
//   검색(고객 이름·연락처·차량번호) · 상태 필터(도래·임박) · 정비 항목 필터 · 정렬(기본 서버 순·다음 정비일·고객 이름·차량번호) · 표시 개수 · 아래 쪽 넘김.
//   14가 전체를 주므로 화면에서 거르고 정렬한 결과를 slicePage로 자른다(targetFlow). 값은 주소 ?q=&filter=&item=&sort=&size=&page=
//   (기본값은 뺌, 바꾸면 1쪽부터). 모양은 S-05 고객·차량 목록과 같은 검색창·ListControls·Pagination.
// - 검색창(chagok-frontend#284): 입력 중 글자는 화면 상태, 멈춘 뒤 0.3초에 주소 ?q=로 옮긴다(S-05와 같은 방식 — 글자마다 주소를 바꾸면
//   한글 조합 중 글자 누락·캐럿 이동이 날 수 있음). 기준은 주소다: 뒤로 가기 등으로 주소 q가 바뀌면 검색창도 그 값으로 바뀐다.
// - 거르기·정렬 결과는 14 데이터와 조건이 바뀔 때만 다시 계산한다(useMemo, chagok-frontend#289 m10). 대화상자·알림 같은 상태 변경으로는 다시 정렬하지 않는다.
// - 항목 목록(13)은 S-02와 같은 useItemOptions를 쓴다(M-02 예약 목적, #133 R1).
/** 주소 page(1부터) → 0부터. 숫자가 아니거나 1보다 작으면 0 */
function pageFromUrl(value) {
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 ? n - 1 : 0
}

export default function TargetsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const statusId = useId()
  const itemId = useId()
  const urlItemId = itemFilterFromUrl(searchParams.get(QUERY.ITEM))
  const size = sizeFromUrl(searchParams.get(QUERY.SIZE))
  const page = pageFromUrl(searchParams.get(QUERY.PAGE))
  const urlQuery = searchParams.get(QUERY.Q) ?? ''

  // 검색창(#284): 입력은 화면 상태, 0.3초 멈추면 주소로(S-05 CustomerListPage와 같은 방식)
  const [input, setInput] = useState(urlQuery)
  const settledInput = useDebouncedValue(input.trim(), SEARCH_DELAY_MS)
  // 주소 q가 화면 밖에서 바뀌면(뒤로 가기·메뉴 다시 누름 등) 입력 칸을 주소에 맞춘다.
  // 입력이 멈춰 이 화면이 옮긴 값(settledInput)이면 그대로 둔다 — 그 사이 더 친 글자·끝 공백을 지우지 않는다.
  const [shownQuery, setShownQuery] = useState(urlQuery)
  if (shownQuery !== urlQuery) {
    setShownQuery(urlQuery)
    if (urlQuery !== settledInput) setInput(urlQuery)
  }

  /** 검색·필터·정렬·표시 개수: 기본값이면 주소에서 빼고, 바꾸면 1쪽부터(replace — 글자마다 기록이 쌓이지 않게) */
  function updateOption(key, value, defaultValue) {
    const params = new URLSearchParams(searchParams)
    if (value === defaultValue) params.delete(key)
    else params.set(key, String(value))
    params.delete(QUERY.PAGE)
    setSearchParams(params, { replace: true })
  }

  // 입력이 멈춰 값이 바뀌었을 때만 주소로 옮긴다(바꾸면 1쪽부터). 주소가 먼저 바뀐 경우는 되돌리지 않는다.
  const lastSettled = useRef(settledInput)
  useEffect(() => {
    if (settledInput === lastSettled.current) return
    lastSettled.current = settledInput
    if (settledInput === urlQuery) return
    const params = new URLSearchParams(searchParams)
    if (settledInput) params.set(QUERY.Q, settledInput)
    else params.delete(QUERY.Q)
    params.delete(QUERY.PAGE)
    setSearchParams(params, { replace: true })
  }, [settledInput, urlQuery, searchParams, setSearchParams])

  function changePage(next) {
    const params = new URLSearchParams(searchParams)
    if (next > 0) params.set(QUERY.PAGE, String(next + 1))
    else params.delete(QUERY.PAGE)
    setSearchParams(params, { replace: true })
  }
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
  // #289 m10: 14 데이터·조건이 바뀔 때만 다시 계산한다
  const itemOptions = useMemo(() => (data ? itemFilterOptions(data.items) : []), [data])
  const dueCount = useMemo(() => (data ? dueVehicleCount(data.items) : 0), [data])
  const q = urlQuery
  const status = statusFilterFromUrl(searchParams.get(QUERY.FILTER))
  const selectedItemId = effectiveItemFilter(urlItemId, itemOptions) // 선택지에 없는 항목이면 걸지 않는다(PM 리뷰 FE#262)
  const sort = sortFromUrl(searchParams.get(QUERY.SORT), TARGET_SORT_OPTIONS)
  const listOptions = { q, status, itemId: selectedItemId, sort }
  const filtered = useMemo(
    () => (data ? applyTargetListOptions(data.items, { q, status, itemId: selectedItemId, sort }) : []),
    [data, q, status, selectedItemId, sort],
  )
  const pageSlice = slicePage(filtered, page, size) // 쪽이 범위를 넘으면(연락 뒤 줄이 빠짐 등) 마지막 쪽을 보인다
  const filtering = hasTargetFilter(listOptions)

  return (
    <div className="targets-page">
      <header className="targets-page__header">
        <h1>재점검 대상</h1>
        {data && (
          <p>
            기준일 {formatFullDate(data.asOf)} · 대상 차량 {data.items.length}대(도래 {dueCount}대){filtering ? ` · 검색 결과 ${filtered.length}대` : ''} · 안내 수신 동의 고객만
          </p>
        )}
      </header>

      {contactNotice && <ErrorNotice tone="success" title={contactNotice} />}

      <div aria-busy={state.kind === 'loading' || state.refreshing === true}>
        {state.kind === 'loading' && <Skeleton label="재점검 대상을 불러오는 중…" sizes={[72, 72, 72]} />}
        {state.kind === 'error' && <ErrorNotice title={LOAD_FAILED_MESSAGE} error={state.error} onRetry={reload} />}
        {data && data.items.length === 0 && (
          <EmptyState title={NO_TARGETS_MESSAGE} illustration={<img src={mascotClipboard} alt="" width="96" height="96" />} />
        )}
        {data && data.items.length > 0 && (
          <div className="targets-page__toolbar">
            <CustomerSearchBox
              value={input}
              onChange={setInput}
              label="재점검 대상 검색"
              placeholder="고객 이름·연락처·차량번호 검색"
              hint="일부만 입력해도 찾습니다. 띄어쓰기·하이픈은 무시합니다."
            />
            <div className="targets-page__options">
              <div className="list-controls">
                <label className="list-controls__field" htmlFor={statusId}>
                  <span>상태</span>
                  <select id={statusId} value={listOptions.status} onChange={(event) => updateOption(QUERY.FILTER, event.target.value, '')}>
                    {STATUS_FILTER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
                <label className="list-controls__field" htmlFor={itemId}>
                  <span>정비 항목</span>
                  <select id={itemId} value={listOptions.itemId ?? ''} onChange={(event) => updateOption(QUERY.ITEM, event.target.value, '')}>
                    <option value="">전체 항목</option>
                    {itemOptions.map((o) => <option key={o.itemId} value={o.itemId}>{o.name}</option>)}
                  </select>
                </label>
              </div>
              <ListControls
                sort={listOptions.sort}
                sortOptions={TARGET_SORT_OPTIONS}
                onSortChange={(value) => updateOption(QUERY.SORT, value, TARGET_SORT_OPTIONS[0].value)}
                size={size}
                onSizeChange={(value) => updateOption(QUERY.SIZE, value, PAGE_SIZE)}
              />
            </div>
          </div>
        )}
        {data && data.items.length > 0 && filtered.length === 0 && <EmptyState compact title={NO_MATCH_MESSAGE} />}
        {pageSlice.items.length > 0 && (
          <TargetList items={pageSlice.items} onReserve={setReserveTarget} onOpenReservation={openReservation} renderContact={renderContact} renderHistory={renderHistory} />
        )}
        {pageSlice.items.length > 0 && (
          <Pagination
            className="targets-page__footer"
            page={pageSlice.page}
            totalPages={pageSlice.totalPages}
            total={pageSlice.total}
            size={size}
            count={pageSlice.items.length}
            unit="대"
            onChange={changePage}
          />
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
