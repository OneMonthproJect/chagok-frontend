import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { QUERY } from '@/app/paths'
import Button from '@/shared/ui/Button.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Pagination from '@/shared/ui/Pagination.jsx'
import { PAGE_SIZE } from '@/shared/lib/paging'
import PartDetailModal from '@/features/inventory/components/PartDetailModal.jsx'
import PartFormModal from '@/features/inventory/components/PartFormModal.jsx'
import PartTable from '@/features/inventory/components/PartTable.jsx'
import { CATEGORIES, CATEGORY_LABEL, STOCK_FILTERS, isCategory } from '@/features/inventory/inventoryRules'
import { useParts } from '@/features/inventory/useInventory'
import '@/features/inventory/components/inventory.css'

// S-14 재고관리 (P2-E4 1단계, chagok-frontend#223 — 계약 chagok-docs#335 issuecomment-7396500191, 사장 전용).
// - 목록(75): 이름순 10개 + 쪽 번호(P1-보완 목록 규칙). 검색(품번·이름·제조사)은 [검색]을 누를 때 URL `?q=`로 옮긴다.
//   분류(`?category=OIL` 등, 정해진 목록 — 사용자 확정 2026-12-04)와 재고 상태 필터(`?stock=OUT|LOW|OK`)와 「사용 안 함 부품 보기」(`?inactive=true`)도 URL에 둔다. 조건을 바꾸면 1쪽부터.
//   URL의 page는 화면 숫자(1부터), 75 page는 0부터. 기본값이면 URL에서 뺀다(S-05와 같음).
// - 줄 → 상세 대화상자(`?part=id`, 새로 고쳐도 열린 채). 상세에서 수정(78)·입출고(81)·사용 안 함(79)/다시 쓰기(80).
//   저장이 끝나면 목록을 다시 읽는다(현재고·상태는 서버 값).
// - [부품 등록] → 77. 등록 뒤 그 부품 상세를 연다.
// - 재고 상태(품절·부족·정상)는 서버 stockStatus만 쓴다. 금액은 없다(#315 ② 제외).
// - 실패는 안내 + 다시 불러오기(POL-125), 자동 재전송 없음.

const STOCK_VALUES = ['OUT', 'LOW', 'OK']

function pageFromUrl(value) {
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 ? n - 1 : 0
}
function partFromUrl(value) {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : null
}

