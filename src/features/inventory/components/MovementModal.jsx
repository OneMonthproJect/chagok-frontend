import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import { createMovement } from '../api'
import { MANUAL_TYPES, MOVEMENT_LABEL, formatQuantity, inventoryFailure, isStaleFailure, optionalText, parseQuantity, textError } from '../inventoryRules'

// 입출고 대화상자 (81, S-14, 계약 chagok-docs#335 issuecomment-7396500191 2장 Movement).
// - 유형: 구매 입고·반품 입고(늘림), 폐기·공급업체 반품(줄임), 실사 조정(센 수량으로 맞춤 — 차이는 서버가 계산).
// - 수량은 0보다 큰 값(실사 조정만 0 이상). 부호는 유형이 정한다. 정비 사용은 여기서 남기지 않는다(12·84).
// - 409 INSUFFICIENT_STOCK → 수량 칸에 「현재고 n보다 많습니다.」, 409 CONCURRENT_MODIFICATION → 입력값을 둔 채 안내(POL-124).
//   자동으로 다시 보내지 않는다(POL-125).
// - 바뀔 수량 미리보기는 입력값으로 보여 주는 안내일 뿐이고, 저장 결과는 서버 응답(after)으로 바꾼다.
// - 먼저 바뀜·상태 바뀜·없어짐(409·404)이면 onConflict로 부모가 상세(76)를 다시 읽고, 그동안 [저장]을 막는다. 새 part(version)가 오면
//   입력값은 그대로 두고 다시 저장할 수 있다(POL-124).
// 사용: <MovementModal part={Part} refreshing={bool} onConflict={reload} onClose={…} onSaved={({ part, movement }) => …} />
const FIELDS = ['type', 'quantity', 'memo']

export default function MovementModal({ part, refreshing = false, onConflict, onClose, onSaved }) {
  // 사용 안 함 부품은 줄이는 유형만(확정값 5 — 남은 재고 정리)
  const types = part.active ? MANUAL_TYPES : MANUAL_TYPES.filter((t) => t.sign <= 0)
  const [type, setType] = useState(() => types[0].value)
  const [quantity, setQuantity] = useState('')
  const [memo, setMemo] = useState('')
  const [errors, setErrors] = useState({})
  const [notice, setNotice] = useState(null)
  const [pending, setPending] = useState(false)

  // 열린 채 다시 읽어 사용 안 함으로 바뀌면 고른 유형이 목록에서 빠질 수 있다 — 화면에 보이는 유형(kind)을 그대로 보낸다
  const kind = types.find((t) => t.value === type) ?? types[0]
  const parsed = parseQuantity(quantity, part.unit, { positive: kind.sign !== 0 })
  const preview = parsed.value === undefined
    ? null
    : kind.sign === 0 ? parsed.value : Math.round((part.currentQuantity + kind.sign * parsed.value) * 100) / 100

  const memoError = textError('memo', memo)

  const save = () => {
    if (pending || refreshing) return
    const next = { quantity: parsed.error, memo: memoError }
    setErrors(next)
    if (next.quantity || next.memo) return
    setNotice(null)
    setPending(true)
    createMovement(part.partId, { type: kind.value, quantity: parsed.value, memo: optionalText(memo), version: part.version })
      .then((result) => onSaved(result))
      .catch((e) => {
        const failure = inventoryFailure(e, FIELDS, part.unit)
        setErrors(failure.fieldErrors)
        setNotice(failure.notice)
        // 재고 부족도 다시 읽는다 — 정비 차감은 version을 올리지 않아(확정값 4) 부제의 현재고가 옛 값일 수 있다. 입력값은 그대로
        if (isStaleFailure(e) || e?.code === 'INSUFFICIENT_STOCK') onConflict?.()
      })
      .finally(() => setPending(false))
  }

  return (
    <Modal
      open
      stacked
      title={part.active ? '입출고' : '재고 정리'}
      subtitle={`${part.name} · 현재고 ${formatQuantity(part.currentQuantity, part.unit)}`}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>취소</Button>
          <Button loading={pending} pendingText="저장 중…" disabled={refreshing} onClick={save}>저장</Button>
        </>
      )}
    >
      <form className="part-form" noValidate aria-busy={pending} onSubmit={(event) => { event.preventDefault(); save() }}>
        {notice && <ErrorNotice error={notice} />}
        <fieldset className="movement-types">
          <legend>유형</legend>
          {types.map((t) => (
            <label key={t.value} className="movement-types__option">
              <input
                type="radio"
                name="movement-type"
                value={t.value}
                checked={kind.value === t.value}
                onChange={() => { setType(t.value); setErrors((prev) => ({ ...prev, quantity: undefined })) }}
              />
              {MOVEMENT_LABEL[t.value]}
            </label>
          ))}
        </fieldset>
        <FormField
          id="movement-quantity"
          label={`${kind.quantityLabel}(${part.unit === 'EA' ? '개' : 'L'})`}
          required
          error={errors.quantity}
          hint={preview === null ? undefined : `저장하면 현재고 ${formatQuantity(part.currentQuantity, part.unit)} → ${preview < 0 ? '현재고보다 많음' : formatQuantity(preview, part.unit)}`}
        >
          <input inputMode="decimal" autoComplete="off" data-autofocus value={quantity} onChange={(e) => { setQuantity(e.target.value); setErrors((prev) => ({ ...prev, quantity: undefined })) }} />
        </FormField>
        <FormField id="movement-memo" label="메모" error={errors.memo ?? memoError} hint="예: 거래명세서 번호, 폐기 사유">
          <input autoComplete="off" value={memo} onChange={(e) => setMemo(e.target.value)} />
        </FormField>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  )
}
