/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_DEV_PROXY_TARGET?: string
  /** 'true'이면 개발 서버(npm run dev)에서만 Mock 응답을 쓴다. 운영 빌드에서는 무시 (CONVENTIONS 7장 Mock) */
  readonly VITE_USE_MOCK?: string
  /** 화면 오류·성능 지표를 보낼 같은 출처 주소(받는 API는 08에 없음 — 주소는 결정 뒤). 비우면 콘솔에만 남긴다 (shared/lib/errorReporter) */
  readonly VITE_REPORT_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
