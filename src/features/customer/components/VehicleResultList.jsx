import { Link } from 'react-router-dom'
import { dateDotText } from '@/shared/lib/date'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import mascotClipboard from '@/shared/ui/assets/mascot-clipboard.webp'
import { INACTIVE_TAG, vehicleShownInactive } from '../lifecycleFlow'
import { NO_VISIT_SR_TEXT, NO_VISIT_TEXT, visitCountText } from '../metricsFlow'
import { LOAD_FAILED_MESSAGE, RELOAD_LABEL, vehicleEmptyTitle } from '../searchFlow'
import './customer.css'

// (P2-E5) S-05 「차량」 보기 결과 영역 (chagok-docs#335 규약 3장). 모양은 CustomerResultList와 같다:
// 처음 불러올 때만 자리 표시, 다시 부르는 동안에는 이전 목록을 흐리게 둔다. 실패는 사람이 누르는 「다시 불러오기」.
// 값은 서버가 준 그대로 보인다(연락처는 서버가 가림, 다음 정비일은 서버 계산). 값이 없으면 「-」, 방문이 없으면 고객 표와 같은
// 「—」 + 읽기용 「방문 기록 없음」(09 S-05). 「비활성」 꼬리표는 lifecycleFlow.vehicleShownInactive 한 곳이 정한다(04 F-CUS-10).
// rowLink(차량) → { to, state }: 차량번호를 눌러 갈 곳(S-07). pages가 정한다.

const SKELETON_ROWS = 5
const dash = (value) => (value === null || value === undefined || value === '' ? '-' : value)

export default function VehicleResultList({ list, rowLink }) {
  const { status, error, reload } = list
  // A5 FE-2: 쪽 이동 등이 실패해도 보이던 목록(kept)은 둔 채 위에 오류를 안내한다(09 0장). 처음부터 실패면 안내만.
  // kept는 실패한 뒤에만 있다 — [다시 불러오기] 중에도 표를 Skeleton으로 바꾸지 않고 흐리게 둔다
  const failed = status === 'error'
  const data = list.data ?? list.kept ?? null
  const query = list.data ? list.query : (list.keptQuery ?? list.query)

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
    return <EmptyState title={vehicleEmptyTitle(query)} illustration={<img src={mascotClipboard} alt="" width="96" height="96" />} />
  }

  return (
    <>
      {notice}
      <div className={`customer-results${status === 'loading' ? ' customer-results--refreshing' : ''}`} aria-busy={status === 'loading'}>
        <table className="vehicle-table">
          <thead>
            <tr>
              <th scope="col">차량번호</th>
              <th scope="col">차종</th>
              <th scope="col">연식</th>
              <th scope="col">주행거리</th>
              <th scope="col">고객</th>
              <th scope="col">연락처</th>
              <th scope="col">최근 방문</th>
              <th scope="col">정비 횟수</th>
              <th scope="col">다음 정비일</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((vehicle) => {
              const link = rowLink?.(vehicle)
              return (
                <tr key={vehicle.vehicleId}>
                  <td>
                    {link ? (
                      <Link className="vehicle-table__plate" to={link.to} state={link.state}>
                        {vehicle.plateNumber}
                      </Link>
                    ) : (
                      vehicle.plateNumber
                    )}
                    {vehicleShownInactive(vehicle.active, vehicle.customerStatus) && <span className="customer-inactive">{INACTIVE_TAG}</span>}
                  </td>
                  <td>{dash(vehicle.model)}</td>
                  <td>{dash(vehicle.modelYear)}</td>
                  <td>{vehicle.latestMileage == null ? '-' : `${vehicle.latestMileage.toLocaleString('ko-KR')}km`}</td>
                  <td>{vehicle.customerName}</td>
                  <td>{vehicle.phone}</td>
                  <td>
                    {/* FE2-11: 고객 보기(CustomerRow)·S-06과 같은 「2026.05.20」 표기 */}
                  {vehicle.lastVisitDate ? dateDotText(vehicle.lastVisitDate) : (
                      <>
                        <span aria-hidden="true">{NO_VISIT_TEXT}</span>
                        <span className="visually-hidden">{NO_VISIT_SR_TEXT}</span>
                      </>
                    )}
                  </td>
                  <td>{visitCountText(vehicle.visitCount)}</td>
                  <td>{vehicle.nextDueDate ? dateDotText(vehicle.nextDueDate) : '-'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
