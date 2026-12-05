import { useRef, useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { checkBusinessStatus } from '../api'
import { BUSINESS_STATUS_TEXT as T, businessStatusView, isSameBrn, shopFieldError } from '../shopFlow'
import './admin.css'

// S-10 사업자등록번호 칸 아래 「국세청 상태 확인」 (API 60, P1-보완 02-2 E, chagok-docs#317).
// - 참고 표시만: 결과와 관계없이 개설(32)·수정(54)을 막지 않고, 결과를 저장하지 않는다(다시 열면 다시 확인).
// - 6종 상태를 서로 다른 줄로 보인다. UNAVAILABLE(확인 못 함)은 확인된 것처럼 보이지 않는다(#277 안전장치 6·7). 시연용 예외는 따로 표시.
// - 칸 형식이 틀리면 부르지 않고 칸 오류를 보이게 한다(onInvalid). 칸 번호를 바꾸면 이전 결과 대신 「다시 확인」 안내.
// - 실패(네트워크·500 등)는 안내 + 사람이 누르는 다시 시도(자동 재전송 없음, POL-125). 늦게 온 이전 응답은 버린다.
// props: brn(칸의 지금 값), onInvalid()

export default function BusinessStatusCheck({ brn, onInvalid }) {
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const requestSeq = useRef(0)

  async function check() {
    if (shopFieldError('brn', brn)) {
      onInvalid()
      return
    }
    const seq = ++requestSeq.current
    setError(null)
    setResult(null) // 다시 확인하는 동안 이전 결과 줄을 남기지 않는다(버튼의 「확인 중…」과 어긋나지 않게, PM 리뷰 #203 4)
    try {
      const data = await checkBusinessStatus({ brn: brn.trim() })
      if (seq === requestSeq.current) setResult(data)
    } catch (e) {
      if (seq === requestSeq.current) {
        setResult(null)
        setError(e)
      }
    }
  }

  const current = result && isSameBrn(brn, result.brn) ? result : null
  const view = current ? businessStatusView(current) : null

  return (
    <div className="brn-check">
      <div className="brn-check__row">
        <Button variant="secondary" size="sm" pendingText={T.checking} onClick={check}>
          {T.check}
        </Button>
        <span className="brn-check__hint">{T.hint}</span>
      </div>
      <div aria-live="polite">
        {view && (
          <p className={`brn-check__result brn-check__result--${view.tone}`}>
            {view.tone === 'demo' && <span className="brn-check__tag">시연용 예외</span>}
            {view.text}
          </p>
        )}
        {result && !current && <p className="brn-check__result brn-check__result--unknown">{T.stale}</p>}
      </div>
      {error && <ErrorNotice title={T.checkError} error={error} onRetry={check} />}
    </div>
  )
}
