import { useId, useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { saveBusinessHours } from '../api'
import {
  HALF_HOURS, PROFILE_TEXT as T, WEEKDAY_LABEL, blankWeekdays, conflictLine, hoursErrors, parseHoursField,
} from '../shopProfileFlow'
import './shop.css'

// 요일별 운영시간·정기 휴무·휴게 (P2-E1 69·70). 30분 단위 시각 고르기, 자정 넘김 없음, 휴무·휴게 「없음」은 명시 값.
// - 저장 응답(70)이 최신 값 — 충돌 예약(오늘 이후 「예약」 상태 중 새 기준에 걸린 것)은 목록으로 안내만 하고 예약은 바꾸지 않는다.
// - 400 fieldErrors(`weekdays[0].closeTime`)는 그 요일·칸에, 409는 입력값을 둔 채 「다시 불러오기」.
// - 운영시간이 아직 없으면(최초) 빈 칸으로 시작 — 값을 지어 저장하지 않는다(사장이 고르고 저장).
// - 값과 version은 한 쌍(FE1-1과 같은 처리): 편집기가 요일 값을 받은 시점의 version을 보낸다. 임시 휴무 뒤 배경 재조회로 hours prop의
//   version이 바뀌어도(다른 탭·기기의 70 저장) 그 version으로 옛 요일 값을 덮어쓰지 않는다 — 서버 409, 화면은 미리 안내.
// - 저장 중에는 요일 칸을 잠근다(FE1-6).
// props: hours(69), onSaved(70 응답), onReload()

function cellError(errors, weekday, key) {
  return errors?.[weekday]?.[key]
}

export default function BusinessHoursEditor({ hours, onSaved, onReload }) {
  const idPrefix = useId()
  const [days, setDays] = useState(() => (hours.configured ? hours.weekdays : blankWeekdays()))
  const [baseVersion, setBaseVersion] = useState(hours.version)
  const [shown, setShown] = useState(false)
  const [serverErrors, setServerErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)
  const [failure, setFailure] = useState(null)
  const [conflicts, setConflicts] = useState(null)

  const clientErrors = hoursErrors(days)
  const changedElsewhere = hours.version > baseVersion // version은 늘기만 한다(늦은 옛 응답은 변경 아님)
  const errorOf = (weekday, key) => serverErrors[weekday]?.[key] ?? (shown ? cellError(clientErrors, weekday, key) : undefined)

  function update(weekday, patch) {
    setDays((list) => list.map((d) => (d.weekday === weekday ? { ...d, ...patch } : d)))
    setServerErrors((e) => ({ ...e, [weekday]: undefined }))
    setNotice(null)
  }

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    setShown(true)
    if (Object.keys(clientErrors).length > 0) return
    setSaving(true)
    setFailure(null)
    try {
      const saved = await saveBusinessHours({ weekdays: days, version: baseVersion })
      setBaseVersion(saved.version)
      setConflicts({ items: saved.conflicts, count: saved.conflictCount })
      setNotice({ tone: 'ok', text: T.saved })
      onSaved(saved)
    } catch (error) {
      if (error?.code === 'CONCURRENT_MODIFICATION') setNotice({ tone: 'warn', text: T.conflictReload, reload: true })
      else if (error?.code === 'INVALID_INPUT' && error.fieldErrors?.length) {
        const mapped = {}
        for (const f of error.fieldErrors) {
          const parsed = parseHoursField(f.field)
          if (parsed) mapped[parsed[0]] = { ...mapped[parsed[0]], [parsed[1]]: f.reason }
        }
        setServerErrors(mapped)
        if (Object.keys(mapped).length === 0) setFailure(error)
      } else setFailure(error)
    } finally {
      setSaving(false)
    }
  }

  const timeSelect = (day, key, label, disabled) => (
    <label className="shop-hours__time">
      <span className="visually-hidden">{`${WEEKDAY_LABEL[day.weekday]}요일 ${label}`}</span>
      <select
        value={day[key] ?? ''}
        disabled={disabled}
        aria-invalid={errorOf(day.weekday, key) ? 'true' : undefined}
        aria-describedby={errorOf(day.weekday, key) ? `${idPrefix}-${day.weekday}-err` : undefined}
        onChange={(e) => update(day.weekday, { [key]: e.target.value || null })}
      >
        <option value="">--:--</option>
        {HALF_HOURS.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
    </label>
  )

  return (
    <form className="shop-form" aria-label={T.hoursTitle} noValidate onSubmit={submit}>
      {!hours.configured && <p className="shop-notice shop-notice--warn" role="status">운영시간이 아직 없습니다. 요일마다 영업시간 또는 휴무를 정해 주세요.</p>}
      {changedElsewhere && !notice?.reload && (
        <p className="shop-notice shop-notice--warn" role="status">
          {T.hoursChangedElsewhere}
          <Button variant="secondary" size="sm" disabled={saving} onClick={onReload}>{T.reload}</Button>
        </p>
      )}
      <fieldset className="shop-form__lock" disabled={saving}>
        <table className="shop-hours">
          <caption className="visually-hidden">요일별 운영시간</caption>
          <thead>
            <tr><th scope="col">요일</th><th scope="col">휴무</th><th scope="col">영업시간</th><th scope="col">휴게시간</th></tr>
          </thead>
          <tbody>
            {days.map((day) => {
              const noBreak = day.breakStart === null && day.breakEnd === null
              const message = ['openTime', 'closeTime', 'breakStart', 'breakEnd'].map((k) => errorOf(day.weekday, k)).find(Boolean)
              return (
                <tr key={day.weekday} className={day.closed ? 'is-closed' : undefined}>
                  <th scope="row">{WEEKDAY_LABEL[day.weekday]}</th>
                  <td>
                    <label className="shop-check">
                      <input type="checkbox" checked={day.closed}
                        onChange={(e) => update(day.weekday, e.target.checked
                          ? { closed: true, openTime: null, closeTime: null, breakStart: null, breakEnd: null }
                          : { closed: false })} />
                      <span className="visually-hidden">{`${WEEKDAY_LABEL[day.weekday]}요일 `}</span>{T.closed}
                    </label>
                  </td>
                  <td data-label="영업시간">
                    {day.closed ? <span className="shop-muted">{T.closed}</span> : (
                      <span className="shop-hours__range">{timeSelect(day, 'openTime', '시작', false)} ~ {timeSelect(day, 'closeTime', '종료', false)}</span>
                    )}
                  </td>
                  <td data-label="휴게시간">
                    {day.closed ? <span className="shop-muted">—</span> : (
                      <span className="shop-hours__range">
                        <label className="shop-check">
                          <input type="checkbox" checked={noBreak}
                            onChange={(e) => update(day.weekday, e.target.checked ? { breakStart: null, breakEnd: null } : { breakStart: '12:00', breakEnd: '13:00' })} />
                          <span className="visually-hidden">{`${WEEKDAY_LABEL[day.weekday]}요일 `}</span>{T.noBreak}
                        </label>
                        {!noBreak && <>{timeSelect(day, 'breakStart', '휴게 시작', false)} ~ {timeSelect(day, 'breakEnd', '휴게 종료', false)}</>}
                      </span>
                    )}
                    {message && <p id={`${idPrefix}-${day.weekday}-err`} className="form-field__error">{message}</p>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </fieldset>
      {notice && (
        <p className={`shop-notice shop-notice--${notice.tone}`} role="status">
          {notice.text}
          {notice.reload && <Button variant="secondary" size="sm" onClick={() => { setNotice(null); onReload() }}>{T.reload}</Button>}
        </p>
      )}
      {failure && <ErrorNotice error={failure} />}
      <div className="shop-form__actions"><Button type="submit" loading={saving}>{T.save}</Button></div>
      {conflicts && conflicts.count > 0 && <ConflictList conflicts={conflicts} />}
    </form>
  )
}

/** 저장 뒤 새 기준에 걸린 예약 — 안내만(자동 취소·변경 없음). 70·71이 같이 쓴다 */
export function ConflictList({ conflicts }) {
  return (
    <section className="shop-conflicts" aria-label={T.conflictsTitle}>
      <h3>{`${T.conflictsTitle} ${conflicts.count}건`}</h3>
      <p className="shop-hint">{T.conflictsNote}</p>
      <ul>
        {conflicts.items.map((c) => {
          const line = conflictLine(c)
          return (
            <li key={c.reservationId}>
              <span>{line.when}</span>
              <span className="shop-muted">{line.detail}</span>
            </li>
          )
        })}
      </ul>
      {conflicts.count > conflicts.items.length && <p className="shop-hint">{`그 밖에 ${conflicts.count - conflicts.items.length}건은 예약 현황에서 확인해 주세요.`}</p>}
    </section>
  )
}
