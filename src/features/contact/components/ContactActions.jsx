import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ContactResultDialog from './ContactResultDialog.jsx'
import MessageDraftDialog from './MessageDraftDialog.jsx'
import './contact.css'

// S-04 줄의 연락 버튼 (09 S-04 P1): [문자 초안] · [결과 기록]. 고객 단위(08 28·29는 customerId) — 차량 줄마다 같은 고객이면 같은 초안.
// 정비사도 쓴다(D-57). 「연락함(날짜)」 꼬리표는 서버 값(08 14 contactedAt)이라 target 줄이 보이고, 저장 뒤 목록을 다시 부르는 것은 화면이 한다.
// onRecorded(result, contactId): 화면이 다음 일(완료 안내·목록 다시 부르기·M-02·S-08·동의 해제 확인)을 정한다. onDraftUnavailable: 28 404 뒤 목록 다시 불러오기.
export default function ContactActions({ customerId, customerName, onRecorded, onDraftUnavailable }) {
  const [dialog, setDialog] = useState(null) // 'draft' | 'result'

  return (
    <div className="contact-actions">
      <Button variant="secondary" size="sm" onClick={() => setDialog('draft')}>문자 초안</Button>
      <Button variant="secondary" size="sm" onClick={() => setDialog('result')}>결과 기록</Button>
      {dialog === 'draft' && (
        <MessageDraftDialog
          customerId={customerId}
          customerName={customerName}
          onClose={() => setDialog(null)}
          onNotFound={onDraftUnavailable}
        />
      )}
      {dialog === 'result' && (
        <ContactResultDialog
          customerId={customerId}
          customerName={customerName}
          onClose={() => setDialog(null)}
          onSaved={(result, contactId) => {
            setDialog(null)
            onRecorded?.(result, contactId)
          }}
        />
      )}
    </div>
  )
}
