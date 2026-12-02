import { useEffect, useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { anonymizeCustomer } from '../api'
import { ANONYMIZE_DONE, anonymizeErrorNotice } from '../retentionFlow'
import { useRetentionDue } from '../useRetentionDue'
import AnonymizeConfirmDialog from './AnonymizeConfirmDialog.jsx'
import RetentionDueList from './RetentionDueList.jsx'
import './retention.css'

// S-09 「보관 기간 경과 고객」 탭 (09 S-09·5장, 04 F-CUS-11, 08 8.4 48·49, chagok-frontend#134 34-5-b). 사장만(메뉴는 S-09가 가림, 막는 것은 서버 403).
// - 48 목록(RetentionDueList) → [익명화] → 확인 대화상자(AnonymizeConfirmDialog, 되돌릴 수 없음) → 49.
// - 성공: 대화상자를 닫고 완료 안내(이름 없이, 05 POL-43) + 48 다시 읽기. 실패: 대화상자 안에 안내(retentionFlow.anonymizeErrorNotice),
//   409·404는 48 다시 읽기 + [익명화] 뺌, 응답 없음은 닫지 않고 다시 보내지 않는다(POL-125). 목록 실패는 사람이 누르는 [다시 불러오기].
// - 쪽 나누기(08 0.1 size 20): 쪽이 둘 이상이면 [이전]·[다음]. 익명화로 쪽 수가 줄면 마지막 쪽으로 옮긴다.
//   S-05 Pagination은 pages 안에 있어 화면끼리 import하지 않으려고 쓰지 않는다(#133 R1).
// - 이름은 48 값 그대로(마스킹 없음), 연락처는 보이지 않는다(#134 완료 정의).
export default function RetentionDueTab() {
  const [page, setPage] = useState(0)
  const due = useRetentionDue(page)
  const [target, setTarget] = useState(null)
  const [notice, setNotice] = useState(null) // 성공 안내 { tone, title }

  const data = due.data
  // 지금 쪽의 응답인데 쪽 수가 줄어 이 쪽이 비었으면(마지막 쪽의 마지막 고객을 익명화) 마지막 쪽으로 (#166 PM 리뷰)
  useEffect(() => {
    if (data && data.page === page && page > 0 && page >= Math.max(data.totalPages, 1)) setPage(Math.max(data.totalPages - 1, 0))
  }, [data, page])

  async function anonymize(item) {
    try {
      await anonymizeCustomer(item.customerId)
      setNotice({ tone: 'success', title: ANONYMIZE_DONE })
      due.reload()
      return { ok: true }
    } catch (e) {
      const n = anonymizeErrorNotice(e?.code)
      if (n.reloadList) due.reload()
      return { ok: false, final: n.final, reloaded: n.reloadList, notice: { tone: n.tone, title: n.title, error: e } }
    }
  }

  const goTo = (next) => {
    setNotice(null)
    setPage(next)
  }

  // 다른 쪽을 부르다 실패했으면 앞 쪽 목록을 바뀐 쪽 번호와 함께 보이지 않는다
  const showList = data && !(due.status === 'error' && data.page !== page)
  return (
    <div className="retention-tab">
      {notice && <ErrorNotice tone={notice.tone} title={notice.title} />}
      {due.status === 'error' && (
        <ErrorNotice title="보관 기간 경과 고객을 불러오지 못했습니다." error={due.error} onRetry={due.reload} retryLabel="다시 불러오기" />
      )}
      {!data && due.status === 'loading' && <p className="retention-tab__loading" role="status">불러오는 중…</p>}
      {showList && (
        <>
          <RetentionDueList items={data.items} onAnonymize={(item) => { setNotice(null); setTarget(item) }} />
          {data.totalPages > 1 && (
            <nav className="retention-tab__pager" aria-label="보관 기간 경과 고객 쪽">
              <Button variant="secondary" size="sm" pendingText="이동 중…" disabled={page <= 0} onClick={() => goTo(page - 1)}>이전</Button>
              <span>{Math.min(page + 1, data.totalPages)} / {data.totalPages}</span>
              <Button variant="secondary" size="sm" pendingText="이동 중…" disabled={page + 1 >= data.totalPages} onClick={() => goTo(page + 1)}>다음</Button>
            </nav>
          )}
        </>
      )}
      {target && <AnonymizeConfirmDialog target={target} onConfirm={() => anonymize(target)} onClose={() => setTarget(null)} />}
    </div>
  )
}
