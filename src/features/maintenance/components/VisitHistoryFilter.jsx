import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import { HISTORY_FILTER_TEXT, historyFilterItems, validateHistoryFilter } from '../maintenanceFlow'

// P1-보완 03-2 공통 「정비 이력」 대화상자의 필터 (chagok-docs#317): 항목·기간(방문일). 홈 「고객 집계」의 직접 선택과 같은 방식 —
// 입력하는 동안은 부르지 않고 [조회]를 눌러야 적용한다(onApply). 거르기·건수는 서버(08 11)가 한다(화면에서 거르지 않음).
// - 항목 선택지는 08 13 전체(끈 항목은 「사용 안 함」 표시 — 지난 이력에는 남아 있음), 정렬 순서대로. 불러오지 못하면 「전체 항목」만.
// - 시작일 > 종료일이면 요청하지 않고 시작일 칸에 서버와 같은 문구(400 INVALID_INPUT from).
// - [필터 초기화]는 대화상자의 결과 줄에 둔다(필터 칸이 늘 한 줄을 유지하게). 초기화하면 대화상자가 이 칸을 다시 그려 입력을 비운다.
// - 입력값은 실패해도 지우지 않는다(POL-121).
// props: items(08 13 data 또는 null), applied({ itemId?, from?, to? } — 처음 칸 값), onApply(filter)
export default function VisitHistoryFilter({ items, applied, onApply }) {
  const [draft, setDraft] = useState(() => ({
    itemId: applied.itemId == null ? '' : String(applied.itemId),
    from: applied.from ?? '',
    to: applied.to ?? '',
  }))
  const [errors, setErrors] = useState({})
  const options = historyFilterItems(items)

  function submit(event) {
    event.preventDefault()
    const next = validateHistoryFilter(draft)
    setErrors(next)
    if (Object.keys(next).length > 0) return
    onApply({
      ...(draft.itemId ? { itemId: Number(draft.itemId) } : {}),
      ...(draft.from ? { from: draft.from } : {}),
      ...(draft.to ? { to: draft.to } : {}),
    })
  }

  const edit = (field) => (event) => {
    const value = event.target.value
    setDraft((d) => ({ ...d, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  return (
    <form className="history-filter" onSubmit={submit} noValidate aria-label={HISTORY_FILTER_TEXT.LABEL}>
      <FormField label={HISTORY_FILTER_TEXT.ITEM}>
        <select value={draft.itemId} onChange={edit('itemId')}>
          <option value="">{HISTORY_FILTER_TEXT.ALL_ITEMS}</option>
          {options.map((o) => (
            <option key={o.itemId} value={String(o.itemId)}>
              {o.label}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label={HISTORY_FILTER_TEXT.FROM} error={errors.from}>
        <input type="date" value={draft.from} onChange={edit('from')} />
      </FormField>
      <FormField label={HISTORY_FILTER_TEXT.TO} error={errors.to}>
        <input type="date" value={draft.to} onChange={edit('to')} />
      </FormField>
      <div className="history-filter__actions">
        <Button type="submit" variant="secondary" size="sm">
          {HISTORY_FILTER_TEXT.APPLY}
        </Button>
      </div>
    </form>
  )
}
