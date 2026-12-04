import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { WEEKDAYS, addDays, formatMonthLabel, isValidDate, monthGrid, monthStart, shiftMonth } from '@/shared/lib/date'
import { validateRange } from '@/shared/lib/dateRange'
import './DateRangePopover.css'

// 기간 선택 팝업 (P2-E6, chagok-frontend#225). 고객 집계 「직접 선택」이 쓰고, 운영 분석 직접 선택(P2-E2)도 가져다 쓴다.
// - 독립 레이어: body에 Portal로 띄우고 연 버튼(anchorRef) 아래에 고정 위치로 둔다. 쓰는 카드 안에는 아무것도 넣지 않아
//   팝업이 열려도 카드 높이·위치가 바뀌지 않는다. 화면 밖으로 나가면 좌우를 맞추고, 아래가 모자라면 위로 펼친다.
// - 임시 값: 빠른 선택·입력·달력은 팝업 안의 draft만 바꾼다. [적용하기]에서만 onApply({ from, to })를 부른다.
//   [취소]·닫기(×)·Esc·바깥 누름은 onClose()만 — draft는 버려지고 쓰는 쪽의 기간·결과는 그대로다.
// - 달력: 두 달(좁은 화면은 한 달), ‹ › 로 한 달씩. 첫 클릭은 시작일, 다음 클릭은 종료일(시작일보다 앞을 누르면 시작일을 다시 잡음).
//   시작~종료 사이 강조, 오늘 표시. 날짜에서 ←→(하루)·↑↓(한 주), 보이는 달(좁으면 한 달)을 넘으면 그 달로 옮긴다.
// - 검증: 시작·종료 필수, 시작일이 종료일보다 늦으면 적용하지 않고 시작일 칸 아래 안내(08 15·30·42와 같은 칸, validate로 바꿀 수 있음).
// - 초점: 열리면 첫 빠른 선택(없으면 시작일 칸)에, Tab은 팝업 안에서만 돈다(그래서 aria-modal="true"), 닫히면 연 버튼으로 돌아간다.
//   패널 자체도 초점을 받을 수 있어(tabIndex -1) 팝업 안 빈 곳을 눌러도 Esc·Tab이 동작한다.
// - 달력 범위: 08 0.1 기간 날짜 범위의 달(1000-01 ~ 9999-12) 안에서만 넘긴다. 끝 달에서 ‹ › 는 aria-disabled.
// 날짜는 서울 날짜 문자열 "YYYY-MM-DD"만 다룬다(08 0.1).
// props: value({from,to} 지금 적용된 기간), today, anchorRef, presets([{ key, label, range:{from,to} }]), validate(from,to)→{from?,to?},
//        onApply({from,to}), onClose(), title(기본 「기간 선택」)
// 사용: {open && <DateRangePopover value={period} today={today} anchorRef={btnRef} presets={…} onApply={…} onClose={…} />}

const MARGIN = 8
const ARROWS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
/** 이 너비 이하에서는 달력을 한 달만 보인다(CSS @media와 같은 값) */
const NARROW = '(max-width: 640px)'
const visibleMonthCount = () => (typeof window !== 'undefined' && window.matchMedia?.(NARROW).matches ? 1 : 2)
const FOCUSABLE = 'button:not([disabled]):not([tabindex="-1"]), input:not([disabled])'
/** 달력으로 갈 수 있는 첫 달·끝 달(08 0.1 기간 날짜 범위의 달). 왼쪽 달을 이 안에 두어 둘째 달이 10000년이 되지 않게 한다(#228 리뷰) */
const FIRST_MONTH = '1000-01-01'
const LAST_MONTH = '9999-12-01'
const monthIndex = (date) => {
  const [y, m] = date.split('-').map(Number)
  return y * 12 + m
}
/** 왼쪽 달(1일)을 FIRST_MONTH ~ (보이는 달 수를 뺀) LAST_MONTH 안으로. 문자열 비교는 10000년에서 틀리므로 달 번호로 비교한다 */
function clampView(month, visible) {
  const last = shiftMonth(LAST_MONTH, 1 - visible)
  if (monthIndex(month) < monthIndex(FIRST_MONTH)) return FIRST_MONTH
  if (monthIndex(month) > monthIndex(last)) return last
  return month
}

