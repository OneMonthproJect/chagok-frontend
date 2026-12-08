import EmptyState from '@/shared/ui/EmptyState.jsx'
import mascotClipboard from '@/shared/ui/assets/mascot-clipboard.webp'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { LOAD_FAILED_MESSAGE, RELOAD_LABEL, emptyState } from '../searchFlow'
import CustomerRow from './CustomerRow.jsx'
import './customer.css'
import Skeleton from '@/shared/ui/Skeleton.jsx'

// S-05 결과 영역: 불러오는 중 · 조회 실패 · 빈 상태 · 목록 (09 S-05·5장, 디자인 v3.0 Customer-List-*).
// search: useCustomerSearch 결과. 처음 불러올 때만 자리 표시를 보이고, 다시 검색하는 동안에는 이전 목록을 흐리게 둔다.
// 조회 실패는 "불러오지 못했습니다." + 사람이 누르는 "다시 불러오기"(자동 재시도 없음).
// onRegister(검색어): 빈 상태의 신규 등록 버튼. 검색어가 있으면 그 검색어를 M-01에 채운다(09 S-05 💡).
// rowLink(고객) → { to, state }: 줄을 눌러 갈 곳(S-06). pages가 정한다. 없으면 줄을 누를 수 없다.

const SKELETON_ROWS = 5

export default function CustomerResultList({ search, onRegister, rowLink }) {
  const { status, error, reload } = search
  // A5 FE-2: 쪽 이동 등이 실패해도 보이던 목록(kept)은 둔 채 위에 오류를 안내한다(09 0장). 처음부터 실패면 안내만.
  // kept는 실패한 뒤에만 있다 — [다시 불러오기] 중에도 표를 Skeleton으로 바꾸지 않고 흐리게 둔다
  const failed = status === 'error'
  const data = search.data ?? search.kept ?? null
  const query = search.data ? search.query : (search.keptQuery ?? search.query)

  const notice = failed ? (
    <div className="customer-results__state">
      <ErrorNotice title={LOAD_FAILED_MESSAGE} error={error} onRetry={reload} retryLabel={RELOAD_LABEL} />
    </div>
  ) : null

  if (failed && !data) return notice

  if (!data) {
    return <Skeleton className="customer-results__state" sizes={Array.from({ length: SKELETON_ROWS }, () => 44)} />
  }

  if (data.items.length === 0) {
    const empty = emptyState(query)
    return (
      <EmptyState
        title={empty.title}
        description={empty.description}
        illustration={<img src={mascotClipboard} alt="" width="96" height="96" />}
        action={onRegister ? { label: empty.actionLabel, onClick: () => onRegister(query) } : undefined}
      />
    )
  }

  return (
    <>
      {notice}
      <div className={`customer-results${status === 'loading' ? ' customer-results--refreshing' : ''}`} aria-busy={status === 'loading'}>
        <table className="customer-table">
          <thead>
            <tr>
              <th scope="col">고객명</th>
              <th scope="col">연락처</th>
              <th scope="col">안내 수신</th>
              <th scope="col">최근 방문</th>
              <th scope="col">방문 횟수</th>
              <th scope="col">점검 예정</th>
              <th scope="col">차량</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((customer) => (
              <CustomerRow key={customer.customerId} customer={customer} link={rowLink?.(customer)} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
