import { useState } from 'react'
import { dateDotText } from '@/shared/lib/date'
import { PAGE_SIZE, slicePage } from '@/shared/lib/paging'
import Button from '@/shared/ui/Button.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import Pagination from '@/shared/ui/Pagination.jsx'
import { NO_SHOPS, SHOP_COLUMNS, SHOP_STATUS_LABEL, shopActionLabel, shopActions } from '../shopFlow'
import './admin.css'

// S-10 정비소 목록: 정비소 · 상태 · 생성일 · 관리 (09 S-10, 04 F-ADM-01, 08 31). 정비소 안의 숫자·연락처·사업자등록번호·주소는 보이지 않는다.
// 순서는 서버가 준 순서(shopId 오름차순) 그대로. 상태는 서버 값을 글자로만 바꾼다(정지는 색이 아니라 글자 「정지」로 구분).
// 한 쪽 10개 + 쪽 번호(P1-보완 chagok-docs#317). 31은 쪽 나누기 없이 전부 주므로(08) 서버 순서 그대로 화면에서 나눈다. 목록이 줄어 지금 쪽이 비면 앞 쪽으로(slicePage), 기억하는 쪽도 그 쪽으로 맞춘다(다시 늘어도 옛 쪽으로 튀지 않음).
// 관리 버튼(수정 · 정지/재개 · 사장 비밀번호 재발급)은 status만 보고 정한다(shopFlow.shopActions). 누르면 onAction(action, shop) — 수정 모달·확인 대화상자는 화면이 연다.

export default function ShopList({ shops, onAction }) {
  const [page, setPage] = useState(0)
  const shown = slicePage(shops, page, PAGE_SIZE)
  // 기억하는 쪽을 실제로 보인 쪽(범위 안으로 맞춘 쪽)에 맞춘다 — 목록이 줄었다 다시 늘어도 옛 쪽으로 튀지 않게(렌더 중 상태 맞추기)
  if (shown.page !== page) setPage(shown.page)
  if (shops.length === 0) return <EmptyState title={NO_SHOPS} compact />
  return (
    <>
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
