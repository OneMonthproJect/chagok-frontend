import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { QUERY, customerPath, vehiclePath } from '@/app/paths'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import ListControls from '@/shared/ui/ListControls.jsx'
import Pagination from '@/shared/ui/Pagination.jsx'
import { PAGE_SIZE } from '@/shared/lib/paging'
import { sizeFromUrl, sortFromUrl } from '@/shared/lib/listQuery'
import CustomerResultList from '@/features/customer/components/CustomerResultList.jsx'
import CustomerSearchBox from '@/features/customer/components/CustomerSearchBox.jsx'
import CustomerVehicleFormModal from '@/features/customer/components/CustomerVehicleFormModal.jsx'
import VehicleResultList from '@/features/customer/components/VehicleResultList.jsx'
import { INCLUDE_INACTIVE_LABEL } from '@/features/customer/lifecycleFlow'
import { CUSTOMER_SORT_OPTIONS, SEARCH_DELAY_MS, VEHICLE_SORT_OPTIONS, countText, vehicleCountText } from '@/features/customer/searchFlow'
import { useCustomerSearch, useDebouncedValue } from '@/features/customer/useCustomerSearch'
import { useVehicleList } from '@/features/customer/useVehicleList'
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
// - P1 지표(최근 방문·방문 횟수·점검 예정)는 #119. P1 「비활성 포함」 토글(#134, 09 S-05, 08 05 includeInactive): 기본 제외,
//   켜면 URL `?includeInactive=true`(검색어·쪽처럼 S-06에서 돌아와도 유지), 바꾸면 1쪽부터. 비활성 고객 줄에는 「비활성」 꼬리표.
//   S-06에서 고객을 삭제하고 돌아오면 state.lifecycleNotice(완료 안내)를 한 번 보인다.
// - (P2-E5, chagok-frontend#224) 정렬·표시 개수(10·20·50): URL `?sort=필드,방향&size=` (기본 최근 등록순·10개는 URL에서 뺀다).
//   정렬은 서버(05 sort)가 검색 결과 전체에 하고 쪽을 자른다. 바꾸면 1쪽부터. 검색어·쪽처럼 S-06에서 돌아와도 그대로다(listSearch).
//   검색 중이면 머리 건수에 「전체 N명 중 … 검색 결과 M명」(서버 totalAll).
// - (P2-E5) 「고객 / 차량」 보기 전환: URL `?view=vehicles`(고객 보기가 기본이라 URL에서 뺀다). 새 메뉴·라우트 없음(chagok-docs#335 ⑥).
//   차량 보기는 차량 목록 API(74)를 부르고, 검색어·비활성 포함·표시 개수는 그대로 두고 정렬·쪽만 처음으로 돌린다(정렬 값이 보기마다 다름).
//   차량번호를 누르면 S-07(지금 검색을 listSearch로 넘김).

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
  const includeInactive = searchParams.get(QUERY.INCLUDE_INACTIVE) === 'true'
  const isVehicles = searchParams.get(QUERY.VIEW) === 'vehicles'
  const sortOptions = isVehicles ? VEHICLE_SORT_OPTIONS : CUSTOMER_SORT_OPTIONS
  const sort = sortFromUrl(searchParams.get(QUERY.SORT), sortOptions)
  const size = sizeFromUrl(searchParams.get(QUERY.SIZE))

  const [input, setInput] = useState(urlQuery)
  const [registerQuery, setRegisterQuery] = useState(null) // null이면 M-01 닫힘
  const [notice, setNotice] = useState(() => location.state?.lifecycleNotice ?? null)
  // 삭제 완료 안내는 한 번만: 화면 상태에서 지워 새로 고치거나 뒤로 와도 다시 뜨지 않게 한다(S-07 저장 안내와 같은 방식)
  useEffect(() => {
    if (location.state?.lifecycleNotice == null) return
    const rest = { ...location.state }
    delete rest.lifecycleNotice
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: Object.keys(rest).length > 0 ? rest : null })
  }, [location, navigate])
  const settledInput = useDebouncedValue(input.trim(), SEARCH_DELAY_MS)

  // URL q가 화면 밖에서 바뀌면(메뉴 「고객·차량」 다시 누름·뒤로 가기 등, 같은 라우트라 다시 마운트되지 않음) 입력 칸을 URL에 맞춘다(#122).
  // 입력이 멈춰 이 화면이 옮긴 값(settledInput)이면 그대로 둔다 — 그 사이 더 친 글자·끝 공백을 지우지 않는다.
  const [shownQuery, setShownQuery] = useState(urlQuery)
  if (shownQuery !== urlQuery) {
    setShownQuery(urlQuery)
    if (urlQuery !== settledInput) setInput(urlQuery)
  }
  const isDefaultSort = sort === sortOptions[0].value
  const listSort = isDefaultSort ? undefined : sort
  const search = useCustomerSearch(urlQuery, page, size, 0, includeInactive, listSort, !isVehicles)
  const vehicles = useVehicleList({ q: urlQuery, page, size, includeInactive, sort: listSort }, isVehicles)
  const list = isVehicles ? vehicles : search

  /** 고객·차량 보기 전환: 정렬·쪽은 처음으로(보기마다 정렬 값이 다름), 검색어·비활성 포함·표시 개수는 그대로 */
  function switchView(next) {
    if ((next === 'vehicles') === isVehicles) return
    const params = new URLSearchParams(searchParams)
    if (next === 'vehicles') params.set(QUERY.VIEW, 'vehicles')
    else params.delete(QUERY.VIEW)
    params.delete(QUERY.SORT)
    params.delete(QUERY.PAGE)
    setSearchParams(params, { replace: true })
  }

  /** 정렬·표시 개수: 기본값이면 URL에서 빼고, 바꾸면 1쪽부터 */
  function updateListOption(key, value, defaultValue) {
    const params = new URLSearchParams(searchParams)
    if (value === defaultValue) params.delete(key)
    else params.set(key, String(value))
    params.delete(QUERY.PAGE)
    setSearchParams(params, { replace: true })
  }

  function toggleInactive(checked) {
    const params = new URLSearchParams(searchParams)
    if (checked) params.set(QUERY.INCLUDE_INACTIVE, 'true')
    else params.delete(QUERY.INCLUDE_INACTIVE)
    params.delete(QUERY.PAGE)
    setSearchParams(params, { replace: true })
  }

  function updateUrl(q, nextPage) {
    const params = new URLSearchParams(searchParams)
    if (q) params.set(QUERY.Q, q)
    else params.delete(QUERY.Q)
    if (nextPage > 0) params.set(QUERY.PAGE, String(nextPage + 1))
    else params.delete(QUERY.PAGE)
    setSearchParams(params, { replace: true })
  }

  // 주소의 쪽이 범위를 넘으면(직접 입력한 ?page=999, 마지막 쪽의 마지막 고객을 S-06에서 삭제하고 돌아옴 등) 마지막 쪽으로 옮긴다(replace).
  // 그대로 두면 고객이 있는데도 빈 목록·「등록」 안내가 보인다 — 보관 기간 탭(RetentionDueTab)과 같은 방식(2차 통합 안정화 F6).
  // (P2-E5) 규약 서버는 범위 밖 쪽에 마지막 쪽을 돌려준다(응답 page가 실제 쪽): 이 쪽을 요청한 응답이면 URL을 그 쪽으로 맞춘다.
  const data = list.data
  // A5 FE-2: 쪽 이동이 실패하면 보이던 쪽(kept)의 건수·쪽 번호를 그대로 둔다(09 0장)
  const shown = list.data ?? list.kept ?? null
  const countQuery = list.data ? list.query : (list.keptQuery ?? list.query)
  const requestedPage = list.requestedPage
  useEffect(() => {
    if (!data || page === 0) return
    let last
    if (requestedPage === page && data.page < page) last = data.page
    else if (data.page === page && page > Math.max(data.totalPages - 1, 0)) last = Math.max(data.totalPages - 1, 0)
    else return
    const params = new URLSearchParams(searchParams)
    if (last > 0) params.set(QUERY.PAGE, String(last + 1))
    else params.delete(QUERY.PAGE)
    setSearchParams(params, { replace: true })
  }, [data, requestedPage, page, searchParams, setSearchParams])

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
    if (urlQuery === '' && page === 0) list.reload()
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
          {shown && (
            <p className="s05__count">
              {(isVehicles ? vehicleCountText : countText)(countQuery, shown.totalElements, shown.totalAll)}
            </p>
          )}
        </div>
        <Button size="lg" onClick={() => setRegisterQuery('')}>
          + 신규 고객·차량 등록
        </Button>
      </header>

      {notice && <ErrorNotice tone="info" title={notice} />}

      <section className="s05__card" aria-label="고객·차량 목록">
        <div className="s05__view" role="group" aria-label="목록 보기">
          <button type="button" className="s05__view-btn" aria-pressed={!isVehicles} onClick={() => switchView('customers')}>
            고객
          </button>
          <button type="button" className="s05__view-btn" aria-pressed={isVehicles} onClick={() => switchView('vehicles')}>
            차량
          </button>
        </div>
        <div className="s05__toolbar">
          <CustomerSearchBox
            value={input}
            onChange={setInput}
            placeholder={isVehicles ? '차량번호·차종·고객 이름 검색' : undefined}
            hint="일부만 입력해도 찾습니다. 띄어쓰기·하이픈은 무시합니다."
          />
          <div className="s05__options">
            <label className="s05__toggle">
              <input type="checkbox" checked={includeInactive} onChange={(event) => toggleInactive(event.target.checked)} />
              {INCLUDE_INACTIVE_LABEL}
            </label>
            <ListControls
              sort={sort}
              sortOptions={sortOptions}
              onSortChange={(value) => updateListOption(QUERY.SORT, value, sortOptions[0].value)}
              size={size}
              onSizeChange={(value) => updateListOption(QUERY.SIZE, value, PAGE_SIZE)}
            />
          </div>
        </div>
        {isVehicles ? (
          <VehicleResultList
            list={vehicles}
            rowLink={(vehicle) => ({ to: vehiclePath(vehicle.vehicleId), state: { listSearch: location.search } })}
          />
        ) : (
          <CustomerResultList
            search={search}
            onRegister={(q) => setRegisterQuery(q)}
            rowLink={(customer) => ({ to: customerPath(customer.customerId), state: { listSearch: location.search } })}
          />
        )}
        {/* 한 쪽 기본 10개(#144, shared/lib/paging PAGE_SIZE), P2-E5부터 10·20·50 고르기 — 08 05 size 계약 안 */}
        {shown && (
          <Pagination
            className="s05__footer"
            page={shown.page}
            totalPages={shown.totalPages}
            total={shown.totalElements}
            size={shown.size}
            count={shown.items.length}
            unit={isVehicles ? '대' : '명'}
            busy={list.status === 'loading'}
            // 실패한 쪽을 다시 누르면 주소가 같아 아무 일도 없으므로 그 쪽을 다시 부른다(사람이 누를 때만, POL-125)
            onChange={(p) => (p === page && list.status === 'error' ? list.reload() : updateUrl(urlQuery, p))}
          />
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
