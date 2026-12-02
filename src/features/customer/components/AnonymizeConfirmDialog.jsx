import { useState } from 'react'
import ConfirmDialog from '@/shared/ui/ConfirmDialog.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { ANONYMIZE_CONFIRM, RELOADED_NOTE, RETENTION_COLUMNS, retentionDateText } from '../retentionFlow'
import './retention.css'

// 익명화 확인 대화상자 (09 S-09 「[익명화] 버튼(확인 대화상자)」, 05 POL-43 되돌릴 수 없음, #134 주의 「확인 대화상자를 생략하지 않는다」).
// 제목 · 되돌릴 수 없음(부제, aria-describedby로 연결돼 초점이 [돌아가기]에 있어도 낭독됨) · 대상(이름 · 기준일) · 바뀌는 것 · 남는 것 · [돌아가기] [익명화].
// 처음 초점은 [돌아가기](실수로 Enter를 눌러도 실행되지 않게). 틀·요청 중 잠금(두 번 눌러도 요청 한 번, POL-120)은 shared/ui/ConfirmDialog(#133 R13).
// 결과는 대화상자 안에서 보인다(#166 PM 리뷰 — FE#161·#162·#165 대화상자 규칙, 되돌릴 수 없는 동작이라 결과를 확인시킴):
//   onConfirm이 돌려주는 값 { ok: true } → 닫는다(완료 안내·목록 갱신은 조립하는 화면)
//   { ok: false, notice: { tone, title?, error }, final, reloaded } → 열어 둔 채 안내. final(409·404)이면 같은 요청은 다시 성공할 수 없어
//   [익명화]를 빼고 [돌아가기]만 둔다. 응답 없음은 final이 아니라 사람이 다시 누를 수 있다(자동 재전송 없음, POL-125).
// target: { name, baseDate }
export default function AnonymizeConfirmDialog({ target, onConfirm, onClose }) {
  const [result, setResult] = useState(null)
  const text = ANONYMIZE_CONFIRM
  const final = result?.final === true

  // ConfirmDialog는 false를 돌려받으면 닫지 않는다. 성공({ ok: true })만 닫고, 실패·예외는 열어 둔 채 결과를 보인다
  async function run() {
    setResult(null)
    try {
      const r = await onConfirm()
      if (r?.ok) return undefined
      setResult(r ?? null)
    } catch {
      setResult(null)
    }
    return false
  }

  return (
    <ConfirmDialog
      title={text.title}
      subtitle={text.irreversible}
      backLabel={text.backLabel}
      confirmLabel={text.confirmLabel}
      pendingText={text.pendingText}
      hideConfirm={final}
      onConfirm={run}
      onClose={onClose}
    >
      <p className="retention-confirm__target">
        <strong>{target.name}</strong>
        <span>
          {RETENTION_COLUMNS.baseDate} {retentionDateText(target.baseDate)}
        </span>
      </p>
      <ul className="retention-confirm__changes">
        {text.changes.map((line) => (
          <li key={line}>{line}</li>
        ))}
        <li>{text.keeps}</li>
      </ul>
      {result?.notice && (
        <div className="retention-confirm__result">
          <ErrorNotice tone={result.notice.tone} title={result.notice.title} error={result.notice.error} />
          {result.reloaded && <p className="retention-confirm__reloaded">{RELOADED_NOTE}</p>}
        </div>
      )}
    </ConfirmDialog>
  )
}
