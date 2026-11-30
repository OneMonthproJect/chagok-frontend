import { Link } from 'react-router-dom'
import { PATHS } from '@/app/paths'

// 화면을 그리다 예외가 났을 때 (chagok-frontend#133 R2, 품질 점검 12-09). App.jsx Root 라우트의 errorElement.
// 근거: 09 0장 「오류」 공통 안내. 문구는 client `DEFAULT_MESSAGES.INTERNAL_ERROR` 앞부분
//       (뒷부분 「입력한 내용은 그대로 있습니다」는 렌더 오류에서 사실이 아니라 뺌). 09에 이 화면 정의 없음 ❓
// 오류 메시지·스택은 화면에 보이지 않는다(내부 정보 노출 없음). 다시 시도는 사람이 누르는 새로 고침뿐이다(자동 재시도 없음, POL-125).
// Root 대신 그려지므로 메뉴는 없다. 「홈으로」를 누르면 라우터가 오류 상태를 풀고 홈을 다시 그린다.
// 모양은 NotFoundPage(AppLayout.css의 .not-found)와 같다. 마스코트는 09가 404·빈 목록에만 둬서 넣지 않는다.
export default function RouteErrorPage() {
  return (
    <section className="not-found" role="alert">
      <h1>일시적인 오류가 발생했습니다.</h1>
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
