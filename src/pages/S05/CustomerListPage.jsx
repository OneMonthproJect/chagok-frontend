import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { QUERY, customerPath } from '@/app/paths'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import CustomerResultList from '@/features/customer/components/CustomerResultList.jsx'
import CustomerSearchBox from '@/features/customer/components/CustomerSearchBox.jsx'
import CustomerVehicleFormModal from '@/features/customer/components/CustomerVehicleFormModal.jsx'
import { SEARCH_DELAY_MS, countText, rangeText } from '@/features/customer/searchFlow'

/** 한 쪽 10개 (#144). 08 05 `size` 계약 안(기본 20·최대 50). 화면이 정하는 값이라 여기 한 곳에 둔다 */
const PAGE_SIZE = 10
import { useCustomerSearch, useDebouncedValue } from '@/features/customer/useCustomerSearch'
import Pagination from './Pagination.jsx'
import './CustomerListPage.css'

// S-05 고객·차량 목록 (09 S-05, F-CUS-01·02, 08 05·06, 디자인 v3.0 Customer-List-* · Modal-Register-*).
// - 검색창 하나 → 05. 입력 중 글자는 화면 상태, 멈춘 뒤 0.3초에 URL `?q=&page=`로 옮긴다(replace, FRONTEND_STRUCTURE 2장).
//   기준은 URL이다: 메뉴·뒤로 가기로 URL q가 바뀌면 검색창도 그 값으로 바뀐다(#122).
//   URL의 page는 화면 숫자(1부터), 08 page는 0부터. 기본값(검색어 없음·1쪽)이면 URL에서 뺀다.
// - [신규 고객·차량 등록] → M-01. 빈 상태의 신규 등록은 검색어를 M-01에 채운다. M-01은 URL이 없다.
// - 등록 뒤: 화면 위에 결과 문구, 목록을 처음(최근 등록순)부터 다시 불러온다(09는 목록에서 연 M-01의 저장 뒤 이동을 정하지 않음).
// - M-01 같은 연락처·차량번호의 기존 고객 → "이 고객에 차량 추가"(09 M-01 ① 기존 고객 선택, 차량만 추가):
//   M-01을 닫고 S-06으로 `state.openAddVehicle`을 보내 차량 추가 입력(#21)을 연 채 시작한다. 지금 검색도 넘겨 S-06의 "고객·차량"이 돌아오게 한다.
//   "기존 고객 수정"(09 M-01 ③, #32)도 같은 방식으로 `state.openEdit`을 보내 S-06 고객 수정 입력을 연 채 시작한다.
// - 연락처는 05가 준 값 그대로 보인다(P0-나머지부터 서버가 마스킹, 08 0.5). 화면이 다시 가리거나 풀지 않는다.
// - 줄 → S-06 (#20). 지금 검색어·쪽(`?q=&page=`)을 state로 넘겨 S-06의 "고객·차량"이 같은 목록으로 돌아오게 한다.
// - P1(비활성 포함 토글·최근 방문·방문 횟수·점검 예정)은 넣지 않는다.

/** URL page(1부터) → 08 page(0부터). 숫자가 아니거나 1보다 작으면 0 */
function pageFromUrl(value) {
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 ? n - 1 : 0
}

