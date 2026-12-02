import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { updateItem } from '../api'
import { useServiceItems } from '../useServiceItems'
import { cycleFieldError, draftOf, itemUpdateBody } from '../itemCycleForm'
import './ItemCycleSettings.css'

// S-09 「항목 기준표」 탭 (P1, 사장, 09 S-09, 04 F-ITEM-01, 08 13·27, chagok-frontend#115).
// - 6개 항목(13, sortOrder 순)마다 사용 켜기·끄기, 주기 개월·km. 새 항목 추가는 없다(P2, D-59).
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
    </section>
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
