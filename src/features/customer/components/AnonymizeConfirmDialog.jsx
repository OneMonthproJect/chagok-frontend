import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import { ANONYMIZE_CONFIRM, RETENTION_COLUMNS, retentionDateText } from '../retentionFlow'
import './retention.css'

// 익명화 확인 대화상자 (09 S-09 「[익명화] 버튼(확인 대화상자)」, 05 POL-43 되돌릴 수 없음, #134 주의 「확인 대화상자를 생략하지 않는다」).
// 제목 · 되돌릴 수 없음(부제, aria-describedby로 연결돼 초점이 [돌아가기]에 있어도 낭독됨) · 대상(이름 · 기준일) · 바뀌는 것 · 남는 것 · [돌아가기] [익명화].
// LIMIT: 공용 ConfirmDialog(COMPONENT_SPEC, shared/ui)가 아직 없어 PanelConfirmDialog와 같은 방식(실패해도 닫음)의 두 번째 사본이다.
//        공용 컴포넌트가 생기면 옮기고, 실패 시 닫기/안에 안내 중 하나로 맞춘다(PR 「단순화 기록」).
// 처음 초점은 [돌아가기](실수로 Enter를 눌러도 실행되지 않게) — 예약 패널 확인 대화상자(PanelConfirmDialog)와 같은 방식.
// [익명화]를 누르면 onConfirm(Promise, 08 49 호출)이 끝날 때까지 버튼이 잠기고(POL-120, 두 번 눌러도 요청 한 번) 그동안 닫히지 않는다.
// 끝나면 성공·실패와 관계없이 닫는다. 결과 안내(성공·409·응답 없음)와 목록 갱신은 조립하는 화면이 한다(retentionFlow.anonymizeErrorNotice).
// target: { name, baseDate }

export default function AnonymizeConfirmDialog({ target, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false)
  const text = ANONYMIZE_CONFIRM

  async function confirm() {
    setBusy(true)
    try {
      await onConfirm()
    } finally {
      onClose()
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
          <Button variant="danger" pendingText={text.pendingText} onClick={confirm}>
            {text.confirmLabel}
          </Button>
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
    </Modal>
  )
}
