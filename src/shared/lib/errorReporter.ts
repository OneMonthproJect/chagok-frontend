// 화면 오류·성능 지표를 한 곳으로 모으는 보고 창구 (개선가이드 프론트_2 04 운영·관측).
// - 지금은 외부 서비스(Sentry 등)를 쓰지 않는다. VITE_REPORT_URL이 있으면 그 주소로 보내고(sendBeacon, 같은 출처만 — CSP connect-src 'self'),
//   없으면 브라우저 콘솔에만 남긴다. 나중에 Sentry를 붙이면 send()만 바꾼다(부르는 쪽은 그대로).
// - 개인정보·토큰은 보내지 않는다: 오류 이름·메시지 앞부분·주소(path, 쿼리 제외)·시각만. 응답 본문·입력값은 담지 않는다.
// - 실패해도 아무것도 하지 않는다(보고 때문에 화면이 깨지거나 다시 보내지 않는다, POL-125와 같은 태도).

export type ReportKind = 'render-error' | 'window-error' | 'unhandled-rejection' | 'web-vital'

export interface Report {
  kind: ReportKind
  /** 오류 이름 또는 지표 이름(LCP·INP·CLS·FCP·TTFB) */
  name: string
  /** 오류 메시지 앞부분 또는 지표 값 */
  message?: string
  value?: number
  rating?: string
  path: string
  at: string
}

const MAX_MESSAGE = 200
const REPORT_URL: string | undefined = import.meta.env.VITE_REPORT_URL || undefined

function currentPath(): string {
  return typeof location === 'undefined' ? '' : location.pathname
}

function send(report: Report): void {
  try {
    if (REPORT_URL && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(REPORT_URL, JSON.stringify(report))
      return
    }
    // 보낼 곳이 없으면 콘솔에 남긴다(개발자 도구·E2E에서 확인). 오류는 error, 지표는 info
    const line = `[chagok-report] ${JSON.stringify(report)}`
    if (report.kind === 'web-vital') console.info(line)
    else console.error(line)
  } catch {
    // 보고 실패는 무시한다
  }
}

// 같은 오류 객체는 한 번만 보낸다(개발 모드 StrictMode의 effect 두 번 실행, 라우터·window가 같은 오류를 함께 받는 경우)
const reported = new WeakSet<object>()

/** 오류 하나를 보고한다. error가 Error가 아니어도(문자열·응답 등) 받는다 */
export function reportError(kind: Exclude<ReportKind, 'web-vital'>, error: unknown): void {
  if (typeof error === 'object' && error !== null) {
    if (reported.has(error)) return
    reported.add(error)
  }
  const e = error instanceof Error ? error : null
  send({
    kind,
    name: e?.name ?? typeof error,
    message: String(e?.message ?? error ?? '').slice(0, MAX_MESSAGE),
    path: currentPath(),
    at: new Date().toISOString(),
  })
}

/** 성능 지표 하나를 보고한다 (web-vitals 콜백에서 부른다) */
export function reportVital(metric: { name: string; value: number; rating?: string }): void {
  send({ kind: 'web-vital', name: metric.name, value: Math.round(metric.value * 1000) / 1000, rating: metric.rating, path: currentPath(), at: new Date().toISOString() })
}

/** 라우터가 잡지 못하는 오류(이벤트 처리기·비동기)를 보고한다. main.jsx에서 한 번 부른다 */
export function installGlobalErrorReporting(): void {
  if (typeof window === 'undefined') return
  window.addEventListener('error', (event) => reportError('window-error', event.error ?? event.message))
  window.addEventListener('unhandledrejection', (event) => reportError('unhandled-rejection', event.reason))
}
