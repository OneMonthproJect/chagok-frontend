import { useState } from 'react'
import { PATHS, vehiclePath } from '@/app/paths'
import { todaySeoul } from '@/shared/lib/date'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import ReportView from '@/features/insights/components/ReportView.jsx'
import { REPORT_TEXT, presetQuery } from '@/features/insights/insightsFlow'
import { useReport } from '@/features/insights/useInsights'
import './InsightsPage.css'

// 「운영 분석」 (P1-보완 04, API 58, 사장 전용 — 계약 chagok-docs#317 issuecomment-7344348004·7344704034). 09 화면 ID는 문서 일괄 때(❓, 가안 S-12).
// - 기간은 최근 7·30(기본)·90일. 화면 안 상태로만 두고(주소에 남기지 않음) 바꾸면 58을 다시 부른다. 받는 동안 이전 값을 흐리게 둔다.
// - 숫자·비율·제안은 서버 값 그대로(ReportView). 실패하면 안내 + 사람이 누르는 다시 불러오기(POL-125).
// - 제안 이동: R2 취소 후 미재예약 → 이 화면의 그 목록, R3 연락 후 미예약 → 홈 브리핑(최근 30일 목록), R4 → 홈 캘린더, R5 → 홈.
//   이동만 하고 예약·연락을 저절로 하지 않는다. 사장만 — 라우트 roles(RequireRole), 막는 것은 서버 403.
const SUGGESTION_LINKS = {
  CANCELED_LIST: `${PATHS.INSIGHTS}#report-canceled`,
  CONTACTED_LIST: PATHS.HOME,
  CALENDAR: PATHS.HOME,
  HOME: PATHS.HOME,
}

export default function InsightsPage() {
  const [presetDays, setPresetDays] = useState(30)
  const report = useReport(presetQuery(presetDays, todaySeoul()))

  return (
    <div className="s12">
      <header className="page-header">
        <div>
          <h1>{REPORT_TEXT.TITLE}</h1>
          <p>{REPORT_TEXT.DESC}</p>
        </div>
      </header>
      {report.status === 'error' && (
        <ErrorNotice title={REPORT_TEXT.LOAD_FAILED} error={report.error} onRetry={report.reload} retryLabel="다시 불러오기" />
      )}
      {!report.data && report.status === 'loading' && <Skeleton shape="cards" sizes={[120, 240, 240]} />}
      {report.data && (
        <ReportView
          report={report.data}
          presetDays={presetDays}
          onChangePreset={setPresetDays}
          suggestionLink={(s) => SUGGESTION_LINKS[s.link] ?? null}
          vehicleLink={vehiclePath}
          loading={report.status === 'loading'}
        />
      )}
    </div>
  )
}
