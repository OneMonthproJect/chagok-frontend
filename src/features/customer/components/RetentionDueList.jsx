import Button from '@/shared/ui/Button.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import { ANONYMIZE_LABEL, RETENTION_COLUMNS, RETENTION_EMPTY, RETENTION_TAB_LABEL, retentionDateText } from '../retentionFlow'
import './retention.css'

// S-09 「보관 기간 경과 고객」 목록 (09 S-09: 이름 · 마지막 방문일 · 기준일 · [익명화], 빈 상태는 09 5장). F-CUS-11, 사장만.
// 48 응답 모양과 묶지 않고 09 칸만 받는다: items = [{ customerId, name, lastVisitDate, baseDate }].
//   48 items[].vehicles(08 8.4 `{ vehicleId, plateNumber }[]`)는 09 칸에 없어 쓰지 않는다.
// 이름은 서버 값 그대로(48은 마스킹 없음), 연락처는 보이지 않는다(#134 완료 정의). 날짜·5년 경과는 서버 값 그대로 보인다.
// [익명화]는 onAnonymize(item)만 부른다 — 확인 대화상자(AnonymizeConfirmDialog)를 여는 것은 조립하는 화면(S-09)이 한다.
// onAnonymize가 없으면 버튼을 그리지 않는다(연결 안 된 버튼 없음).

// (P2-E5) emptyTitle: 검색 결과가 없을 때 쓰는 쪽이 「검색 결과가 없습니다.」를 넘긴다(기본은 09 5장 빈 상태).
export default function RetentionDueList({ items, onAnonymize, emptyTitle = RETENTION_EMPTY }) {
  if (!items || items.length === 0) return <EmptyState title={emptyTitle} compact />

  return (
    <table className="retention-table">
      <caption className="retention-table__caption">{RETENTION_TAB_LABEL}</caption>
      <thead>
        <tr>
          <th scope="col">{RETENTION_COLUMNS.name}</th>
          <th scope="col">{RETENTION_COLUMNS.lastVisitDate}</th>
          <th scope="col">{RETENTION_COLUMNS.baseDate}</th>
          {onAnonymize && (
            <th scope="col">
              <span className="visually-hidden">{RETENTION_COLUMNS.action}</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.customerId} className="retention-row">
            <th scope="row" className="retention-row__name">
              {item.name}
            </th>
            <td data-label={RETENTION_COLUMNS.lastVisitDate}>{retentionDateText(item.lastVisitDate)}</td>
            <td data-label={RETENTION_COLUMNS.baseDate}>{retentionDateText(item.baseDate)}</td>
            {onAnonymize && (
              <td className="retention-row__action">
                <Button variant="danger" size="sm" aria-label={`${item.name} ${ANONYMIZE_LABEL}`} onClick={() => onAnonymize(item)}>
                  {ANONYMIZE_LABEL}
                </Button>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
