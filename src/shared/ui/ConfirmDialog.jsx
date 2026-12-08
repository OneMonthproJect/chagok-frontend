import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import Modal from '@/shared/ui/Modal.jsx'

// 공용 확인 대화상자 틀 (chagok-frontend#133 R13 — 예약 패널·동의 해제처럼 같은 틀을 쓰는 곳을 한 곳으로).
// 공통으로 맡는 것: Modal 틀·제목·부제, 본문 칸, [돌아가기](처음 초점, 실수로 Enter를 눌러도 처리되지 않게)와 확인 버튼,
//   요청 중 잠금(두 번 눌러도 요청 한 번 — Button 가드 POL-120, 그동안 [돌아가기]는 비활성·Esc는 무시·×는 그리지 않음 —
//   Modal은 onClose가 없으면 ×를 그리지 않는다, 눌러도 반응 없는 버튼을 두지 않음).
// 화면이 맡는 것: API 호출, 오류·결과 안내(본문 children 안에 직접 둠), 실패했을 때 닫을지(onConfirm이 false를 돌려주면 닫지 않음),
//   성공 뒤 목록 다시 읽기. 자동 재전송은 하지 않는다(POL-125).
//
// onConfirm: () => Promise<void | false>. 끝나면 onClose()를 부른다. false를 돌려주면 닫지 않고 [돌아가기]·확인 버튼을 다시 연다
//   (실패 안내를 대화상자 안에 두거나, 성공 처리를 onConfirm 안에서 마치고 부모가 직접 닫을 때).
// tone: 'danger'(기본, 되돌릴 수 없거나 막는 동작) | 'primary'.
// hideConfirm: 확인 버튼을 그리지 않는다(같은 요청이 다시 성공할 수 없는 409·404 뒤 [돌아가기]만 남길 때, #134 FE#161·#162·#165 규칙).
// stacked: 다른 모달 위에 겹쳐 띄울 때(Modal stacked 그대로 — 배경을 한 겹 더 어둡게, Esc는 맨 위 확인창만 닫음).
// 사용: <ConfirmDialog title="…" subtitle="…" backLabel="돌아가기" confirmLabel="삭제" pendingText="처리 중…" onConfirm={run} onClose={close}>…</ConfirmDialog>
export default function ConfirmDialog({
  title,
  subtitle,
  backLabel = '돌아가기',
  confirmLabel,
  pendingText = '처리 중…',
  tone = 'danger',
  confirmDisabled = false,
  hideConfirm = false,
  stacked = false,
  onConfirm,
  onClose,
  children,
}) {
  const [busy, setBusy] = useState(false)

  async function confirm() {
    setBusy(true)
    let keepOpen = false
    try {
      keepOpen = (await onConfirm()) === false
    } finally {
      if (keepOpen) setBusy(false)
      else onClose()
    }
  }

  function close() {
    if (!busy) onClose()
  }

  return (
    <Modal
      open
      title={title}
      subtitle={subtitle}
      stacked={stacked}
      onClose={busy ? undefined : close}
      footer={
        <>
          <Button variant="secondary" data-autofocus disabled={busy} onClick={close}>
            {backLabel}
          </Button>
          {!hideConfirm && (
            <Button variant={tone} pendingText={pendingText} disabled={confirmDisabled} onClick={confirm}>
              {confirmLabel}
            </Button>
          )}
        </>
      }
    >
      {children}
    </Modal>
  )
}
