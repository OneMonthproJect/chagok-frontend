import { CATEGORY_LABEL, formatQuantity } from '../inventoryRules'
import StockBadge from './StockBadge.jsx'

// 부품 목록 표 (75 한 쪽, S-14). 줄의 이름 버튼 → 상세(onOpen). 현재고·안전재고는 단위와 함께(단위가 다른 품목은 합산하지 않음).
// 사용: <PartTable parts={items} onOpen={(part) => …} />
export default function PartTable({ parts, onOpen }) {
  return (
    <div className="part-table-wrap">
      <table className="part-table">
        <thead>
          <tr>
            <th scope="col">부품</th>
            <th scope="col">분류</th>
            <th scope="col" className="num">현재고</th>
            <th scope="col" className="num">안전재고</th>
            <th scope="col">상태</th>
            <th scope="col">보관 위치</th>
          </tr>
        </thead>
        <tbody>
          {parts.map((part) => (
            <tr key={part.partId} className={part.active ? undefined : 'part-table__row--inactive'}>
              <td>
                <button type="button" className="part-table__name" onClick={() => onOpen(part)}>
                  {part.name}
                </button>
                <span className="part-table__no">{part.partNo}{part.manufacturer ? ` · ${part.manufacturer}` : ''}</span>
                {!part.active && <span className="part-tag">사용 안 함</span>}
              </td>
              <td className="part-table__category">{CATEGORY_LABEL[part.category] ?? part.category}</td>
              <td className="num">{formatQuantity(part.currentQuantity, part.unit)}</td>
              <td className="num">{formatQuantity(part.safetyQuantity, part.unit)}</td>
              <td><StockBadge status={part.stockStatus} /></td>
              <td>{part.location ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
