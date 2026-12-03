import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { loadVehicleModelIndex } from '../vehicleModelData'
import { highlightRange, searchModels } from '../vehicleModelSearch'
import './vehicleModelInput.css'

// 차종 칸 + 추천 목록 (P1-보완 02-2 A, chagok-docs#317). 고객 등록(06)·차량 추가(08)·차량 정보 수정(23)이 같은 칸을 쓴다.
// - 칸은 늘 직접 입력할 수 있다. 추천은 고르는 것을 돕기만 하고, 고른 이름(원천 이름 그대로, 50자 이하)만 칸에 들어간다.
// - 검색은 제조사를 먼저 고르지 않는 한 칸(초성·된소리·오타·영문·한영 자판·제조사·연료 낱말까지, 규칙은 vehicleModelSearch).
// - 기본 모델(위키데이터 이름이 있을 때만)은 「세부 모델 n개 보기」로 펼친다. 처음 10개, [더 보기]로 10개씩.
// - 키보드: ↓↑ 이동, Enter 고르기(한글 조합 중에는 고르지 않음), Esc 목록만 닫기(모달은 그대로), Tab 목록 닫고 다음 칸.
// - 데이터는 칸에 처음 들어갈 때 불러온다. 실패하면 추천 없이 평범한 칸으로 쓴다(재시도는 다음에 칸에 들어갈 때).
// - 원천 글자는 React 글자로만 그린다(HTML로 넣지 않음). 추천 내용·검색어를 저장하지 않는다.
// props: FormField가 넘기는 id·aria-* 와 value, onChange(value), onBlur(), placeholder

const PAGE = 10
const DEBOUNCE_MS = 120

