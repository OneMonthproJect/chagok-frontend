import { useState } from 'react'
import { getCustomer, updateCustomer } from '@/features/customer/api'
import ConfirmDialog from '@/shared/ui/ConfirmDialog.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'

// 「연락 거부」 기록 뒤 확인 대화상자 (04 F-CON-02, 05 POL-112·35, 09 S-04 P1). 자동 해제가 아니다 — 사람이 [동의 해제]를 눌러야 바뀐다.
// 해제: 07로 최신 version을 읽고 22에 { version, consent: false }만 보낸다(F-CUS-06과 같은 API). 성공하면 onReleased → 목록을 다시 불러와
// 그 고객이 대상에서 빠진다(POL-35). 처음 초점은 [해제 안 함](실수로 Enter를 눌러도 해제되지 않게).
// 실패(409 동시 수정 포함)는 대화상자 안에 안내하고 그대로 둔다 — 다시 누르면 version을 새로 읽는다. 자동 재전송 없음(POL-125).
// 틀·잠금은 shared/ui/ConfirmDialog(#133 R13): onConfirm이 false를 돌려주면 닫지 않는다(실패 안내를 안에 둠, 성공은 onReleased가 부모를 닫음).
// customer와 contact는 다른 feature라 이 화면(pages/S04)에서만 조합한다.
export const CONSENT_RELEASE_TITLE = '안내 수신 동의를 해제할까요?'

export default function ConsentReleaseDialog({ target, onClose, onReleased }) {
  const [error, setError] = useState(null)

  async function release() {
    setError(null)
    try {
      const customer = await getCustomer(target.customerId)
      await updateCustomer(target.customerId, { version: customer.version, consent: false })
    } catch (e) {
      setError(e)
      return false
    }
    onReleased()
    return false
  }

  return (
    <ConfirmDialog
      title={CONSENT_RELEASE_TITLE}
      subtitle={target.customerName}
      backLabel="해제 안 함"
      confirmLabel="동의 해제"
      pendingText="해제 중…"
      onConfirm={release}
      onClose={onClose}
    >
      <p>연락 거부로 기록했습니다. 동의를 해제하면 이 고객은 재점검 대상에서 바로 빠집니다.</p>
      {error && (
        <ErrorNotice
          tone={error.code === 'CONCURRENT_MODIFICATION' ? 'warn' : 'error'}
          title="동의를 해제하지 못했습니다."
          error={error}
        />
      )}
    </ConfirmDialog>
  )
}