export default function InventoryPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const q = searchParams.get(QUERY.Q) ?? ''
  const stockParam = searchParams.get(QUERY.STOCK)
  const stock = STOCK_VALUES.includes(stockParam) ? stockParam : ''
  const categoryParam = searchParams.get(QUERY.CATEGORY)
  const category = isCategory(categoryParam) ? categoryParam : ''
  const inactive = searchParams.get(QUERY.INACTIVE) === 'true'
  const page = pageFromUrl(searchParams.get(QUERY.PAGE))
  const openPartId = partFromUrl(searchParams.get(QUERY.PART))

  const [input, setInput] = useState(q)
  const [shownQ, setShownQ] = useState(q)
  // URL q가 화면 밖에서 바뀌면(메뉴 다시 누름·뒤로 가기) 검색 칸을 URL에 맞춘다(S-05 #122와 같은 방식)
  if (shownQ !== q) {
    setShownQ(q)
    setInput(q)
  }
  const [creating, setCreating] = useState(false)

  const list = useParts({ q, category: category || undefined, stock: stock || undefined, active: !inactive, page, size: PAGE_SIZE })

  /** URL 조건 바꾸기. 기본값은 뺀다. 목록 조건이 바뀌면 1쪽부터 */
  const update = (changes, { resetPage = true, replace = false } = {}) => {
    const next = new URLSearchParams(searchParams)
    for (const [key, value] of Object.entries(changes)) {
      if (value === '' || value == null || value === false) next.delete(key)
      else next.set(key, String(value))
    }
    if (resetPage) next.delete(QUERY.PAGE)
    setSearchParams(next, { replace })
  }

  const search = (event) => {
    event.preventDefault()
    update({ [QUERY.Q]: input.trim() })
  }
  const openPart = (partId) => update({ [QUERY.PART]: partId }, { resetPage: false })
  const closePart = () => update({ [QUERY.PART]: null }, { resetPage: false })
  const goPage = (next) => update({ [QUERY.PAGE]: next > 0 ? next + 1 : null }, { resetPage: false })

  // 주소의 쪽이 범위를 넘으면(직접 입력한 ?page=9, 마지막 쪽의 마지막 부품을 사용 안 함으로 돌림 등) 마지막 쪽으로 옮긴다(replace).
  // S-05·보관 기간 탭과 같은 방식(2차 통합 안정화 F6)
  const data = list.data
  // LIMIT: 서버가 범위 밖 쪽을 마지막 쪽으로 바로잡아 돌려주는 방식(P2-E5, 75 적용 여부는 #335 ❓)이면 S-05처럼 요청한 쪽을 함께 들고 비교해야 한다
  //   (불러오는 중 남은 이전 쪽 응답과 구분하려고). 75 계약이 정해지면 BE#235 연결 때 맞춘다
  useEffect(() => {
    if (!data || data.page !== page || page === 0) return
    const last = Math.max(data.totalPages - 1, 0)
    if (page <= last) return
    const params = new URLSearchParams(searchParams)
    if (last > 0) params.set(QUERY.PAGE, String(last + 1))
    else params.delete(QUERY.PAGE)
    setSearchParams(params, { replace: true })
  }, [data, page, searchParams, setSearchParams])
  const filtered = q !== '' || category !== '' || stock !== '' || inactive

  return (
    <div className="inventory-page">
      <header className="page-header">
        <div>
          <h1>재고관리</h1>
          <p>정비소 안 부품의 현재고와 입출고 이력을 관리합니다. 현재고는 입출고와 정비 사용으로만 바뀝니다.</p>
        </div>
        <Button onClick={() => setCreating(true)}>부품 등록</Button>
      </header>

      <div className="inventory-toolbar">
        <form className="inventory-toolbar__search" role="search" onSubmit={search}>
          <label htmlFor="inventory-q" className="visually-hidden">부품 검색</label>
          <input
            id="inventory-q"
            type="search"
            placeholder="품번·이름·제조사"
            maxLength={50}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <Button type="submit" variant="secondary">검색</Button>
        </form>
        <label className="inventory-toolbar__category">
          <span className="visually-hidden">분류</span>
          <select value={category} onChange={(e) => update({ [QUERY.CATEGORY]: e.target.value })}>
            <option value="">분류 전체</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </select>
        </label>
        <fieldset className="inventory-filter">
          <legend className="visually-hidden">재고 상태</legend>
          {STOCK_FILTERS.map((f) => (
            <button
              key={f.value || 'ALL'}
              type="button"
              className="inventory-filter__chip"
              aria-pressed={stock === f.value}
              onClick={() => update({ [QUERY.STOCK]: f.value })}
            >
              {f.label}
            </button>
          ))}
        </fieldset>
        <label className="inventory-toolbar__inactive">
          <input type="checkbox" checked={inactive} onChange={(e) => update({ [QUERY.INACTIVE]: e.target.checked ? 'true' : null })} />
          사용 안 함 부품 보기
        </label>
      </div>

      <section className="inventory-list" aria-label="부품 목록" aria-busy={list.status === 'loading' || undefined}>
        {(list.status === 'error' || list.status === 'notFound') && (
          <ErrorNotice
            title={data ? '부품 목록을 다시 불러오지 못했습니다.' : '부품 목록을 불러오지 못했습니다.'}
            error={list.error}
            onRetry={list.reload}
            retryLabel="다시 불러오기"
          />
        )}
        {!data && list.status === 'loading' && <p role="status">불러오는 중…</p>}
        {data && data.totalElements === 0 && (
          filtered
            ? <EmptyState compact title="조건에 맞는 부품이 없습니다." description="검색어나 분류·재고 상태를 바꿔 보세요." />
            : <EmptyState compact title="등록된 부품이 없습니다." description="[부품 등록]으로 첫 부품과 최초 재고를 넣어 주세요." />
        )}
        {data && data.totalElements > 0 && (
          <>
            <PartTable parts={data.items} onOpen={(part) => openPart(part.partId)} />
            <Pagination
              page={data.page}
              totalPages={data.totalPages}
              total={data.totalElements}
              size={PAGE_SIZE}
              count={data.items.length}
              busy={list.status === 'loading'}
              unit="개"
              noun="부품"
              label="부품 목록 쪽"
              onChange={goPage}
            />
          </>
        )}
      </section>

      {creating && (
        <PartFormModal
          part={null}
          onClose={() => setCreating(false)}
          onSaved={(part) => {
            setCreating(false)
            list.reload()
            openPart(part.partId)
          }}
        />
      )}
      {openPartId != null && (
        <PartDetailModal key={openPartId} partId={openPartId} onClose={closePart} onChanged={list.reload} />
      )}
    </div>
  )
}
