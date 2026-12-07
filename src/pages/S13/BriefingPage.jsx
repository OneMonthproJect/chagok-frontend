import { Link } from 'react-router-dom'
import { PATHS, QUERY, customerPath, vehiclePath } from '@/app/paths'
import BriefingCard from '@/features/insights/components/BriefingCard.jsx'
import InfoTip from '@/features/insights/components/InfoTip.jsx'
import { BRIEFING_TEXT } from '@/features/insights/insightsFlow'
import { useBriefing } from '@/features/insights/useInsights'
import '@/features/insights/components/insights.css'
import '@/features/insights/components/briefing.css'

// 「운영 브리핑」 (S-13, 옛 이름 「오늘 운영 브리핑」 — 사용자 결정 2026-12-07 chagok-frontend#258, P1-보완 04, API 57, 사장 전용 — 계약 chagok-docs#317).
// - 사용자 결정(2026-12-03): 예약 현황(S-02)이 복잡해 보이지 않게 홈에서 빼고 「정비소 관리」 아래 별도 메뉴로 둔다.
// - 배치는 chagok-frontend#226 목업(2026-12-04): 머리에 「지금 바로 확인해야 할 고객이 n명」 + (i) 안에 예전 머리 안내, 오른쪽 위 운영 분석.
// - 대상 줄 이동: 처리 필요 → 그 날짜·그 예약 패널(S-02), 재점검 미연락·취소 후 미재예약 → S-07, 연락 후 미예약 → S-06,
//   재점검의 「외 n건」·도래 미연락 요약 → S-04, 오늘 예약 → S-02. 이동만 하고 예약·연락을 저절로 하지 않는다.
// - 들어올 때 한 번 부르고, 실패하면 안내 + 다시 불러오기(POL-125). 사장만 — 라우트 roles, 막는 것은 서버 403.
// - P2-E2 57 확장(chagok-docs#335 issuecomment-7406155741): 노쇼 후 미예약 줄 → S-07(취소 후 미재예약과 같음), 재고 요약 → S-14(사장 전용 화면).

function itemLink(task, item) {
  if (task.key === 'PAST_DUE_RESERVATION' && item.reservationId != null) {
    return `${PATHS.HOME}?${new URLSearchParams({ [QUERY.DATE]: item.date, [QUERY.RESERVATION]: String(item.reservationId) })}`
  }
  if (task.key === 'CONTACTED_NO_RESERVATION') return customerPath(item.customerId)
  return item.vehicleId != null ? vehiclePath(item.vehicleId) : null
}

function taskLink(task) {
  if (task.key === 'DUE_NOT_CONTACTED' || task.key === 'SOON_NOT_CONTACTED') return PATHS.TARGETS
  if (task.key === 'TODAY_RESERVATIONS') return PATHS.HOME
  return null
}

export default function BriefingPage() {
  const briefing = useBriefing(true)
  const data = briefing.data
  return (
    <div className="briefing-page">
      <header className="page-header briefing-page__header">
        <div>
          <h1>{BRIEFING_TEXT.TITLE}</h1>
          <p className="briefing-page__summary">
            {data ? BRIEFING_TEXT.CUSTOMERS(data.distinctCustomerCount) : BRIEFING_TEXT.DESC}
            {data && <InfoTip mark="i" label={BRIEFING_TEXT.ABOUT} text={`${BRIEFING_TEXT.DESC} ${BRIEFING_TEXT.CUSTOMERS_NOTE}`} />}
          </p>
        </div>
        <Link className="briefing-page__report" to={PATHS.INSIGHTS}>
          {BRIEFING_TEXT.OPEN_REPORT} <span aria-hidden="true">→</span>
        </Link>
      </header>
      <BriefingCard state={briefing} itemLink={itemLink} taskLink={taskLink} inventoryLink={PATHS.INVENTORY} />
    </div>
  )
}