export default function CustomerListPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const urlQuery = searchParams.get(QUERY.Q) ?? ''
  const page = pageFromUrl(searchParams.get(QUERY.PAGE))

  const [input, setInput] = useState(urlQuery)
  const [registerQuery, setRegisterQuery] = useState(null) // null이면 M-01 닫힘
  const [notice, setNotice] = useState(null)
  const settledInput = useDebouncedValue(input.trim(), SEARCH_DELAY_MS)

  // URL q가 화면 밖에서 바뀌면(메뉴 「고객·차량」 다시 누름·뒤로 가기 등, 같은 라우트라 다시 마운트되지 않음) 입력 칸을 URL에 맞춘다(#122).
  // 입력이 멈춰 이 화면이 옮긴 값(settledInput)이면 그대로 둔다 — 그 사이 더 친 글자·끝 공백을 지우지 않는다.
  const [shownQuery, setShownQuery] = useState(urlQuery)
  if (shownQuery !== urlQuery) {
    setShownQuery(urlQuery)
    if (urlQuery !== settledInput) setInput(urlQuery)
  }
  const search = useCustomerSearch(urlQuery, page, PAGE_SIZE, 0)
  const range = search.data ? rangeText(search.data) : null

  function updateUrl(q, nextPage) {
    const params = new URLSearchParams(searchParams)
    if (q) params.set(QUERY.Q, q)
    else params.delete(QUERY.Q)
    if (nextPage > 0) params.set(QUERY.PAGE, String(nextPage + 1))
    else params.delete(QUERY.PAGE)
    setSearchParams(params, { replace: true })
  }

  // 입력이 멈춰 값이 바뀌었을 때만 URL로 옮긴다(검색어가 바뀌면 1쪽부터). URL이 먼저 바뀐 경우(등록 뒤 초기화)는 되돌리지 않는다.
  const lastSettled = useRef(settledInput)
  useEffect(() => {
    if (settledInput === lastSettled.current) return
    lastSettled.current = settledInput
    if (settledInput === urlQuery) return
    const params = new URLSearchParams(searchParams)
    if (settledInput) params.set(QUERY.Q, settledInput)
    else params.delete(QUERY.Q)
    params.delete(QUERY.PAGE)
    setSearchParams(params, { replace: true })
  }, [settledInput, urlQuery, searchParams, setSearchParams])

  function handleCreated({ name, plateNumber }) {
    setRegisterQuery(null)
    setNotice(`${name} 고객(${plateNumber})을 등록했습니다.`)
    // 새 고객이 보이도록 검색을 풀고 처음 쪽으로. 이미 그 상태면 다시 불러온다.
    if (urlQuery === '' && page === 0) search.reload()
    else updateUrl('', 0)
    setInput('')
  }

  function handlePick({ kind, customerId }) {
    if (kind !== 'add' && kind !== 'edit') return
    setRegisterQuery(null)
    const open = kind === 'add' ? { openAddVehicle: true } : { openEdit: true }
    navigate(customerPath(customerId), { state: { listSearch: location.search, ...open } })
  }

  return (
    <div className="s05">
      <header className="s05__header">
        <div>
          <h1 className="s05__title">고객·차량</h1>
          {search.data && <p className="s05__count">{countText(search.query, search.data.totalElements)}</p>}
        </div>
        <Button size="lg" onClick={() => setRegisterQuery('')}>
          + 신규 고객·차량 등록
        </Button>
      </header>

      {notice && <ErrorNotice tone="info" title={notice} />}

      <section className="s05__card" aria-label="고객·차량 목록">
        <div className="s05__toolbar">
          <CustomerSearchBox value={input} onChange={setInput} hint="일부만 입력해도 찾습니다. 띄어쓰기·하이픈은 무시합니다." />
        </div>
        <CustomerResultList
          search={search}
          onRegister={(q) => setRegisterQuery(q)}
          rowLink={(customer) => ({ to: customerPath(customer.customerId), state: { listSearch: location.search } })}
        />
        {range && search.data && (
          <footer className="s05__footer">
            <span className="s05__range">{range}</span>
            <Pagination page={search.data.page} totalPages={search.data.totalPages} onChange={(p) => updateUrl(urlQuery, p)} />
          </footer>
        )}
      </section>

      {registerQuery !== null && (
        <CustomerVehicleFormModal
          initialQuery={registerQuery}
          context="list"
          pickKinds={['add', 'edit']}
          onPick={handlePick}
          onCreated={handleCreated}
          onClose={() => setRegisterQuery(null)}
        />
      )}
    </div>
  )
}
