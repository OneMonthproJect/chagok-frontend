import { useId, useState } from 'react'
import { dateDotText } from '@/shared/lib/date'
import { PAGE_SIZE, slicePage } from '@/shared/lib/paging'
import Button from '@/shared/ui/Button.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ListControls from '@/shared/ui/ListControls.jsx'
import Pagination from '@/shared/ui/Pagination.jsx'
import {
  NO_MATCHING_SHOPS,
  NO_SHOPS,
  SHOP_COLUMNS,
  SHOP_SEARCH_TEXT,
  SHOP_SORT_OPTIONS,
  SHOP_STATUS_FILTERS,
  SHOP_STATUS_LABEL,
  filterShops,
  shopActionLabel,
  shopActions,
  shopStatusCounts,
} from '../shopFlow'
import './admin.css'

// S-10 정비소 목록: 정비소 · 상태 · 생성일 · 관리 (09 S-10, 04 F-ADM-01, 08 31). 정비소 안의 숫자·연락처·사업자등록번호·주소는 보이지 않는다.
// 분류(전체·이용 중·정지, 개수) · 이름 검색 · 정렬(최근 개설순 기본·오래된 개설순·이름순) — 2026-12-04 사용자 결정(chagok-frontend#187).
// 31은 쪽 나누기 없이 전부 주므로(08) 화면에서 고르고 나눈다(shopFlow.filterShops). 상태는 서버 값을 글자로만 바꾼다(정지는 색이 아니라 글자 「정지」로 구분).
// 분류·검색·정렬을 바꾸면 1쪽으로. 한 쪽 10개 + 쪽 번호(P1-보완 chagok-docs#317). 목록이 줄어 지금 쪽이 비면 앞 쪽으로(slicePage),
// 기억하는 쪽도 그 쪽으로 맞춘다(다시 늘어도 옛 쪽으로 튀지 않음). 고른 값은 이 컴포넌트 상태에만 둔다.
// 관리 버튼(수정 · 정지/재개 · 사장 비밀번호 재발급)은 status만 보고 정한다(shopFlow.shopActions). 누르면 onAction(action, shop) — 수정 모달·확인 대화상자는 화면이 연다.

export default function ShopList({ shops, onAction }) {
  const searchId = useId()
  const [status, setStatus] = useState('ALL')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState(SHOP_SORT_OPTIONS[0].value)
  const [page, setPage] = useState(0)
  const counts = shopStatusCounts(shops)
  const picked = filterShops(shops, { status, query, sort })
  const shown = slicePage(picked, page, PAGE_SIZE)
  // 기억하는 쪽을 실제로 보인 쪽(범위 안으로 맞춘 쪽)에 맞춘다 — 목록이 줄었다 다시 늘어도 옛 쪽으로 튀지 않게(렌더 중 상태 맞추기)
  if (shown.page !== page) setPage(shown.page)
  if (shops.length === 0) return <EmptyState title={NO_SHOPS} compact />

  const choose = (set) => (value) => {
    set(value)
    setPage(0)
  }

  return (
    <>
      <div className="shop-list__toolbar">
        <div className="shop-list__filter" role="group" aria-label="상태 분류">
          {SHOP_STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className="shop-list__filter-btn"
              aria-pressed={status === f.value}
              onClick={() => choose(setStatus)(f.value)}
            >
              {f.label} <span className="shop-list__filter-count">{counts[f.value]}</span>
            </button>
          ))}
        </div>
        <div className="shop-list__options">
          <label className="shop-list__search" htmlFor={searchId}>
            <span className="visually-hidden">{SHOP_SEARCH_TEXT.label}</span>
            <input
              id={searchId}
              type="search"
              value={query}
              placeholder={SHOP_SEARCH_TEXT.placeholder}
              autoComplete="off"
              onChange={(event) => choose(setQuery)(event.target.value)}
            />
          </label>
          <ListControls sort={sort} sortOptions={SHOP_SORT_OPTIONS} onSortChange={choose(setSort)} />
        </div>
      </div>
      {picked.length === 0 ? (
        <EmptyState title={NO_MATCHING_SHOPS} compact />
      ) : (
        <table className="shop-list">
          <thead>
            <tr>
              <th scope="col">{SHOP_COLUMNS.name}</th>
              <th scope="col">{SHOP_COLUMNS.status}</th>
              <th scope="col">{SHOP_COLUMNS.createdAt}</th>
              <th scope="col">{SHOP_COLUMNS.action}</th>
            </tr>
          </thead>
          <tbody>
            {shown.items.map((shop) => (
              <tr key={shop.shopId}>
                <th scope="row" className="shop-list__name">{shop.name}</th>
                <td>
                  <span className={`shop-status shop-status--${shop.status.toLowerCase()}`}>{SHOP_STATUS_LABEL[shop.status] ?? shop.status}</span>
                </td>
                <td className="shop-list__date">{dateDotText(shop.createdAt.slice(0, 10))}</td>
                <td>
                  <div className="shop-list__actions">
                    {shopActions(shop.status).map((action) => (
                      <Button key={action} variant="secondary" size="sm" onClick={() => onAction(action, shop)} aria-label={`${shop.name} ${shopActionLabel(action)}`}>
                        {shopActionLabel(action)}
                      </Button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pagination
        className="shop-list__pager"
        page={shown.page}
        totalPages={shown.totalPages}
        total={shown.total}
        size={PAGE_SIZE}
        count={shown.items.length}
        unit="곳"
        label="정비소 목록 쪽"
        onChange={setPage}
      />
    </>
  )
}
