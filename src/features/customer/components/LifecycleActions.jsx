import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import { LIFECYCLE_TEXT } from '../lifecycleFlow'

// 고객·차량 비활성화·활성화·삭제 버튼과 확인 대화상자 (09 S-06·S-07 「사장만, 확인 대화상자」, 08 8.5 43~47).
// actions: lifecycleFlow.customerActions/vehicleAction의 결과. 비어 있으면 아무것도 그리지 않는다(정비사·익명화 고객 — pages가 정한다).
// targetLabel: 대화상자에 보일 대상(고객명·차량번호). onRun(action): 요청(Promise, useLifecycleAction.run)을 돌려준다.
// 처음 초점은 [돌아가기](실수로 Enter를 눌러도 실행되지 않게). [확인]은 요청이 끝날 때까지 잠기고(POL-120, 두 번 눌러도 요청 한 번),
// 끝나면 성공·실패와 관계없이 닫는다. 결과 안내·다시 불러오기는 화면이 한다(useLifecycleAction).
// LIMIT: 공용 ConfirmDialog(#133 R13)가 아직 없어 AnonymizeConfirmDialog·PanelConfirmDialog와 같은 방식의 사본이다. R13 때 옮긴다.

export default function LifecycleActions({ actions, targetLabel, onRun, size }) {
  const [open, setOpen] = useState(null)
  if (actions.length === 0) return null
  return (
    <>
      {actions.map((action) => (
        <Button key={action} variant={LIFECYCLE_TEXT[action].danger ? 'danger' : 'secondary'} size={size} onClick={() => setOpen(action)}>
          {LIFECYCLE_TEXT[action].label}
        </Button>
      ))}
      {open && <LifecycleConfirmDialog action={open} targetLabel={targetLabel} onConfirm={() => onRun(open)} onClose={() => setOpen(null)} />}
    </>
  )
}

function LifecycleConfirmDialog({ action, targetLabel, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false)
  const text = LIFECYCLE_TEXT[action]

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
      subtitle={text.description}
      onClose={close}
      footer={
        <>
          <Button variant="secondary" data-autofocus disabled={busy} onClick={close}>
            돌아가기
          </Button>
          <Button variant={text.danger ? 'danger' : 'primary'} pendingText="처리 중…" onClick={confirm}>
            {text.confirmLabel}
          </Button>
        </>
      }
    >
      <p className="lifecycle-confirm__target">
        <strong>{targetLabel}</strong>
      </p>
    </Modal>
  )
}
