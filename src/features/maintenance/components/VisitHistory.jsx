import { useId } from 'react'
import { Link } from 'react-router-dom'
import { dateDotText } from '@/shared/lib/date'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Pagination from '@/shared/ui/Pagination.jsx'
import { ItemLabel } from '@/shared/ui/ItemIcon.jsx'
import {
  CUSTOMER_STATEMENT_LABEL,
  INSPECT_RESULT_LABELS,
  NO_HISTORY_MESSAGE,
  RECORD_VISIT_LABEL,
  PAGE_FAILED_MESSAGE,
  RECORD_TYPE_LABELS,
  TARGET_ITEM_LABEL,
  isCustomerStatement,
  kmText,
  visitCountText,
  visitMetaText,
} from '../maintenanceFlow'
import { RECORD_EDIT_TEXT } from '../recordEditFlow'
import { VISIT_DETAIL_TEXT, visitLinkLabel } from '../visitDetailFlow'
import './visitHistory.css'

// S-07 정비 이력: 방문 단위 최신순 + 쪽 번호 (09 S-07·5장, 08 11, 디자인 v3.0 S-07. P1-보완 chagok-docs#317: 「더 보기」 → 한 쪽 10개 + 쪽 번호).
// - 순서는 서버가 준 순서 그대로(visitDate 내림차순, 같으면 나중에 저장한 방문 먼저). 화면이 다시 정렬하지 않는다.
// - 방문 한 줄: 방문일 · 주행거리 · 담당 정비사, 그 아래 기록(항목 · 구분 · 점검 결과 · 메모).
//   고객 진술(08 11 source CUSTOMER_STATEMENT — isCustomerStatement)이면 "고객 진술" 꼬리표.
//   점검 결과(양호·주의)는 값이 있을 때만(F-MNT-03).
//   기록마다 자기 날짜가 있다(외부는 고객이 말한 날짜) — 방문일과 다르면 기록 옆에 보인다.
//   기록마다 자기 주행거리(11 records[].mileage)도 있다 — 값이 있고 방문 주행거리와 다르면 기록 옆에 보인다(chagok-docs#174, 09 S-07).
// - 이력이 없으면 "정비 이력이 없습니다." + "방문 기록"(09 5장). 버튼은 화면이 onRecordVisit을 넘길 때만 그린다(연결 안 된 버튼 금지, 09 0장).
// - 쪽은 사람이 누를 때만 옮긴다. 옮기는 동안 지금 쪽을 그대로 두고 쪽 번호를 막는다. 실패하면 보이던 쪽을 둔 채 안내하고
//   그 자리에서 다시 누르게 한다(POL-125). 범위 글은 「이력 n건 중 a–b」 — n은 08 11 totalElements(방문 묶음 수, 외부만 있는 묶음 포함)라
//   머리의 「방문 n회」(visitCount, 외부만 있는 방문 제외)와 다를 수 있어 「방문」이 아니라 「이력」으로 쓴다(chagok-docs#317 ⑳).
// - 출처 "우리 정비소"(SHOP)는 따로 보이지 않는다(09 S-07은 외부만 표시).
// - P0-나머지 기록 수정(#34, F-MNT-04): 화면이 recordActions를 넘길 때만 그린다(연결 안 된 버튼 금지).
//   줄 오른쪽 "수정" — 쓸 수 없으면 비활성 모양 + 이유(툴팁·스크린리더 설명). 비활성이어도 초점은 받아 이유를 읽을 수 있게 aria-disabled로 둔다.
//   "수정됨"(08 11 edited) 꼬리표는 누르면 수정 이력 패널(08 38).
// - 세로 타임라인(#110 19절): 방문마다 왼쪽에 얇은 연결선과 점(CSS). 맨 위(서버 순서상 가장 최근) 방문 점만 강조(is-latest).
//   정보·순서·쪽 나누기·수정 동작은 그대로, 이력이 없으면 선을 그리지 않는다(빈 상태).
// props: visits(지금 쪽의 08 11 items[]), visitCount(08 11 방문 횟수, POL-45 — chagok-docs#317 ⑳),
//        page(선택): { last(08 11 응답), busy, error, onChange(nextPage) } — 없으면 쪽 나누기를 그리지 않는다, onRecordVisit(선택),
//        recordActions(선택): { permissionOf(record) → { enabled, reason }, onEdit(record, visit), onShowRevisions(record) }
// P1-보완(chagok-docs#317 03): 공통 「정비 이력」 대화상자도 이 목록을 쓴다 — recordActions를 넘기지 않으면 읽기 전용.
//   titleAs(선택, 기본 'h2'): 대화상자 안에서는 'h3'(모달 제목 h2 아래). 제목 id는 useId라 한 화면에 두 번 그려도 겹치지 않는다.
//   headerAction(선택): 머리 오른쪽에 화면이 넣는 버튼(S-07 「전체 이력 상세보기」). 없으면 지금 모양 그대로.
//   highlightItemIds(선택): 재점검 대상 항목 id — 그 항목 기록에 「재점검 대상」 꼬리표(서버 14 값 그대로, 계산 없음).
// P1-보완 03-3(chagok-docs#314 ①): visitLink(선택, visit → 주소)를 주면 방문 줄 머리 오른쪽 끝에 「상세보기 →」 링크(S-11).
//   줄 전체를 누르게 하지 않는다(기록 줄의 「수정됨」·「수정」 버튼과 겹치지 않게). 접근 이름은 「YYYY.MM.DD 방문 상세보기」.
//   주소는 화면이 app/paths로 만든다(features는 app을 모름). 대화상자 안에서는 넘기지 않는다(링크 없음).