/** 연 버튼 아래, 화면 좌우 안쪽으로. 아래 공간이 모자라면 위로, 위도 모자라면 화면 안쪽 끝에 맞춘다 */
function place(anchor, width, height) {
  const rect = anchor.getBoundingClientRect()
  const maxLeft = Math.max(MARGIN, window.innerWidth - width - MARGIN)
  const left = Math.min(Math.max(rect.right - width, MARGIN), maxLeft) // 오른쪽 끝을 버튼 오른쪽에 맞춘다(카드 오른쪽 위 버튼)
  const below = rect.bottom + 6
  const above = rect.top - 6 - height
  const maxTop = Math.max(MARGIN, window.innerHeight - height - MARGIN)
  let top = below
  if (below + height > window.innerHeight - MARGIN) top = above >= MARGIN ? above : Math.min(below, maxTop)
  return { top, left }
}

const dateText = (d) => (isValidDate(d) ? `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일` : '')

export default function DateRangePopover({ value, today, anchorRef, presets = [], validate = validateRange, onApply, onClose, title = '기간 선택' }) {
  const titleId = useId()
  const errorId = useId()
  const [draft, setDraft] = useState({ from: value.from, to: value.to })
  const [picking, setPicking] = useState('start') // 달력 다음 클릭이 시작일인지 종료일인지
  const [rawView, setRawView] = useState(() => monthStart(isValidDate(value.from) ? value.from : today)) // 왼쪽 달의 1일
  const [focusDate, setFocusDate] = useState(isValidDate(value.from) ? value.from : today)
  const [errors, setErrors] = useState({})
  const [position, setPosition] = useState(null)
  const panelRef = useRef(null)
  const moveFocusRef = useRef(false)
  const [visible, setVisible] = useState(visibleMonthCount) // 보이는 달 수(좁으면 1) — 화살표 이동·Tab 들어올 날짜가 숨긴 달에 가지 않게
  const view = clampView(rawView, visible)
  const setView = (month) => setRawView(clampView(month, visible))
  const months = [view, shiftMonth(view, 1)]
  const atFirst = view === FIRST_MONTH
  const atLast = view === clampView(LAST_MONTH, visible)

  useEffect(() => {
    const query = window.matchMedia?.(NARROW)
    if (!query) return undefined
    const update = () => setVisible(query.matches ? 1 : 2)
    query.addEventListener?.('change', update)
    return () => query.removeEventListener?.('change', update)
  }, [])

  useLayoutEffect(() => {
    const anchor = anchorRef.current
    if (!anchor) return undefined
    const update = () => setPosition(place(anchor, panelRef.current?.offsetWidth ?? 0, panelRef.current?.offsetHeight ?? 0))
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [anchorRef])

  // 처음 초점: 첫 빠른 선택, 없으면 시작일 칸. 위치가 정해져 보이게 된 뒤에 준다(숨긴 동안에는 초점이 안 걸림)
  const focusedRef = useRef(false)
  const placed = position !== null
  useEffect(() => {
    if (!placed || focusedRef.current) return
    focusedRef.current = true
    const first = panelRef.current?.querySelector('[data-initial-focus]') ?? panelRef.current?.querySelector('input')
    first?.focus({ preventScroll: true })
  }, [placed])

  useEffect(() => {
    if (!moveFocusRef.current) return
    moveFocusRef.current = false
    panelRef.current?.querySelector(`[data-date="${focusDate}"]`)?.focus({ preventScroll: true })
  }, [focusDate, view])

  /** 닫기: 임시 값은 버린다. 초점은 연 버튼으로 */
  function close() {
    onClose()
    anchorRef.current?.focus({ preventScroll: true })
  }

  // 바깥을 누르면 닫는다(연 버튼은 자기 클릭으로 여닫으므로 제외). 쓰는 쪽이 onClose를 인라인으로 줘도 렌더마다 리스너를 다시 붙이지 않게 ref로 읽는다
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    function handleDown(event) {
      if (panelRef.current?.contains(event.target) || anchorRef.current?.contains(event.target)) return
      onCloseRef.current() // 초점은 사람이 누른 곳에 둔다
    }
    document.addEventListener('mousedown', handleDown)
    return () => document.removeEventListener('mousedown', handleDown)
  }, [anchorRef])

  function setRange(next, { show = true } = {}) {
    setDraft(next)
    setErrors({})
    if (show && isValidDate(next.from)) {
      setView(monthStart(next.from))
      setFocusDate(next.from)
    }
  }

  function choosePreset(range) {
    setRange({ from: range.from, to: range.to })
    setPicking('start')
  }

  function pickDay(day) {
    setErrors({})
    setFocusDate(day)
    if (picking === 'start' || !isValidDate(draft.from) || day < draft.from) {
      setDraft({ from: day, to: '' })
      setPicking('end')
      return
    }
    setDraft({ from: draft.from, to: day })
    setPicking('start')
  }

  const edit = (field) => (event) => {
    const next = { ...draft, [field]: event.target.value }
    setDraft(next)
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
    if (field === 'from' && isValidDate(next.from)) setView(monthStart(next.from))
    setPicking('start')
  }

  function apply() {
    const next = validate(draft.from, draft.to)
    setErrors(next)
    if (Object.keys(next).some((k) => next[k])) return
    onApply({ from: draft.from, to: draft.to })
    anchorRef.current?.focus({ preventScroll: true })
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      close()
      return
    }
    if (event.key === 'Tab') {
      // 팝업 안에서만 돈다
      // 좁은 화면에서 숨긴 두 번째 달·숨긴 › 는 건너뛴다(배치 정보가 없는 환경이면 전부)
      const all = Array.from(panelRef.current?.querySelectorAll(FOCUSABLE) ?? [])
      const shown = all.filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
      const list = shown.length > 0 ? shown : all
      if (list.length === 0) return
      const first = list[0]
      const last = list[list.length - 1]
      if (document.activeElement === panelRef.current) {
        // 팝업 안 빈 곳을 눌러 초점이 패널 자체에 있으면 첫·끝 칸으로(#228 리뷰)
        event.preventDefault()
        if (event.shiftKey) last.focus()
        else first.focus()
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
      return
    }
    const step = ARROWS[event.key]
    const from = event.target instanceof HTMLElement ? event.target.dataset.date : undefined
    if (step === undefined || !from) return
    event.preventDefault()
    const next = addDays(from, step)
    if (!isValidDate(next) || next < FIRST_MONTH) return // 달력 끝(1000-01-01 앞·9999-12-31 뒤)에서는 멈춘다
    moveFocusRef.current = true
    setFocusDate(next)
    if (next < view) setView(monthStart(next))
    else if (next >= shiftMonth(view, visible)) setView(shiftMonth(monthStart(next), 1 - visible))
  }

  const complete = isValidDate(draft.from) && isValidDate(draft.to) && draft.from <= draft.to
  const activePreset = presets.find((p) => p.range.from === draft.from && p.range.to === draft.to)?.key
  const rovingDate = months.slice(0, visible).some((m) => focusDate.slice(0, 7) === m.slice(0, 7)) ? focusDate : view

  return createPortal(
    <div
      ref={panelRef}
      className="range-pop"
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      aria-labelledby={titleId}
      style={position ? { top: position.top, left: position.left } : { visibility: 'hidden' }}
      onKeyDown={handleKeyDown}
    >
      <div className="range-pop__head">
        <h2 id={titleId} className="range-pop__title">{title}</h2>
        <button type="button" className="range-pop__close" aria-label="닫기" onClick={close}>×</button>
      </div>

      <div className="range-pop__main">
        {presets.length > 0 && (
          <div className="range-pop__presets" role="group" aria-label="빠른 선택">
            {presets.map((p, i) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={activePreset === p.key}
                data-initial-focus={i === 0 ? '' : undefined}
                onClick={() => choosePreset(p.range)}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        <div className="range-pop__content">
          <div className="range-pop__inputs">
            <label className="range-pop__field">
              <span>시작일</span>
              <input
                type="date"
                value={draft.from}
                aria-invalid={errors.from ? true : undefined}
                aria-describedby={errors.from ? `${errorId}-from` : undefined}
                onChange={edit('from')}
              />
              {errors.from && <span id={`${errorId}-from`} className="range-pop__error" role="alert">{errors.from}</span>}
            </label>
            <span className="range-pop__tilde" aria-hidden="true">~</span>
            <label className="range-pop__field">
              <span>종료일</span>
              <input
                type="date"
                value={draft.to}
                aria-invalid={errors.to ? true : undefined}
                aria-describedby={errors.to ? `${errorId}-to` : undefined}
                onChange={edit('to')}
              />
              {errors.to && <span id={`${errorId}-to`} className="range-pop__error" role="alert">{errors.to}</span>}
            </label>
          </div>

          <div className="range-pop__months">
            {months.map((month, index) => {
              const { days } = monthGrid(month)
              return (
                <div key={month} className={`range-pop__month${index === 1 ? ' range-pop__month--second' : ''}`}>
                  <div className="range-pop__month-head">
                    {index === 0 ? (
                      <button type="button" className="range-pop__nav" aria-label="이전 달 보기" aria-disabled={atFirst || undefined} onClick={() => { if (!atFirst) setView(shiftMonth(view, -1)) }}>‹</button>
                    ) : <span className="range-pop__nav-space" aria-hidden="true" />}
                    <strong aria-live={index === 0 ? 'polite' : undefined}>{formatMonthLabel(month)}</strong>
                    <button
                      type="button"
                      className={`range-pop__nav${index === 0 ? ' range-pop__nav--narrow' : ''}`}
                      aria-label="다음 달 보기"
                      aria-disabled={atLast || undefined}
                      onClick={() => { if (!atLast) setView(shiftMonth(view, 1)) }}
                    >›</button>
                  </div>
                  <div className="range-pop__weekdays" aria-hidden="true">
                    {WEEKDAYS.map((w) => <span key={w}>{w}</span>)}
                  </div>
                  <div className="range-pop__grid" role="group" aria-label={`${formatMonthLabel(month)} 날짜`}>
                    {days.map((day) => {
                      if (day.slice(0, 7) !== month.slice(0, 7)) return <span key={day} className="range-pop__blank" />
                      const isStart = day === draft.from
                      const isEnd = day === draft.to
                      const inRange = complete && day > draft.from && day < draft.to
                      const classes = ['range-pop__day']
                      if (day === today) classes.push('is-today')
                      if (isStart || isEnd) classes.push('is-edge')
                      if (isStart && complete && draft.from !== draft.to) classes.push('is-start')
                      if (isEnd && complete && draft.from !== draft.to) classes.push('is-end')
                      if (inRange) classes.push('is-in-range')
                      const name = [`${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`]
                      if (day === today) name.push('오늘')
                      if (isStart) name.push('시작일')
                      if (isEnd) name.push('종료일')
                      return (
                        <button
                          key={day}
                          type="button"
                          className={classes.join(' ')}
                          data-date={day}
                          tabIndex={day === rovingDate ? 0 : -1}
                          aria-pressed={isStart || isEnd || inRange}
                          aria-label={name.join(', ')}
                          onClick={() => pickDay(day)}
                        >
                          {Number(day.slice(8, 10))}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className="range-pop__foot">
        <p className="range-pop__summary" aria-live="polite">
          {isValidDate(draft.from) ? `${dateText(draft.from)} ~ ${isValidDate(draft.to) ? dateText(draft.to) : '종료일 선택'}` : '시작일을 고르세요'}
        </p>
        <div className="range-pop__actions">
          <button type="button" className="range-pop__btn" onClick={close}>취소</button>
          <button type="button" className="range-pop__btn range-pop__btn--primary" onClick={apply}>적용하기</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
