import Modal from '@/shared/ui/Modal.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import { CONSENT_HISTORY_TEXT as T, changedAtText, consentChangeText, consentSourceText } from '../consentHistoryFlow'
import { useConsentHistory } from '../useConsentHistory'
import './consentHistoryDialog.css'

// (P2-B5) S-06 「동의 이력」 대화상자 (API 66, 읽기 전용): 최신순 · 변경 내용(동의/철회) · 시각 · 변경한 직원 · 경로.
// 화면은 대화상자를 열 때만 그린다 — 열 때마다 새로 불러오므로 동의를 바꾼 직후에도 최신이다(별도 갱신 코드 없음).
// 서버가 준 순서 그대로 보인다(화면이 다시 정렬하지 않음). 이력이 없으면 안내, 아래에는 늘 「기록 시작 전」 문구(기존 고객).
// props: customerId, onClose
export default function ConsentHistoryDialog({ customerId, onClose }) {
  const history = useConsentHistory(customerId)
  return (
    <Modal open size="md" title={T.TITLE} onClose={onClose}>
      <div className="consent-history">
        {history.status === 'loading' && <Skeleton shape="cards" sizes={[56, 56]} />}
        {history.status === 'notFound' && <EmptyState title={T.NOT_FOUND} />}
        {history.status === 'error' && (
          <ErrorNotice title={T.LOAD_FAILED} error={history.error} onRetry={history.reload} retryLabel={T.RETRY} />
        )}
        {history.status === 'ready' && history.data.length === 0 && <EmptyState title={T.EMPTY} />}
        {history.status === 'ready' && history.data.length > 0 && (
          <ol className="consent-history__list">
            {history.data.map((entry, index) => (
              <li key={`${entry.changedAt}-${index}`} className="consent-history__row">
                <span className={`consent-history__change${entry.consent ? ' consent-history__change--yes' : ''}`}>
                  {consentChangeText(entry.consent)}
                </span>
                <span className="consent-history__at">{changedAtText(entry.changedAt)}</span>
                <span className="consent-history__who">{entry.changedByName}</span>
                <span className="consent-history__source">{consentSourceText(entry.source)}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="consent-history__note">{T.NOTE}</p>
      </div>
    </Modal>
  )
}
