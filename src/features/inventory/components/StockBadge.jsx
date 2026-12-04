import { STOCK_LABEL } from '../inventoryRules'

// 재고 상태 꼬리표 (품절·부족·정상). 서버가 준 stockStatus를 그대로 보인다 — 화면에서 판정하지 않는다.
// 정비 주기 상태(미확인·여유·임박·도래)의 StatusBadge와는 다른 것이다(CONVENTIONS 4장 StatusBadge는 주기 전용).
// 색만으로 알리지 않고 글자를 함께 보인다(09 0장).
export default function StockBadge({ status }) {
  if (!status) return null
  return <span className={`stock-badge stock-badge--${status.toLowerCase()}`}>{STOCK_LABEL[status] ?? status}</span>
}
