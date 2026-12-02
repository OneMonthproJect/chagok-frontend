import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import { ANONYMIZE_CONFIRM, RELOADED_NOTE, RETENTION_COLUMNS, retentionDateText } from '../retentionFlow'
import './retention.css'

// 익명화 확인 대화상자 (09 S-09 「[익명화] 버튼(확인 대화상자)」, 05 POL-43 되돌릴 수 없음, #134 주의 「확인 대화상자를 생략하지 않는다」).
// 제목 · 되돌릴 수 없음(부제, aria-describedby로 연결돼 초점이 [돌아가기]에 있어도 낭독됨) · 대상(이름 · 기준일) · 바뀌는 것 · 남는 것 · [돌아가기] [익명화].
// 처음 초점은 [돌아가기](실수로 Enter를 눌러도 실행되지 않게).
// [익명화]를 누르면 onConfirm(Promise, 08 49 호출)이 끝날 때까지 두 버튼이 잠기고(POL-120, 두 번 눌러도 요청 한 번) 그동안 닫히지 않는다.
// 결과는 대화상자 안에서 보인다(#166 PM 리뷰 — FE#161·#162·#165 대화상자 규칙, 되돌릴 수 없는 동작이라 결과를 확인시킴):
//   onConfirm이 돌려주는 값 { ok: true } → 닫는다(완료 안내·목록 갱신은 조립하는 화면)
//   { ok: false, notice: { tone, title?, error }, final, reloaded } → 열어 둔 채 안내. final(409·404)이면 같은 요청은 다시 성공할 수 없어
//   [익명화]를 빼고 [돌아가기]만 둔다. 응답 없음은 final이 아니라 사람이 다시 누를 수 있다(자동 재전송 없음, POL-125).
// LIMIT: 공용 ConfirmDialog(shared/ui)가 없어 확인 대화상자 사본이 여럿이다(PanelConfirmDialog·#165 DeactivateDialog·ResetPasswordDialog 등) — #133 R13에서 합친다.
// target: { name, baseDate }
export default function AnonymizeConfirmDialog({ target, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const text = ANONYMIZE_CONFIRM
  const final = result?.final === true

  async function confirm() {
    if (busy || final) return
    setBusy(true)
    setResult(null)
    try {
      const r = await onConfirm()
      if (r?.ok) {
        onClose()
        return
      }
      setResult(r ?? null)
    } finally {
      setBusy(false)
    }
  }

  function close() {
    if (!busy) onClose()
  }

  return (
    <Modal
      open
      title={text.title}
      subtitle={text.irreversible}
      onClose={close}
      footer={
        <>
          <Button variant="secondary" data-autofocus disabled={busy} onClick={close}>
            {text.backLabel}
          </Button>
          {!final && (
            <Button variant="danger" pendingText={text.pendingText} onClick={confirm}>
              {text.confirmLabel}
            </Button>
          )}
        </>
      }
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
    </Modal>
  )
}
