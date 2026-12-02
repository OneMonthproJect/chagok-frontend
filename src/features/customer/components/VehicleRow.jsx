import { Link } from 'react-router-dom'
import StatusBadge from '@/shared/ui/StatusBadge.jsx'
import LicensePlate from '@/shared/ui/LicensePlate.jsx'
import { MILEAGE_MISSING, MODEL_YEAR_MISSING, mileageText, modelYearText } from '../detailFlow'
import { INACTIVE_TAG } from '../lifecycleFlow'
import './customer.css'
import './customerDetail.css'

// S-06 차량 한 대: 차량번호 · 차종·연식 · 최근 주행거리 · 도래 n · 임박 n (09 S-06, 08 07 vehicles[]).
// 도래·임박 수는 서버 dueCount·soonCount 그대로(프론트에서 날짜로 다시 계산하지 않음, CONVENTIONS 7장).
//   1 이상이면 상태 색은 StatusBadge 한 곳에서만(09 0장) + 숫자, 0이면 상태 색 없이 흐린 글자(디자인 v3.0 count-badge zero).
// link({ to, state }): 카드를 눌러 갈 곳(S-07, #22). 주소는 pages가 넘긴다(features는 app 경로를 모름).
//   link가 없으면 누를 수 있는 표시를 두지 않는다.
// action(선택, P1-보완 03 chagok-docs#317): 카드 아래쪽에 화면이 넣는 버튼(S-06 「점검 이력 상세보기」).
//   링크 안에 버튼을 넣지 않도록(중첩 상호작용) 링크는 차량번호 제목 안에 두고 CSS로 카드 전체를 덮는다(늘린 링크).
//   버튼은 그 위 층이라 누르면 버튼만 동작하고 카드 이동은 일어나지 않는다. 카드의 다른 곳을 누르면 지금처럼 S-07.

function CountTag({ status, label, count }) {
  if (count > 0) {
    return (
      <span className="vehicle-count">
        <StatusBadge status={status} />
        <strong className="vehicle-count__number">{count}</strong>
      </span>
    )
  }
  return (
    <span className="vehicle-count vehicle-count--zero">
      {label} <strong className="vehicle-count__number">0</strong>
    </span>
  )
}

// inactive: 차량 자신이 비활성이거나 고객이 비활성(08 07, lifecycleFlow.vehicleShownInactive) — 「비활성」 꼬리표(09 0장)
export default function VehicleRow({ vehicle, link, inactive = false, action }) {
  const { plateNumber, model, modelYear, latestMileage, dueCount, soonCount } = vehicle
  const year = modelYearText(modelYear)
  const mileage = mileageText(latestMileage)
  return (
    <article className={`vehicle-card${link ? ' vehicle-card--linked' : ''}`} aria-label={`${plateNumber} 차량`}>
      <h3 className="vehicle-card__plate">
        {link ? (
          <Link className="vehicle-card-link" to={link.to} state={link.state} aria-label={`${plateNumber} 차량 상세`}>
            <LicensePlate number={plateNumber} />
          </Link>
        ) : (
          <LicensePlate number={plateNumber} />
        )}
        {inactive && <span className="customer-inactive">{INACTIVE_TAG}</span>}
      </h3>
      <p className="vehicle-card__model">
        {model} · {year ?? <span className="vehicle-card__missing">{MODEL_YEAR_MISSING}</span>}
      </p>
      <div className="vehicle-card__bottom">
        <div>
          <span className="vehicle-card__label">최근 주행거리</span>
          <strong className="vehicle-card__mileage">
            {mileage ?? <span className="vehicle-card__missing">{MILEAGE_MISSING}</span>}
          </strong>
        </div>
        <div className="vehicle-card__counts">
          <CountTag status="DUE" label="도래" count={dueCount} />
          <CountTag status="SOON" label="임박" count={soonCount} />
        </div>
      </div>
      {action && <div className="vehicle-card__action">{action}</div>}
    </article>
  )
}
