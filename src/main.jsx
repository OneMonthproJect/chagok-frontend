import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// 글꼴 Pretendard v1.3.9 가변 글꼴 동적 서브셋 (SIL OFL 1.1). 외부 CDN 대신 앱과 함께 빌드해 같은 출처에서 받는다.
// 화면에 쓰인 글자 조각(unicode-range)만 받고, 굵기 여러 개를 파일 하나로 쓴다. 못 불러오면 theme.css의 시스템 글꼴로 보인다
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import '@/shared/ui/theme.css'
import App from '@/app/App.jsx'
import { installGlobalErrorReporting } from '@/shared/lib/errorReporter'

// 운영·관측 (개선가이드 프론트_2 04): 라우터 밖 오류 보고는 항상, 실사용자 성능 지표는 운영 빌드에서만
installGlobalErrorReporting()
// web-vitals는 첫 화면 JS에 넣지 않고 따로 받는다(지표는 브라우저가 미리 기록해 두므로 늦게 받아도 LCP·FCP를 놓치지 않는다)
if (import.meta.env.PROD) import('@/shared/lib/webVitals').then((m) => m.startWebVitals()).catch(() => {})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
