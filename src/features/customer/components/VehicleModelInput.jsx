import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react'
import { frequentShopModels, loadShopVehicleModels, matchShopModels, recentShopModels } from '../shopVehicleModels'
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
// - (08 61) 우리 정비소 등록 차종: 빈 칸에 들어가면 「최근 등록한 모델」·「자주 등록한 모델」, 입력 중에는 「우리 정비소 등록 모델」을
//   공공데이터 결과 위에 구분해 보인다. 값은 세션 메모리에만(shopVehicleModels). 못 받으면 이 영역만 없다.
// props: FormField가 넘기는 id·aria-* 와 value, onChange(value), onBlur(), placeholder

const PAGE = 10
const DEBOUNCE_MS = 120
const SECTION_LABEL = {
  recent: '최근 등록한 모델',
  frequent: '자주 등록한 모델',
  shop: '우리 정비소 등록 모델',
  public: '공공 차종 자료',
}

export default function VehicleModelInput({ value, onChange, onBlur, placeholder, ...inputProps }) {
  const listId = useId()
  const optionId = (i) => `${listId}-opt-${i}`
  const [index, setIndex] = useState(null)
  const [shop, setShop] = useState(null) // 08 61 응답 data, 없거나 실패하면 null
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [limit, setLimit] = useState(PAGE)
  const [expanded, setExpanded] = useState({}) // 기본 모델 번호 → 보이는 세부 모델 수
  const composing = useRef(false)
  const inputRef = useRef(null)

  function ensureLoaded() {
    // LIMIT: 한 번 받은 shop은 칸이 사라질 때까지 둔다(로그아웃·계정 전환은 S-01 이동·새로 불러오기로 칸이 사라짐, shopVehicleModels 주석)
    if (!shop) {
      loadShopVehicleModels().then((loaded) => {
        if (loaded) setShop(loaded)
      })
    }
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

  const typed = query.trim() !== ''
  const result = useMemo(() => (open && index && typed ? searchModels(index, query, limit) : null), [open, index, query, typed, limit])

  // 우리 정비소 영역(08 61): 빈 칸이면 최근·자주 등록한 모델, 입력 중이면 이름이 맞는 모델
  const shopRows = useMemo(() => {
    if (!open || !shop) return []
    const toRow = (section) => (item) => ({ kind: 'shop', section, entry: item })
    if (!typed) return [...recentShopModels(shop.items).map(toRow('recent')), ...frequentShopModels(shop.items).map(toRow('frequent'))]
    return matchShopModels(shop.items, query).map(toRow('shop'))
  }, [open, shop, query, typed])

  const rows = useMemo(() => {
    const out = [...shopRows]
    if (!result) return out
    const push = (row) => out.push({ ...row, section: 'public' })
    for (const hit of result.hits) {
      const e = hit.entry
      push({ kind: e.type, entry: e })
      if (e.type === 'group' && e.count > 0) {
        const shown = expanded[e.index] ?? 0
        if (shown > 0) {
          const members = [...(index.members.get(e.index) ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
          members.slice(0, shown).forEach((m) => push({ kind: 'model', entry: m, child: true }))
          if (members.length > shown) push({ kind: 'moreMembers', entry: e, rest: members.length - shown })
        }
        push({ kind: 'toggle', entry: e, expanded: shown > 0 })
      }
    }
    if (result.total > result.hits.length) push({ kind: 'more', rest: result.total - result.hits.length })
    return out
  }, [shopRows, result, expanded, index])

  const showList = open && (result !== null || shopRows.length > 0)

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

  // A5 FE-1: 목록은 칸 아래에 펼쳐져(겹쳐 띄우지 않음) 닫히면 모달 본문 높이가 준다. 목록이 열린 채 [등록]·[저장]을 마우스로
  // 누르면 누르는 순간(mousedown) 칸 초점이 빠져 목록이 닫히고, 버튼이 위로 올라가 손을 뗄 때(mouseup) 다른 곳이라 클릭이 성립하지 않았다.
  // 바깥을 누르는 중에 초점이 빠졌으면 손을 뗀 뒤(그 클릭이 버튼에 전달된 다음) 닫는다. 키보드(Tab)로 빠지면 바로 닫는다.
  const pointerDown = useRef(false)
  useEffect(() => {
    if (!open) return undefined
    const down = () => { pointerDown.current = true }
    const up = () => { pointerDown.current = false }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
    }
  }, [open])

  function closeAfterPointer() {
    if (!pointerDown.current) {
      close()
      return
    }
    const done = () => {
      window.removeEventListener('pointerup', done, true)
      window.removeEventListener('pointercancel', done, true)
      setTimeout(close, 0) // 같은 손동작의 click이 먼저 버튼에 닿게
    }
    window.addEventListener('pointerup', done, true)
    window.addEventListener('pointercancel', done, true)
  }

  function choose(row) {
    if (row.kind === 'shop') {
      onChange(row.entry.model)
      close()
      inputRef.current?.focus()
    } else if (row.kind === 'group' || row.kind === 'model') {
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
  const total = (result?.total ?? 0) + shopRows.length
  const status = !showList ? '' : total === 0 ? '일치하는 차종이 없습니다. 입력한 그대로 저장할 수 있습니다.' : `차종 추천 ${total}개`
  // 영역 제목: 우리 정비소 영역이 있을 때만 공공 자료에도 제목을 달아 둘을 구분한다
  const headingAt = (i) => rows[i].section !== rows[i - 1]?.section && (rows[i].section !== 'public' || shopRows.length > 0)
  const shopTruncated = shop !== null && shop.totalModels > shop.items.length

  return (
    <div className="vm-combo" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && closeAfterPointer()}>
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
        onFocus={() => {
          ensureLoaded()
          if (!value) setOpen(true) // 빈 칸이면 우리 정비소 최근·자주 등록한 모델을 바로 보인다(값이 있으면 입력할 때 연다)
        }}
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
            // 빈 칸이 되면 우리 정비소 최근·자주 등록한 모델을 바로 보인다(없으면 목록 없음). 검색어도 바로 비워 이전 결과가 잠깐 뜨지 않게
            setQuery('')
            setActive(-1)
            setOpen(true)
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
                <Fragment key={rowKey(row, i)}>
                  {headingAt(i) && (
                    // 눈으로 보는 영역 제목. 화면 읽기는 option 안의 숨김 글자로 영역 이름을 듣는다(listbox 안에는 option만 읽히게)
                    <li aria-hidden="true" className="vm-combo__heading">
                      {SECTION_LABEL[row.section]}
                    </li>
                  )}
                  <li
                    id={optionId(i)}
                    role="option"
                    aria-selected={i === activeIndex}
                    className={`vm-combo__option vm-combo__option--${row.kind}${row.child ? ' vm-combo__option--child' : ''}${i === activeIndex ? ' is-active' : ''}`}
                    onClick={() => choose(row)}
                    onMouseEnter={() => setActive(i)}
                  >
                    <RowContent row={row} query={query} />
                  </li>
                </Fragment>
              ))}
            </ul>
          ) : (
            <p className="vm-combo__empty">일치하는 차종이 없습니다. 입력한 그대로 저장할 수 있습니다.</p>
          )}
          {shopRows.length > 0 && (
            <p className="vm-combo__source">
              우리 정비소 모델: 이 정비소에 등록된 차량 기준(익명화한 고객 제외).
              {shopTruncated && ' 등록 차종이 많아 최근 등록한 300개 차종까지만 봅니다(오래된 차종부터 빠짐).'}
            </p>
          )}
          {result !== null && (
            <p className="vm-combo__source">
              차종 자료: 한국에너지공단·제주특별자치도(공공데이터포털, 이용허락범위 제한 없음), 위키데이터(CC0). 고른 이름은 참고용이며 실제 차량과 다를 수 있습니다.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function rowKey(row, i) {
  if (row.kind === 'shop') return `shop-${row.section}-${row.entry.model}`
  if (row.kind === 'group' || row.kind === 'model') return `${row.kind}-${row.entry.index}-${row.child ? 'c' : 't'}`
  return `${row.kind}-${row.entry?.index ?? ''}-${i}`
}

function RowContent({ row, query }) {
  if (row.kind === 'shop') {
    return (
      <>
        <span className="vm-combo__sr">{SECTION_LABEL[row.section]}: </span>
        <span className="vm-combo__name">
          <Highlighted text={row.entry.model} query={query} />
        </span>
        <span className="vm-combo__meta">우리 정비소 {row.entry.vehicleCount}대</span>
      </>
    )
  }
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
