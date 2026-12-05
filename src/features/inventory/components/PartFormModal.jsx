import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import { createPart, updatePart } from '../api'
import { CATEGORIES, CATEGORY_LABEL, TEXT_LIMITS, UNIT_OPTIONS, inventoryFailure, isStaleFailure } from '../inventoryRules'
import { ALL_FIELDS, PART_LABEL, initialValues, partCreateBody, partFieldError, partUpdateBody } from '../partForm'

// 부품 등록(77)·수정(78) 대화상자 (S-14, 계약 chagok-docs#335 issuecomment-7396500191).
// - 등록: 품번·이름·분류(정해진 목록, 기본 기타)·단위·최초 재고·안전재고 필수. 단위는 만든 뒤 바꿀 수 없다(수정 화면에서는 보이기만).
// - 수정: 바꾼 칸만 보내고 version을 함께 보낸다. 409 CONCURRENT_MODIFICATION은 입력값을 둔 채 안내(POL-124).
// - 칸 규칙은 blur 때 보이고, 보인 뒤에는 입력마다 다시 검사(S-09 정비사 추가와 같음). 저장 실패에도 입력값 유지(POL-121).
// - 현재고는 여기서 고치지 않는다 — 입출고(81)로만 바뀐다(이력이 남도록).
// - 수정 중 먼저 바뀜·없어짐(409·404)이면 onConflict로 부모가 상세(76)를 다시 읽고, 그동안 [저장]을 막는다. 입력값은 그대로(POL-124).
// 사용: <PartFormModal part={null | Part} refreshing={bool} onConflict={reload} onClose={…} onSaved={(part) => …} />

export default function PartFormModal({ part, onClose, onSaved, onConflict, refreshing = false, stacked = false }) {
  const editing = part != null
  const [values, setValues] = useState(() => initialValues(part))
  const [errors, setErrors] = useState({})
  const [serverErrors, setServerErrors] = useState({})
  const [notice, setNotice] = useState(null)
  const [pending, setPending] = useState(false)

  const validate = (field, next) => setErrors((prev) => ({ ...prev, [field]: partFieldError(field, next, editing) }))
  const change = (field) => (event) => {
    const next = { ...values, [field]: event.target.value }
    setValues(next)
    if (serverErrors[field]) setServerErrors((prev) => ({ ...prev, [field]: undefined }))
    if (errors[field] !== undefined) validate(field, next)
    // 단위를 바꾸면 수량 칸 규칙(정수·소수)도 다시 본다
    if (field === 'unit') {
      if (errors.initialQuantity !== undefined) validate('initialQuantity', next)
      if (errors.safetyQuantity !== undefined) validate('safetyQuantity', next)
    }
  }
  const blur = (field) => () => validate(field, values)
  const errorOf = (field) => serverErrors[field] ?? errors[field]

  const checkAll = () => {
    const all = {}
    for (const field of ALL_FIELDS) all[field] = partFieldError(field, values, editing)
    setErrors(all)
    return Object.values(all).every((e) => e === undefined)
  }

  const save = () => {
    if (pending || refreshing || !checkAll()) return
    setNotice(null)
    const body = editing ? partUpdateBody(part, values) : partCreateBody(values)
    if (body === null) {
      onClose()
      return
    }
    setPending(true)
    const call = editing ? updatePart(part.partId, body) : createPart(body)
    call
      .then((saved) => onSaved(saved))
      .catch((e) => {
        const failure = inventoryFailure(e, ALL_FIELDS)
        setServerErrors(failure.fieldErrors)
        setNotice(failure.notice)
        if (editing && isStaleFailure(e)) onConflict?.()
      })
      .finally(() => setPending(false))
  }

  const textInput = (field, required = false) => (
    <FormField id={`part-${field}`} label={PART_LABEL[field]} required={required} error={errorOf(field)}>
      <input autoComplete="off" maxLength={TEXT_LIMITS[field] + 20} value={values[field]} onChange={change(field)} onBlur={blur(field)} />
    </FormField>
  )

  return (
    <Modal
      open
      size="lg"
      stacked={stacked}
      title={editing ? '부품 정보 수정' : '부품 등록'}
      subtitle={editing ? `${part.name} · 현재고는 입출고로만 바뀝니다` : '금액(단가)은 받지 않습니다'}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>취소</Button>
          <Button loading={pending} pendingText="저장 중…" disabled={refreshing} onClick={save}>{editing ? '저장' : '등록'}</Button>
        </>
      )}
    >
      <form className="part-form" noValidate aria-busy={pending} onSubmit={(event) => { event.preventDefault(); save() }}>
        {notice && <ErrorNotice error={notice} />}
        <div className="part-form__grid">
          {textInput('partNo', true)}
          {textInput('name', true)}
          <FormField id="part-category" label="분류" required error={errorOf('category')}>
            <select value={values.category} onChange={change('category')}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </select>
          </FormField>
          {textInput('manufacturer')}
          {textInput('spec')}
          {textInput('location')}
          {textInput('supplierName')}
          <FormField id="part-unit" label="단위" required hint={editing ? '만든 뒤에는 바꿀 수 없습니다.' : '개수는 정수, 용량은 소수 둘째 자리까지 셉니다.'} error={errorOf('unit')}>
            <select value={values.unit} onChange={change('unit')} disabled={editing}>
              {UNIT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </FormField>
          {!editing && (
            <FormField id="part-initialQuantity" label="최초 재고" required error={errorOf('initialQuantity')}>
              <input inputMode="decimal" autoComplete="off" value={values.initialQuantity} onChange={change('initialQuantity')} onBlur={blur('initialQuantity')} />
            </FormField>
          )}
          <FormField id="part-safetyQuantity" label="안전재고" required hint="현재고가 이 수량 이하이면 「부족」으로 표시됩니다." error={errorOf('safetyQuantity')}>
            <input inputMode="decimal" autoComplete="off" value={values.safetyQuantity} onChange={change('safetyQuantity')} onBlur={blur('safetyQuantity')} />
          </FormField>
        </div>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  )
}
