import { useEffect, useRef } from 'react'
import { Link, useRouteError } from 'react-router-dom'
import { reportError } from '@/shared/lib/errorReporter'
import { PATHS } from '@/app/paths'

// 화면을 그리다 예외가 났을 때 (chagok-frontend#133 R2, 품질 점검 12-09). App.jsx Root 라우트의 errorElement.
// 근거: 09 0장 「오류」 공통 안내. 문구는 client `DEFAULT_MESSAGES.INTERNAL_ERROR` 앞부분
//       (뒷부분 「입력한 내용은 그대로 있습니다」는 렌더 오류에서 사실이 아니라 뺌). 09에 이 화면 정의 없음 ❓
// 오류 메시지·스택은 화면에 보이지 않는다(내부 정보 노출 없음). 다시 시도는 사람이 누르는 새로 고침뿐이다(자동 재시도 없음, POL-125).
// 두 곳에 둔다(개선가이드 프론트_2 04): ① 로그인한 틀(AppLayout·AdminLayout) 안 — 화면 하나가 깨져도 메뉴·위쪽 줄은 남아 다른 화면으로 갈 수 있다.
// ② Root — 틀 자체가 깨졌을 때만(메뉴 없음). 「홈으로」나 메뉴를 누르면 라우터가 오류 상태를 풀고 그 화면을 다시 그린다.
// 오류는 errorReporter로 한 번 보고한다(메시지 앞부분만, 화면에는 보이지 않음).
// 모양은 NotFoundPage(AppLayout.css의 .not-found)와 같다. 마스코트는 09가 404·빈 목록에만 둬서 넣지 않는다.
// 화면이 뜨면 초점을 제목(h1)으로 옮긴다(#133 R2-b): 오류 직전 초점이 사라진 요소에 남지 않고, 스크린리더가 화면이 바뀐 것을 읽는다.
// 예약 패널 제목(ReservationListPanel)과 같은 방식 — tabIndex -1(Tab 순서에는 넣지 않음), 마우스 초점 테두리는 숨기고 키보드는 보인다.
export default function RouteErrorPage() {
  const headingRef = useRef(null)
  const error = useRouteError()

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  useEffect(() => {
    reportError('render-error', error)
  }, [error])

  return (
    <section className="not-found" role="alert">
      <h1 className="route-error__title" tabIndex={-1} ref={headingRef}>
        일시적인 오류가 발생했습니다.
      </h1>
      <p>새로 고침하거나 홈으로 이동해 주세요.</p>
      <div className="route-error__actions">
        <button type="button" className="not-found__link" onClick={() => window.location.reload()}>
          새로 고침
        </button>
        <Link className="not-found__link not-found__link--subtle" to={PATHS.HOME}>
          홈으로
        </Link>
      </div>
    </section>
  )
}
