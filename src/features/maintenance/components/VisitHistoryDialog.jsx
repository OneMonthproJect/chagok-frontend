import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import LicensePlate from '@/shared/ui/LicensePlate.jsx'
import {
  HISTORY_DIALOG_TEXT, HISTORY_FILTER_TEXT, historyResultText, isHistoryFilterEmpty, kmText, modelLineText, visitCountShortText,
} from '../maintenanceFlow'
import { useServiceItems } from '../useServiceItems'
import { useVisitHistory } from '../useVisitHistory'
import VisitHistory from './VisitHistory.jsx'
import VisitHistoryFilter from './VisitHistoryFilter.jsx'
import './visitHistoryDialog.css'

// P1-보완 03 공통 「정비 이력」 대화상자 (chagok-docs#317): S-04·S-06·S-07이 같은 컴포넌트를 쓴다(화면마다 따로 만들지 않음).
// - 읽기 전용: VisitHistory에 recordActions·onRecordVisit을 넘기지 않아 수정·방문 기록 버튼이 없다.
// - 이력은 08 11(useVisitHistory — 차량이 바뀌면 처음부터, 늦은 응답 버림, 자동 재시도 없음). 방문 횟수는 11 visitCount(POL-45).
// - 차량·고객 요약(vehicle)은 화면이 이미 가진 08 09·07·14 값을 넘긴다(feature끼리 import 금지 — pages가 조립, CONVENTIONS 7장).
//   vehicle.status: 'ready' | 'loading' | 'error'. 미입력(null)은 「미입력」, 불러오지 못한 것은 따로 안내해 둘을 섞지 않는다.
// - 과거 기록과 현재 점검 주기를 섞지 않는다: 이 대화상자에는 방문 당시 기록만 있고, 지금의 주기·다음 정비일은 차량 상세(S-07) 표에 있다는 안내.
// - 연락처는 넣지 않는다(이력 확인용, 노출 최소 — chagok-docs#317 계획). 닫으면 Modal이 연 버튼으로 초점을 돌려준다.
// - 화면은 대화상자를 열 때만 그린다(닫으면 상태가 사라져 다른 차량을 열어도 이전 데이터가 남지 않음). key={vehicleId} 권장.
// - 필터(03-2): 항목·기간(방문일)을 [조회]로 적용하면 서버가 거른 결과를 받는다(받은 쪽만 거르지 않음). 결과 줄은 방문·기록 건수를 나눠 보이고
//   (role=status), 결과가 없으면 「조건에 맞는 이력이 없습니다.」 + [필터 초기화]. 방문 횟수(요약)는 필터와 무관한 차량 전체 값.
// props: vehicleId, vehicle({ status, plateNumber, model, modelYear, latestMileage, customerName, onRetry }), highlightItemIds(선택), onClose
export default function VisitHistoryDialog({ vehicleId, vehicle, highlightItemIds, onClose }) {
  const [filter, setFilter] = useState({})
  // 바깥(결과 없음의 [필터 초기화])에서 초기화하면 필터 칸 입력도 비우도록 다시 그린다
  const [filterFormKey, setFilterFormKey] = useState(0)
  const history = useVisitHistory(vehicleId, filter)
  const items = useServiceItems()
  const filtered = !isHistoryFilterEmpty(filter)

  function resetFilter() {
    setFilter({})
    setFilterFormKey((k) => k + 1)
  }

  return (
    <Modal open size="lg" title={HISTORY_DIALOG_TEXT.TITLE} subtitle={vehicle.plateNumber} onClose={onClose}>
      <div className="history-dialog">
        <VehicleSummary vehicle={vehicle} history={history} />
        <p className="history-dialog__note">{HISTORY_DIALOG_TEXT.PAST_NOTE}</p>
        <VisitHistoryFilter
          key={filterFormKey}
          items={items.status === 'ready' ? items.data : null}
          applied={filter}
          onApply={setFilter}
        />
        {(filtered || (history.status === 'ready' && history.last)) && (
          <div className="history-dialog__result-row">
            <p className="history-dialog__result" role="status">
              {history.status === 'ready' && history.last
                ? historyResultText(filtered, history.last.totalElements, history.last.recordCount)
                : ''}
            </p>
            {filtered && (
              <Button variant="secondary" size="sm" onClick={resetFilter}>
                {HISTORY_FILTER_TEXT.RESET}
              </Button>
            )}
          </div>
        )}
        <HistoryBody history={history} filtered={filtered} onResetFilter={resetFilter} highlightItemIds={highlightItemIds} />
      </div>
    </Modal>
  )
}

function VehicleSummary({ vehicle, history }) {
  return (
    <section className="history-dialog__summary" aria-label={HISTORY_DIALOG_TEXT.SUMMARY_LABEL}>
      <div className="history-dialog__plate">
        <LicensePlate number={vehicle.plateNumber} />
        {vehicle.customerName && <span className="history-dialog__customer">{vehicle.customerName}</span>}
      </div>
      {vehicle.status === 'loading' && <Skeleton sizes={[20]} label={HISTORY_DIALOG_TEXT.VEHICLE_LOADING} />}
      {vehicle.status === 'error' && (
        <ErrorNotice title={HISTORY_DIALOG_TEXT.VEHICLE_FAILED} onRetry={vehicle.onRetry} retryLabel="다시 불러오기" />
      )}
      {vehicle.status === 'ready' && (
        <dl className="history-dialog__facts">
          <div>
            <dt>차종·연식</dt>
            <dd>{modelLineText(vehicle.model, vehicle.modelYear)}</dd>
          </div>
          <div>
            <dt>최근 주행거리 (현재)</dt>
            <dd>{kmText(vehicle.latestMileage) ?? <span className="history-dialog__missing">{HISTORY_DIALOG_TEXT.MISSING}</span>}</dd>
          </div>
          <div>
            <dt>방문 횟수</dt>
            <dd>{history.status === 'ready' && history.last ? visitCountShortText(history.last.visitCount) : '—'}</dd>
          </div>
        </dl>
      )}
    </section>
  )
}

function HistoryBody({ history, filtered, onResetFilter, highlightItemIds }) {
  if (history.status === 'loading' || (history.status === 'ready' && !history.last)) {
    return <Skeleton sizes={[200]} label={HISTORY_DIALOG_TEXT.HISTORY_LOADING} />
  }
  if (history.status === 'notFound') {
    return <EmptyState title={HISTORY_DIALOG_TEXT.NOT_FOUND} compact />
  }
  if (history.status === 'error') {
    return (
      <ErrorNotice title={HISTORY_DIALOG_TEXT.HISTORY_FAILED} error={history.error} onRetry={history.reload} retryLabel="다시 불러오기" />
    )
  }
  if (filtered && history.visits.length === 0) {
    return <EmptyState title={HISTORY_FILTER_TEXT.NO_MATCH} compact action={{ label: HISTORY_FILTER_TEXT.RESET, onClick: onResetFilter }} />
  }
  return (
    <VisitHistory
      titleAs="h3"
      visits={history.visits}
      visitCount={history.last.visitCount}
      hasMore={history.hasMore}
      loadingMore={history.loadingMore}
      moreError={history.moreError}
      onLoadMore={history.loadMore}
      highlightItemIds={highlightItemIds}
    />
  )
}
