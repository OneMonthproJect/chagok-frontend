import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '@/shared/api/client'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import { getMessageDraft } from '../api'
import {
  COPY_DONE,
  COPY_FAILED,
  DRAFT_LOAD_FAILED,
  DRAFT_NOT_FOUND,
  QUIET_HOURS_NOTICE,
  isMessagingDevice,
  smsLink,
} from '../contactFlow'
import './contact.css'

// 문자 초안 (F-CON-01, 08 28, 09 S-04 P1). 고객 1명당 문자 1개 — 문장은 서버가 만든다(수신거부 안내 한 줄 포함, D-81).
// PC는 [복사], 폰·태블릿은 [문자 앱 열기](한 명씩, POL-111). 차곡은 보내지 않는다. 버튼 옆에 보내는 시간 안내(POL-115, 막지 않음).
// 전체 번호는 여기서만 보인다(D-40). 번호·본문은 콘솔·로그·브라우저 저장소에 남기지 않는다.
// 404(동의 해제·대상 아님)면 안내하고, 닫을 때 onNotFound로 화면이 목록을 다시 불러온다.
export default function MessageDraftDialog({ customerId, customerName, onClose, onNotFound }) {
  const [state, setState] = useState({ kind: 'loading' })
  const [copy, setCopy] = useState(null) // 'done' | 'failed'
  const nav = typeof navigator === 'undefined' ? { userAgent: '', maxTouchPoints: 0 } : navigator
  const mobile = isMessagingDevice(nav.userAgent ?? '', nav.maxTouchPoints ?? 0)

  const load = useCallback(() => {
    setState({ kind: 'loading' })
    getMessageDraft(customerId).then(
      (draft) => setState({ kind: 'ok', draft }),
      (error) => setState({ kind: error instanceof ApiError && error.code === 'NOT_FOUND' ? 'notFound' : 'error', error }),
    )
  }, [customerId])

  useEffect(() => {
    load()
  }, [load])

  function close() {
    onClose()
    if (state.kind === 'notFound') onNotFound?.()
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(state.draft.text)
      setCopy('done')
    } catch {
      setCopy('failed')
    }
  }

  const draft = state.kind === 'ok' ? state.draft : null

  return (
    <Modal
      open
      title="문자 초안"
      subtitle={customerName}
      onClose={close}
      footer={
        <>
          {draft && <p className="contact-draft__notice">{QUIET_HOURS_NOTICE}</p>}
          <Button variant="secondary" onClick={close}>닫기</Button>
          {draft &&
            (mobile ? (
              <a className="button contact-draft__open" href={smsLink(draft.phone, draft.text, nav.userAgent ?? '', nav.maxTouchPoints ?? 0)}>
                문자 앱 열기
              </a>
            ) : (
              <Button pendingText="복사 중…" onClick={copyText}>복사</Button>
            ))}
        </>
      }
    >
      {state.kind === 'loading' && <p className="contact-draft__state">문자 초안을 불러오는 중…</p>}
      {state.kind === 'notFound' && <ErrorNotice tone="warn" title={DRAFT_NOT_FOUND} />}
      {state.kind === 'error' && <ErrorNotice title={DRAFT_LOAD_FAILED} error={state.error} onRetry={load} />}
      {draft && (
        <div className="contact-draft">
          <p className="contact-draft__to">
            받는 사람 <strong>{draft.phone}</strong>
          </p>
          <textarea className="contact-draft__text" aria-label="문자 초안 내용" readOnly rows={7} value={draft.text} />
          {copy === 'done' && <ErrorNotice tone="success" title={COPY_DONE} />}
          {copy === 'failed' && <ErrorNotice tone="warn" title={COPY_FAILED} />}
        </div>
      )}
    </Modal>
  )
}
