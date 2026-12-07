import { useSearchParams } from 'react-router-dom'
import { PATHS, QUERY, vehiclePath } from '@/app/paths'
import { todaySeoul } from '@/shared/lib/date'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import ReportView from '@/features/insights/components/ReportView.jsx'
import {
  DEFAULT_PERIOD_PRESET, DEFAULT_REPORT_TAB, REPORT_TEXT, parsePresetDays, parseReportTab, presetQuery,
} from '@/features/insights/insightsFlow'
import { useReport } from '@/features/insights/useInsights'
import './InsightsPage.css'

// 「운영 분석」 (P1-보완 04, API 58, 사장 전용 — 계약 chagok-docs#317 issuecomment-7344348004·7344703034). 09 화면 ID는 문서 일괄 때(❓, 가안 S-12).
// - 탭 5개(요약·예약·고객·연락·정비·담당·차량(P2-E3), 중요도 순 — 사용자 결정 2026-12-03). 탭은 주소 ?tab=(요약이면 뺌)이라 새로 고침·뒤로 가기·주소 공유가 된다.
// - 기간은 최근 7·30(기본)·90일·1년(최대 366일, P2-E2). 주소 ?days=(30일이면 뺌)에 두어 상세(S-07 등)에 갔다 돌아와도 유지된다
//   (chagok-frontend#221). 바꾸면 58을 다시 부른다. 받는 동안 이전 값을 흐리게 둔다.
// - 제안은 사실 기반 R2·R3만(PM 결정 5장 ⑥, chagok-docs#315 issuecomment-7368697732 ①): R2 취소 후 미재예약 → 고객·연락 탭,
//   R3 연락 후 미예약 → 오늘 운영 브리핑(R3 수 = 브리핑 「연락 후 미예약」 수, 둘 다 오늘 기준 최근 30일 연락 — ③).
//   이동만 하고 예약·연락을 저절로 하지 않는다. 실패하면 안내 + 다시 불러오기(POL-125). 사장만 — 라우트 roles, 막는 것은 서버 403.
// - P2-E2 2단계(chagok-frontend#221): R6 노쇼 미회복 → 예약 탭 목록, R7 반복 노쇼 앞으로 예약 → 예약 현황(S-02),
//   R8·R9 → 예약 탭, R13 담당 집중 → 정비·담당 탭. 서버가 우선순위 순으로 보낸다. 이동만 하고 연락·배정을 저절로 바꾸지 않는다.
const SUGGESTION_TARGETS = {
  CANCELED_LIST: { tab: 'customers' },
  CONTACTED_LIST: { to: PATHS.BRIEFING },
  NO_SHOW_LIST: { tab: 'reservations' },
  UPCOMING: { to: PATHS.HOME },
  RESERVATIONS_TAB: { tab: 'reservations' },
  WORK_TAB: { tab: 'work' },
}

export default function InsightsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = parseReportTab(searchParams.get(QUERY.TAB))
  const presetDays = parsePresetDays(searchParams.get(QUERY.DAYS))
  const report = useReport(presetQuery(presetDays, todaySeoul()))

  // 탭·기간은 서로의 주소 값을 지우지 않는다. 기본값(요약·30일)이면 주소에서 뺀다
  const setQuery = (key, value, defaultValue) => {
    const params = new URLSearchParams(searchParams)
    if (value === defaultValue) params.delete(key)
    else params.set(key, String(value))
    setSearchParams(params)
  }
  const changeTab = (next) => setQuery(QUERY.TAB, next, DEFAULT_REPORT_TAB)
  const changePreset = (days) => setQuery(QUERY.DAYS, days, DEFAULT_PERIOD_PRESET)

  const header = (
    <header className="page-header">
      <div>
        <h1>{REPORT_TEXT.TITLE}</h1>
        <p>{REPORT_TEXT.DESC}</p>
      </div>
    </header>
  )

  return (
    <div className="s12">
      {/* 값을 받은 뒤에는 제목 줄을 ReportView에 넘긴다 — 요약 탭이면 「지금 확인할 것」이 제목 바로 아래에 놓이도록(#259) */}
      {!report.data && header}
      {report.status === 'error' && (
        <ErrorNotice title={REPORT_TEXT.LOAD_FAILED} error={report.error} onRetry={report.reload} retryLabel="다시 불러오기" />
      )}
      {!report.data && report.status === 'loading' && <Skeleton shape="cards" sizes={[120, 240, 240]} />}
      {report.data && (
        <ReportView
          report={report.data}
          tab={tab}
          onChangeTab={changeTab}
          presetDays={presetDays}
          onChangePreset={changePreset}
          suggestionTarget={(s) => SUGGESTION_TARGETS[s.link] ?? null}
          vehicleLink={vehiclePath}
          targetLink={PATHS.TARGETS}
          header={header}
          loading={report.status === 'loading'}
        />
      )}
    </div>
  )
}
