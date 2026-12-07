// 실사용자 성능 지표(RUM) 수집 (개선가이드 프론트_2 04 운영·관측). Lighthouse는 실험실 측정이라 INP(클릭 반응)를 모른다.
// web-vitals가 사용자의 실제 브라우저에서 LCP·INP·CLS·FCP·TTFB를 재고, 값이 정해지면(탭을 숨기거나 떠날 때 등) reportVital로 넘긴다.
// 화면 동작에는 영향이 없다(수집만). 운영 빌드에서만 켠다 — 개발 서버는 HMR 때문에 값이 실제와 달라서.
import { onCLS, onFCP, onINP, onLCP, onTTFB } from 'web-vitals'
import { reportVital } from './errorReporter'

export function startWebVitals(): void {
  onLCP(reportVital)
  onINP(reportVital)
  onCLS(reportVital)
  onFCP(reportVital)
  onTTFB(reportVital)
}
