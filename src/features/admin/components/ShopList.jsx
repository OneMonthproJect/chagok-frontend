import { dateDotText } from '@/shared/lib/date'
import Button from '@/shared/ui/Button.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import { NO_SHOPS, SHOP_ACTION_TEXT, SHOP_COLUMNS, SHOP_STATUS_LABEL, shopActions } from '../shopFlow'
import './admin.css'

// S-10 정비소 목록: 정비소 · 상태 · 생성일 · 관리 (09 S-10, 04 F-ADM-01, 08 31). 정비소 안의 숫자·연락처·사업자등록번호·주소는 보이지 않는다.
// 순서는 서버가 준 순서(shopId 오름차순) 그대로. 상태는 서버 값을 글자로만 바꾼다(정지는 색이 아니라 글자 「정지」로 구분).
// 관리 버튼(정지/재개 · 사장 비밀번호 재발급)은 status만 보고 정한다(shopFlow.shopActions). 누르면 onAction(action, shop) — 확인 대화상자는 화면이 연다.

export default function ShopList({ shops, onAction }) {
  if (shops.length === 0) return <EmptyState title={NO_SHOPS} compact />
  return (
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
        {shops.map((shop) => (
          <tr key={shop.shopId}>
            <th scope="row" className="shop-list__name">{shop.name}</th>
            <td>
              <span className={`shop-status shop-status--${shop.status.toLowerCase()}`}>{SHOP_STATUS_LABEL[shop.status] ?? shop.status}</span>
            </td>
            <td className="shop-list__date">{dateDotText(shop.createdAt.slice(0, 10))}</td>
            <td>
              <div className="shop-list__actions">
                {shopActions(shop.status).map((action) => (
                  <Button key={action} variant="secondary" size="sm" onClick={() => onAction(action, shop)} aria-label={`${shop.name} ${SHOP_ACTION_TEXT[action].label}`}>
                    {SHOP_ACTION_TEXT[action].label}
                  </Button>
                ))}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