export default function VehicleModelInput({ value, onChange, onBlur, placeholder, ...inputProps }) {
  const listId = useId()
  const optionId = (i) => `${listId}-opt-${i}`
  const [index, setIndex] = useState(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [limit, setLimit] = useState(PAGE)
  const [expanded, setExpanded] = useState({}) // 기본 모델 번호 → 보이는 세부 모델 수
  const composing = useRef(false)
  const inputRef = useRef(null)

  function ensureLoaded() {
    if (index) return
    loadVehicleModelIndex().then((loaded) => {
      if (loaded) setIndex(loaded)
    })
  }

  // 입력이 잠깐 멈추면 검색한다(빠르게 칠 때 중간 결과로 깜빡이지 않게)
  useEffect(() => {
    const id = setTimeout(() => setQuery(value ?? ''), DEBOUNCE_MS)
    return () => clearTimeout(id)
  }, [value])

  const result = useMemo(() => (open && index && query.trim() ? searchModels(index, query, limit) : null), [open, index, query, limit])

  const rows = useMemo(() => {
    if (!result) return []
    const out = []
    for (const hit of result.hits) {
      const e = hit.entry
      out.push({ kind: e.type, entry: e })
      if (e.type === 'group' && e.count > 0) {
        const shown = expanded[e.index] ?? 0
        if (shown > 0) {
          const members = [...(index.members.get(e.index) ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
          members.slice(0, shown).forEach((m) => out.push({ kind: 'model', entry: m, child: true }))
          if (members.length > shown) out.push({ kind: 'moreMembers', entry: e, rest: members.length - shown })
        }
        out.push({ kind: 'toggle', entry: e, expanded: shown > 0 })
      }
    }
    if (result.total > result.hits.length) out.push({ kind: 'more', rest: result.total - result.hits.length })
    return out
  }, [result, expanded, index])

  const showList = open && result !== null

  // 펼친 세부 모델을 접는 등 목록이 짧아지면 선택 위치를 목록 안으로(사라진 번호에 남아 Enter가 폼 저장으로 새지 않게)
  const activeIndex = active >= rows.length ? rows.length - 1 : active

  // 키보드로 옮긴 항목이 보이도록(목록·모달 본문 스크롤). jsdom에는 scrollIntoView가 없을 수 있다
  useEffect(() => {
    if (!showList || activeIndex < 0) return
    document.getElementById(optionId(activeIndex))?.scrollIntoView?.({ block: 'nearest' })
  }, [activeIndex, showList]) // eslint-disable-line react-hooks/exhaustive-deps -- optionId는 listId에서 나와 바뀌지 않는다

  function close() {
    setOpen(false)
    setActive(-1)
  }

  function choose(row) {
    if (row.kind === 'group' || row.kind === 'model') {
      onChange(row.entry.name)
      close()
      inputRef.current?.focus()
    } else if (row.kind === 'toggle') {
      setExpanded((prev) => ({ ...prev, [row.entry.index]: row.expanded ? 0 : PAGE }))
    } else if (row.kind === 'moreMembers') {
      setExpanded((prev) => ({ ...prev, [row.entry.index]: (prev[row.entry.index] ?? 0) + PAGE }))
    } else if (row.kind === 'more') {
      setLimit((l) => l + PAGE)
    }
  }

  function onKeyDown(event) {
    const imeBusy = composing.current || event.nativeEvent.isComposing || event.keyCode === 229
    if (event.key === 'ArrowDown') {
      if (!showList || rows.length === 0) {
        setOpen(true)
        return
      }
      event.preventDefault()
      setActive(Math.min(activeIndex + 1, rows.length - 1))
    } else if (event.key === 'ArrowUp') {
      if (!showList) return
      event.preventDefault()
      setActive(Math.max(activeIndex - 1, 0))
    } else if (event.key === 'Enter') {
      if (imeBusy || !showList || activeIndex < 0) return // 목록에서 고른 것이 없으면 폼의 Enter(저장)는 그대로
      event.preventDefault()
      choose(rows[activeIndex])
    } else if (event.key === 'Escape') {
      if (imeBusy || !showList) return
      event.preventDefault()
      event.stopPropagation() // 목록만 닫고 모달은 닫지 않는다
      close()
    } else if (event.key === 'Tab') {
      close()
    }
  }

  const activeRow = showList && activeIndex >= 0 ? rows[activeIndex] : null
  const status = !showList ? '' : result.total === 0 ? '일치하는 차종이 없습니다. 입력한 그대로 저장할 수 있습니다.' : `차종 추천 ${result.total}개`

  return (
    <div className="vm-combo" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && close()}>
      <input
        {...inputProps}
        ref={inputRef}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList && rows.length > 0}
        aria-controls={listId}
        aria-activedescendant={activeRow ? optionId(activeIndex) : undefined}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onFocus={ensureLoaded}
        onChange={(event) => {
          onChange(event.target.value)
          setOpen(true)
          setActive(-1)
          setLimit(PAGE)
          setExpanded({})
        }}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        onCompositionStart={() => (composing.current = true)}
        onCompositionEnd={() => (composing.current = false)}
      />
      {value ? (
        <button
          type="button"
          className="vm-combo__clear"
          aria-label="차종 지우기"
          onClick={() => {
            onChange('')
            close()
            inputRef.current?.focus()
          }}
        >
          <span aria-hidden="true">×</span>
        </button>
      ) : null}
      <span className="vm-combo__status" role="status" aria-live="polite">
        {status}
      </span>
      {showList && (
        // 목록을 누르는 동안 칸의 초점을 잃지 않게(onMouseDown 기본 동작 막기) — 터치·마우스 모두 onClick으로 고른다
        <div className="vm-combo__popup" onMouseDown={(event) => event.preventDefault()}>
          {rows.length > 0 ? (
            <ul className="vm-combo__list" role="listbox" id={listId} aria-label="차종 추천">
              {rows.map((row, i) => (
                <li
                  key={rowKey(row, i)}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === activeIndex}
                  className={`vm-combo__option vm-combo__option--${row.kind}${row.child ? ' vm-combo__option--child' : ''}${i === activeIndex ? ' is-active' : ''}`}
                  onClick={() => choose(row)}
                  onMouseEnter={() => setActive(i)}
                >
                  <RowContent row={row} query={query} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="vm-combo__empty">일치하는 차종이 없습니다. 입력한 그대로 저장할 수 있습니다.</p>
          )}
          <p className="vm-combo__source">
            차종 자료: 한국에너지공단·제주특별자치도(공공데이터포털, 이용허락범위 제한 없음), 위키데이터(CC0). 고른 이름은 참고용이며 실제 차량과 다를 수 있습니다.
          </p>
        </div>
      )}
    </div>
  )
}

function rowKey(row, i) {
  if (row.kind === 'group' || row.kind === 'model') return `${row.kind}-${row.entry.index}-${row.child ? 'c' : 't'}`
  return `${row.kind}-${row.entry?.index ?? ''}-${i}`
}

function RowContent({ row, query }) {
  if (row.kind === 'toggle') return <span className="vm-combo__action">{row.expanded ? '세부 모델 접기' : `세부 모델 ${row.entry.count}개 보기`}</span>
  if (row.kind === 'moreMembers') return <span className="vm-combo__action">세부 모델 더 보기 ({row.rest}개 남음)</span>
  if (row.kind === 'more') return <span className="vm-combo__action">결과 더 보기 ({row.rest}개 남음)</span>
  const e = row.entry
  const meta = [e.maker, ...e.fuels, e.type === 'group' ? '기본 모델' : null].filter(Boolean).join(' · ')
  return (
    <>
      <span className="vm-combo__name">
        <Highlighted text={e.name} query={query} />
      </span>
      {meta && <span className="vm-combo__meta">{meta}</span>}
    </>
  )
}

function Highlighted({ text, query }) {
  const range = highlightRange(text, query)
  if (!range) return text
  return (
    <>
      {text.slice(0, range[0])}
      <mark>{text.slice(range[0], range[1])}</mark>
      {text.slice(range[1])}
    </>
  )
}
