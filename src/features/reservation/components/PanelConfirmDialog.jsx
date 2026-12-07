import { useId, useState } from 'react'
import ConfirmDialog from '@/shared/ui/ConfirmDialog.jsx'
import { CANCEL_REASON_OPTIONS, CONFIRM_BACK_LABEL, CONFIRM_TEXT, reservedAtText } from '../panelFlow'
import { slotCountOf } from '../slots'
import './ReservationPanel.css'

// 예약 패널 행동의 확인 대화상자 (09 S-02 「취소·노쇼…는 확인 대화상자를 거친다」, 디자인 v3.0 Home-Confirm-Cancel·NoShow).
// 제목 · 대상(차량번호 · 고객 / 일시) · 설명 · [돌아가기] [예약 취소|노쇼 처리]. 처음 초점은 [돌아가기](실수로 Enter를 눌러도 처리되지 않게).
// 틀·잠금은 shared/ui/ConfirmDialog(#133 R13). 확인을 누르면 onConfirm(Promise)이 끝날 때까지 버튼이 잠기고(POL-120), 끝나면 성공·실패와 관계없이 닫는다. 결과 안내는 패널이 보인다.
// action: 'cancel' | 'noShow', target: { plateNumber, customerName, reservedAt, slotCount? } — 2칸 이상이면 일시를 범위로(D-21 개정)
// P2-E2 3단계: 취소면 「취소 사유(선택)」를 고를 수 있다 — onConfirm(reason|null). 고르지 않아도 취소된다(「미입력」)
export default function PanelConfirmDialog({ action, target, onConfirm, onClose }) {
  const text = CONFIRM_TEXT[action]
  const reasonId = useId()
  const [reason, setReason] = useState('')

  return (
    <ConfirmDialog
      title={text.title}
      backLabel={CONFIRM_BACK_LABEL}
      confirmLabel={text.confirmLabel}
      onConfirm={async () => {
        await onConfirm(action === 'cancel' && reason ? reason : null) // 돌려준 값과 관계없이 닫는다(false여도 열어 두지 않음)
      }}
      onClose={onClose}
    >
      <p className="rsv-confirm__target">
        <strong>
          {target.plateNumber} · {target.customerName}
        </strong>
        <span>{reservedAtText(target.reservedAt, slotCountOf(target))}</span>
      </p>
      <p className="rsv-confirm__desc">{text.description}</p>
      {action === 'cancel' && (
        <div className="rsv-confirm__reason">
          <label htmlFor={reasonId}>취소 사유(선택)</label>
          <select id={reasonId} value={reason} onChange={(e) => setReason(e.target.value)}>
            {CANCEL_REASON_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      )}
    </ConfirmDialog>
  )
}
