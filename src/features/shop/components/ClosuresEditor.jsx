import { useId, useState } from 'react'
import { dateDotText } from '@/shared/lib/date'
import Button from '@/shared/ui/Button.jsx'
import ConfirmDialog from '@/shared/ui/ConfirmDialog.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import { addClosure, deleteClosure } from '../api'
import { CLOSURE_REASON_MAX_ERROR, PROFILE_TEXT as T, closureDateError } from '../shopProfileFlow'
import { ConflictList } from './BusinessHoursEditor.jsx'
import './shop.css'

// 임시 휴무 (P2-E1 71·72) — 오늘 포함 이후 날짜만, 같은 날짜 409, 삭제는 확인 대화상자. 추가 뒤 그날 예약은 충돌로 안내만(자동 취소 없음).
// props: closures(69 closures), today("YYYY-MM-DD" 서울), onChanged()

export default function ClosuresEditor({ closures, today, onChanged }) {
  const idPrefix = useId()
  const [date, setDate] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState({})
  const [adding, setAdding] = useState(false)
  const [failure, setFailure] = useState(null)
  const [conflicts, setConflicts] = useState(null)
  const [removing, setRemoving] = useState(null)

  async function add(event) {
    event.preventDefault()
    if (adding) return
    const next = { date: closureDateError(date, today), reason: reason.trim().length > 50 ? CLOSURE_REASON_MAX_ERROR : undefined }
    setErrors(next)
    if (next.date || next.reason) return
    setAdding(true)
    setFailure(null)
    try {
      const saved = await addClosure({ date, reason: reason.trim() || undefined })
      setConflicts({ items: saved.conflicts ?? [], count: saved.conflictCount ?? saved.conflicts?.length ?? 0 }) // conflictCount는 계약 표에 없을 수 있음(❓)
      setDate('')
      setReason('')
      onChanged()
    } catch (error) {
      const fieldError = error?.fieldErrors?.find((f) => f.field === 'date' || f.field === 'reason')
      if (fieldError) setErrors({ [fieldError.field]: fieldError.reason })
      else setFailure(error)
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="shop-form">
      {closures.length === 0 ? <p className="shop-muted">{T.noClosures}</p> : (
        <ul className="shop-closures">
          {closures.map((c) => (
            <li key={c.date}>
              <span>{`${dateDotText(c.date)}${c.reason ? ` · ${c.reason}` : ''}`}</span>
              <Button variant="secondary" size="sm" aria-label={`${dateDotText(c.date)} 임시 휴무 삭제`} onClick={() => setRemoving(c.date)}>{T.deleteClosure}</Button>
            </li>
          ))}
        </ul>
      )}
      <form className="shop-form__row" aria-label={T.addClosure} noValidate onSubmit={add}>
        <FormField id={`${idPrefix}-date`} label="날짜" required error={errors.date}>
          <input type="date" min={today} value={date} onChange={(e) => { setDate(e.target.value); setErrors((x) => ({ ...x, date: undefined })) }} />
        </FormField>
        <FormField id={`${idPrefix}-reason`} label="사유(선택)" error={errors.reason}>
          <input value={reason} maxLength={60} onChange={(e) => { setReason(e.target.value); setErrors((x) => ({ ...x, reason: undefined })) }} />
        </FormField>
        <Button type="submit" variant="secondary" loading={adding}>{T.addClosure}</Button>
      </form>
      {failure && <ErrorNotice error={failure} />}
      {conflicts && conflicts.count > 0 && <ConflictList conflicts={conflicts} />}
      {removing && (
        <ConfirmDialog
          title="임시 휴무를 삭제할까요?"
          subtitle={`${dateDotText(removing)} — 삭제하면 그날 예약을 다시 받을 수 있습니다.`}
          confirmLabel="삭제"
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            try {
              await deleteClosure(removing)
              setRemoving(null)
              onChanged()
            } catch (error) {
              setRemoving(null)
              setFailure(error)
            }
          }}
        />
      )}
    </div>
  )
}