function RecordLine({ record, visit, actions, highlighted }) {
  const permission = actions ? actions.permissionOf(record) : null
  const reasonId = `visit-record-${record.recordId}-edit-reason`
  return (
    <li className="visit-record">
      <ItemLabel className="visit-record__item" name={record.itemName} />
      <span className={`visit-record__type visit-record__type--${record.type.toLowerCase()}`}>{RECORD_TYPE_LABELS[record.type]}</span>
      {record.inspectResult && (
        <span className={`visit-record__result visit-record__result--${record.inspectResult.toLowerCase()}`}>
          {INSPECT_RESULT_LABELS[record.inspectResult]}
        </span>
      )}
      {isCustomerStatement(record) && <span className="visit-record__source">{CUSTOMER_STATEMENT_LABEL}</span>}
      {highlighted && <span className="visit-record__target">{TARGET_ITEM_LABEL}</span>}
      {record.date !== visit.visitDate && <span className="visit-record__date">{dateDotText(record.date)}</span>}
      {record.mileage != null && record.mileage !== visit.mileage && <span className="visit-record__mileage">{kmText(record.mileage)}</span>}
      {record.edited && actions && (
        <button
          type="button"
          className="visit-record__edited"
          aria-label={`${record.itemName} ${RECORD_EDIT_TEXT.EDITED} — 수정 이력 보기`}
          onClick={() => actions.onShowRevisions(record)}
        >
          {RECORD_EDIT_TEXT.EDITED}
        </button>
      )}
      {record.memo && <span className="visit-record__memo">{record.memo}</span>}
      {permission && (
        <span className="visit-record__actions">
          <button
            type="button"
            className="visit-record__edit"
            aria-label={`${record.itemName} 기록 ${RECORD_EDIT_TEXT.EDIT}`}
            aria-disabled={permission.enabled ? undefined : 'true'}
            aria-describedby={permission.enabled ? undefined : reasonId}
            title={permission.reason ?? undefined}
            onClick={() => {
              if (permission.enabled) actions.onEdit(record, visit)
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
    </li>
  )
}

export default function VisitHistory({
  visits,
  visitCount,
  page,
  onRecordVisit,
  recordActions,
  titleAs: Title = 'h2',
  highlightItemIds,
  headerAction,
  visitLink,
}) {
  const titleId = useId()
  return (
    <section className="visit-history" aria-labelledby={titleId} aria-busy={page?.busy || undefined}>
      <header className="visit-history__header">
        <div className="visit-history__heading">
          <Title id={titleId} className="visit-history__title">
            정비 이력
          </Title>
          <p className="visit-history__meta">{visitCountText(visitCount)}</p>
        </div>
        {headerAction && <div className="visit-history__action">{headerAction}</div>}
      </header>
      {visits.length === 0 ? (
        <EmptyState
          title={NO_HISTORY_MESSAGE}
          compact
          action={onRecordVisit ? { label: RECORD_VISIT_LABEL, onClick: onRecordVisit } : undefined}
        />
      ) : (
        <ol className="visit-history__list visit-history__list--timeline">
          {visits.map((visit, index) => (
            <li key={visit.visitKey} className={`visit-item${index === 0 ? ' is-latest' : ''}`}>
              <div className="visit-item__head">
                <strong className="visit-item__date">{dateDotText(visit.visitDate)}</strong>
                <span className="visit-item__meta">{visitMetaText(visit)}</span>
                {visitLink && (
                  <Link className="visit-item__link" to={visitLink(visit)} aria-label={visitLinkLabel(visit.visitDate)}>
                    {VISIT_DETAIL_TEXT.LINK} <span aria-hidden="true">→</span>
                  </Link>
                )}
              </div>
              <ul className="visit-item__records">
                {visit.records.map((record) => (
                  <RecordLine
                    key={record.recordId}
                    record={record}
                    visit={visit}
                    actions={recordActions}
                    highlighted={highlightItemIds?.includes(record.itemId) ?? false}
                  />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
      {page?.error && (
        <div className="visit-history__more-error">
          <ErrorNotice title={PAGE_FAILED_MESSAGE} error={page.error} />
        </div>
      )}
      {page?.last && (
        <Pagination
          className="visit-history__pager"
          page={page.last.page}
          totalPages={page.last.totalPages}
          total={page.last.totalElements}
          size={page.last.size}
          count={visits.length}
          noun="이력"
          label="정비 이력 쪽"
          busy={page.busy}
          onChange={page.onChange}
        />
      )}
    </section>
  )
}
