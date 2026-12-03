import { PATHS, QUERY, customerPath, vehiclePath } from '@/app/paths'
import BriefingCard from '@/features/insights/components/BriefingCard.jsx'
import { BRIEFING_TEXT } from '@/features/insights/insightsFlow'
import { useBriefing } from '@/features/insights/useInsights'
import '@/features/insights/components/insights.css'

// 「오늘 운영 브리핑」 (P1-보완 04, API 57, 사장 전용 — 계약 chagok-docs#317). 09 화면 ID는 문서 일괄 때(❓, 가안 S-13).
// - 사용자 결정(2026-12-03): 예약 현황(S-02)이 복잡해 보이지 않게 홈에서 빼고 「정비소 관리」 아래 별도 메뉴로 둔다.
// - 업무는 서버 우선순위 순(급한 것 위), 예약이 적은 날은 아래. 대상 줄 이동: 처리 필요 → 그 날짜·그 예약 패널(S-02),
//   재점검 미연락·취소 후 미재예약 → S-07, 연락 후 미예약 → S-06, 「외 n건」 → 재점검은 S-04. 이동만 하고 예약·연락을 저절로 하지 않는다.
// - 들어올 때 한 번 부르고, 실패하면 안내 + 다시 불러오기(POL-125). 사장만 — 라우트 roles, 막는 것은 서버 403.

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
  return (
    <div className="briefing-page">
      <header className="page-header">
        <div>
          <h1>{BRIEFING_TEXT.TITLE}</h1>
          <p>{BRIEFING_TEXT.DESC}</p>
        </div>
      </header>
      <BriefingCard state={briefing} itemLink={itemLink} taskLink={taskLink} reportLink={PATHS.INSIGHTS} />
    </div>
  )
}
