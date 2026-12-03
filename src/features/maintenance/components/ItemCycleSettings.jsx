import { useEffect, useRef, useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { createItem, updateItem } from '../api'
import { useServiceItems } from '../useServiceItems'
import {
  EMPTY_NEW_ITEM, ITEM_LIMIT, NEW_ITEM_TEXT, cycleFieldError, draftOf, itemCreateBody, itemUpdateBody, newItemFieldError,
} from '../itemCycleForm'
import './ItemCycleSettings.css'

// S-09 「항목 기준표」 탭 (P1, 사장, 09 S-09, 04 F-ITEM-01, 08 13·27, chagok-frontend#115).
// - 항목(13, sortOrder 순)마다 사용 켜기·끄기, 주기 개월·km.
// - (P1-보완 03-4, chagok-docs#316) 표 아래 「항목 추가」: 이름·개월·km → 56. 성공하면 13을 다시 불러 맨 뒤에 보인다.
//   409(같은 이름)는 이름 칸에 「이미 있는 항목 이름입니다.」, 400 fieldErrors는 그 칸에, 그 밖은 안내. 실패해도 입력은 그대로(POL-121).
//   항목이 이미 12개면 미리 알리고 [추가]를 막는다(막는 것은 서버). 지우기·이름 바꾸기는 없다(⑦⑧).
// - 줄마다 [저장]: 서버 값과 다른 필드만 27로 보낸다. 바뀐 게 없거나 칸이 틀리면 비활성, 요청 중에도 비활성(POL-120).
// - 개월·km 칸 오류는 blur 때 보이고 보인 뒤에는 입력마다 다시 검사한다(S-01과 같은 방식). 실패해도 입력값은 그대로(POL-121).
// - 성공하면 27 응답(13의 항목 하나)으로 그 줄을 바꾼다. 바뀐 기준은 다음 상태 계산부터 서버가 반영한다(04 F-ITEM-01).
// - 조회 실패는 안내 + 사람이 누르는 다시 불러오기(POL-125). 정비사 토큰이면 27이 403 — 그 줄에 안내(막는 것은 서버).
export default function ItemCycleSettings() {
  const items = useServiceItems()
  const [saved, setSaved] = useState({}) // itemId → 27 응답 (13을 다시 부르지 않고 그 줄만 바꾼다)

  if (items.status === 'error' && !items.data) {
    return <ErrorNotice title="항목 기준표를 불러오지 못했습니다." error={items.error} onRetry={items.reload} retryLabel="다시 불러오기" />
  }
  if (!items.data) return <p className="item-cycle__loading" role="status">불러오는 중…</p>

  const rows = items.data.map((item) => saved[item.itemId] ?? item).sort((a, b) => a.sortOrder - b.sortOrder)
  return (
    <section className="item-cycle" aria-labelledby="item-cycle-title">
      <h2 id="item-cycle-title" className="item-cycle__title">항목 기준표</h2>
      <p className="item-cycle__desc">
        정비소에서 쓰는 항목과 점검 주기입니다. 바꾸면 재점검 대상·차량 상태 계산에 바로 반영됩니다. 끈 항목은 상태 계산과 기록 입력에서 빠집니다.
      </p>
      <ul className="item-cycle__list">
        {rows.map((item) => (
          <ItemCycleRow
            key={item.itemId}
            item={item}
            onSaved={(next) => setSaved((prev) => ({ ...prev, [next.itemId]: next }))}
          />
        ))}
      </ul>
      <NewItemForm full={items.data.length >= ITEM_LIMIT} onCreated={items.reload} />
    </section>
  )
}

const NEW_ITEM_FIELDS = ['name', 'cycleMonths', 'cycleKm']

/**
 * 「항목 추가」 (56). 성공하면 칸을 비우고 onCreated(13 다시 부르기).
 * 초점: 보내는 동안 [추가]가 잠겨 초점이 문서 맨 위로 빠지므로, 끝나면 되돌린다 — 성공은 「항목 이름」(다음 항목 바로 입력),
 * 오류는 틀린 첫 칸. 12개가 되어 칸이 잠기면 「항목 추가」 제목(안내 문구가 바로 아래)으로 옮긴다.
 */
function NewItemForm({ full, onCreated }) {
  const [draft, setDraft] = useState(EMPTY_NEW_ITEM)
  const [shown, setShown] = useState({})
  const [serverErrors, setServerErrors] = useState({})
  const [notice, setNotice] = useState(null)
  const [done, setDone] = useState(false)
  const [pending, setPending] = useState(false)
  const [focusTarget, setFocusTarget] = useState(null) // 보내기가 끝난 뒤 초점을 둘 칸(name·cycleMonths·cycleKm)
  const inputRefs = useRef({})
  const titleRef = useRef(null)
  const justAdded = useRef(false) // 이 화면에서 방금 추가했을 때만 상한 도달 초점 이동(처음부터 12개면 초점을 건드리지 않음)

  useEffect(() => {
    if (!focusTarget || pending) return
    const input = inputRefs.current[focusTarget]
    if (input && !input.disabled) input.focus()
    else titleRef.current?.focus()
    setFocusTarget(null)
  }, [focusTarget, pending])

  // 성공 뒤 다시 부른 13으로 12개가 되면 「항목 이름」이 잠겨 초점이 빠진다 → 제목으로
  useEffect(() => {
    if (!full || !justAdded.current) return
    justAdded.current = false
    if (document.activeElement === document.body || document.activeElement?.disabled) titleRef.current?.focus()
  }, [full])

  const body = itemCreateBody(draft)
  const errorOf = (field) => serverErrors[field] ?? (shown[field] ? newItemFieldError(field, draft) : undefined)
  const change = (field, value) => {
    justAdded.current = false // 다음 항목을 쓰기 시작하면 「방금 추가」 표시를 끈다(나중에 다른 경로로 12개가 돼도 초점을 옮기지 않게)
    setDraft((prev) => ({ ...prev, [field]: value }))
    setServerErrors((prev) => ({ ...prev, [field]: undefined }))
    setDone(false)
    setNotice(null)
  }

  const submit = (event) => {
    event.preventDefault()
    if (pending || full) return
    if (!body) {
      setShown({ name: true, cycleMonths: true, cycleKm: true }) // 누르면 틀린 칸을 모두 보인다
      setFocusTarget(NEW_ITEM_FIELDS.find((f) => newItemFieldError(f, draft)) ?? 'name')
      return
    }
    setPending(true)
    setNotice(null)
    justAdded.current = false
    createItem(body)
      .then(() => {
        setDraft(EMPTY_NEW_ITEM)
        setShown({})
        setDone(true)
        justAdded.current = true
        setFocusTarget('name')
        onCreated()
      })
      .catch((e) => {
        if (e?.code === 'CONFLICT') {
          setServerErrors({ name: NEW_ITEM_TEXT.DUPLICATE })
          setFocusTarget('name')
          return
        }
        const fieldErrors = {}
        for (const fe of e?.fieldErrors ?? []) if (NEW_ITEM_FIELDS.includes(fe.field)) fieldErrors[fe.field] = fe.reason
        setServerErrors(fieldErrors)
        setNotice(Object.keys(fieldErrors).length > 0 ? null : e)
        setFocusTarget(NEW_ITEM_FIELDS.find((f) => fieldErrors[f]) ?? 'name')
      })
      .finally(() => setPending(false))
  }

  const fields = [
    { field: 'name', label: NEW_ITEM_TEXT.NAME_LABEL, unit: null },
    { field: 'cycleMonths', label: '주기(개월)', unit: '개월' },
    { field: 'cycleKm', label: '주기(km)', unit: 'km' },
  ]
  return (
    <form className="item-cycle__add" aria-labelledby="item-cycle-add-title" onSubmit={submit} noValidate>
      <h3 id="item-cycle-add-title" className="item-cycle__add-title" tabIndex={-1} ref={titleRef}>{NEW_ITEM_TEXT.TITLE}</h3>
      <p className="item-cycle__desc">{NEW_ITEM_TEXT.DESC}</p>
      {full && <p className="item-cycle__add-full">{NEW_ITEM_TEXT.LIMIT}</p>}
      <div className="item-cycle__add-fields">
        {fields.map(({ field, label, unit }) => {
          const error = errorOf(field)
          const id = `item-new-${field}`
          return (
            <div key={field} className={`item-cycle__field${error ? ' is-error' : ''}`}>
              <label htmlFor={id}>{label}</label>
              <div className={`item-cycle__input${unit ? '' : ' item-cycle__input--text'}`}>
                <input
                  id={id}
                  ref={(el) => { inputRefs.current[field] = el }}
                  inputMode={unit ? 'numeric' : undefined}
                  maxLength={field === 'name' ? 40 : undefined}
                  autoComplete="off"
                  value={draft[field]}
                  disabled={full}
                  aria-invalid={error ? 'true' : undefined}
                  aria-describedby={error ? `${id}-error` : undefined}
                  onChange={(e) => change(field, e.target.value)}
                  onBlur={() => setShown((prev) => ({ ...prev, [field]: true }))}
                />
                {unit && <span aria-hidden="true">{unit}</span>}
              </div>
              {error && <p id={`${id}-error`} className="item-cycle__error">{error}</p>}
            </div>
          )
        })}
        <div className="item-cycle__actions">
          <Button type="submit" size="sm" loading={pending} pendingText={NEW_ITEM_TEXT.PENDING} disabled={full}>
            {NEW_ITEM_TEXT.SUBMIT}
          </Button>
          <span className="item-cycle__done" role="status">{done ? NEW_ITEM_TEXT.DONE : ''}</span>
        </div>
      </div>
      {notice && (
        <div className="item-cycle__notice">
          <ErrorNotice error={notice} />
        </div>
      )}
    </form>
  )
}

function ItemCycleRow({ item, onSaved }) {
  const [draft, setDraft] = useState(() => draftOf(item))
  const [shown, setShown] = useState({}) // blur 뒤 오류를 보일 칸
  const [serverErrors, setServerErrors] = useState({})
  const [notice, setNotice] = useState(null)
  const [done, setDone] = useState(false)
  const [pending, setPending] = useState(false)

  const body = itemUpdateBody(item, draft)
  const errorOf = (field) => serverErrors[field] ?? (shown[field] ? cycleFieldError(field, draft) : undefined)

  const change = (field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }))
    setServerErrors((prev) => ({ ...prev, [field]: undefined }))
    setDone(false)
    setNotice(null) // 고치기 시작하면 지난 저장 실패 안내(403 등)를 지운다 (#159 PM 리뷰)
  }

  const save = () => {
    if (!body || pending) return Promise.resolve()
    setPending(true)
    setNotice(null)
    return updateItem(item.itemId, body)
      .then((next) => {
        setDone(true)
        onSaved(next)
      })
      .catch((e) => {
        const fieldErrors = {}
        for (const fe of e?.fieldErrors ?? []) if (fe.field === 'cycleMonths' || fe.field === 'cycleKm') fieldErrors[fe.field] = fe.reason
        setServerErrors(fieldErrors)
        setNotice(Object.keys(fieldErrors).length > 0 ? null : e)
      })
      .finally(() => setPending(false))
  }

  const id = (field) => `item-${item.itemId}-${field}`
  return (
    <li className={`item-cycle__row${draft.active ? '' : ' is-off'}`}>
      <div className="item-cycle__name">
        <label className="item-cycle__switch">
          <input
            type="checkbox"
            role="switch"
            checked={draft.active}
            onChange={(e) => change('active', e.target.checked)}
            aria-describedby={`${id('state')}`}
          />
          <span className="item-cycle__label">{item.name}</span>
        </label>
        <span id={id('state')} className="item-cycle__state">{draft.active ? '사용' : '사용 안 함'}</span>
      </div>

      {['cycleMonths', 'cycleKm'].map((field) => {
        const error = errorOf(field)
        return (
          <div key={field} className={`item-cycle__field${error ? ' is-error' : ''}`}>
            <label htmlFor={id(field)}>{field === 'cycleMonths' ? '주기(개월)' : '주기(km)'}</label>
            <div className="item-cycle__input">
              <input
                id={id(field)}
                inputMode="numeric"
                autoComplete="off"
                value={draft[field]}
                aria-invalid={error ? 'true' : undefined}
                aria-describedby={error ? `${id(field)}-error` : undefined}
                onChange={(e) => change(field, e.target.value)}
                onBlur={() => setShown((prev) => ({ ...prev, [field]: true }))}
              />
              <span aria-hidden="true">{field === 'cycleMonths' ? '개월' : 'km'}</span>
            </div>
            {error && <p id={`${id(field)}-error`} className="item-cycle__error">{error}</p>}
          </div>
        )
      })}

      <div className="item-cycle__actions">
        <Button size="sm" onClick={save} loading={pending} pendingText="저장 중…" disabled={!body}>
          저장<span className="visually-hidden"> — {item.name}</span>
        </Button>
        {/* 알림 영역은 늘 두고 글자만 바꾼다 — 화면 읽기 프로그램이 새로 생긴 영역보다 바뀐 글자를 더 잘 읽는다 (#159 PM 리뷰) */}
        <span className="item-cycle__done" role="status">{done && !body ? '저장했습니다.' : ''}</span>
      </div>
      {notice && (
        <div className="item-cycle__notice">
          <ErrorNotice error={notice} />
        </div>
      )}
    </li>
  )
}
