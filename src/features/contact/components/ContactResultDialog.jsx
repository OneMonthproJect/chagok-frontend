import { useId, useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import { createContact } from '../api'
import { RESULT_OPTIONS, SAVE_FAILED } from '../contactFlow'
import './contact.css'

// 연락 결과 기록 (F-CON-02, 08 29, 09 S-04 P1). 6개 값 중 하나를 사람이 고른다(복사·열기는 발송이 아님, POL-112).
// 저장 중에는 버튼이 잠기고(POL-120), 실패하면 고른 값을 그대로 둔 채 안내한다(POL-122·125, 자동 재전송 없음).
// 저장되면 onSaved(result, contactId) — contactId는 「예약함」이면 M-02가 연결에 쓴다(P2-E2 3단계). 다음 일(M-02·S-08·동의 해제 확인)은 화면이 정한다(feature끼리 import 금지).
export default function ContactResultDialog({ customerId, customerName, onClose, onSaved }) {
  const name = useId()
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  // 저장 중에는 닫지 않는다(취소·Esc·바깥 누름) — 닫은 뒤 저장이 끝나 다음 일이 이어지지 않게 (ConsentReleaseDialog와 같은 방식)
  function close() {
    if (!busy) onClose()
  }

  async function save() {
    let saved = null
    setError(null)
    setBusy(true)
    try {
      saved = await createContact({ customerId, result })
    } catch (e) {
      setError(e)
      setBusy(false)
      return
    }
    onSaved(result, saved?.contactId ?? null)
  }

  return (
    <Modal
      open
      title="연락 결과 기록"
      subtitle={customerName}
      onClose={close}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={close}>취소</Button>
          <Button disabled={!result} onClick={save}>저장</Button>
        </>
      }
    >
      {/* 저장 중에는 선택지도 잠근다 — 실패 뒤 보이는 선택이 보낸 값과 같게(POL-121, FE2-10) */}
      <fieldset className="contact-result" disabled={busy}>
        <legend className="contact-result__legend">연락 결과</legend>
        {RESULT_OPTIONS.map((o) => (
          <label key={o.value} className={`contact-result__option${result === o.value ? ' is-selected' : ''}`}>
            <input type="radio" name={name} value={o.value} checked={result === o.value} onChange={() => setResult(o.value)} />
            {o.label}
          </label>
        ))}
      </fieldset>
      {error && <ErrorNotice title={SAVE_FAILED} error={error} />}
    </Modal>
  )
}
