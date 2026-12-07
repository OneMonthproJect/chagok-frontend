// 운영 화면(S-13 오늘 운영 브리핑 57·S-12 운영 분석 58)의 첫 응답을 미리 받아 서버 캐시를 채운다 (사장 전용 — 정비사는 서버 403).
// 화면 틀(app)이 부른다. 결과는 쓰지 않고 버리며 실패해도 안내·재시도하지 않는다(POL-125).
// 58은 S-12의 기본 기간과 같은 쿼리(presetQuery)로 불러야 같은 서버 캐시를 쓴다 — 그래서 기본 기간을 아는 이 feature 안에 둔다.

import { todaySeoul } from '@/shared/lib/date'
import { getBriefing, getReport } from './api'
import { DEFAULT_PERIOD_PRESET, presetQuery } from './insightsFlow'

const ignore = () => {}

export function prefetchInsights(): void {
  getBriefing().catch(ignore)
  getReport(presetQuery(DEFAULT_PERIOD_PRESET, todaySeoul())).catch(ignore)
}
