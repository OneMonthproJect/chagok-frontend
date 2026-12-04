import { useId } from 'react'
import { PAGE_SIZE_OPTIONS } from '@/shared/lib/listQuery'
import './ListControls.css'

// 목록 정렬·표시 개수 고르기 (P2-E5 공통 목록, chagok-frontend#224). 값은 쓰는 쪽이 들고(URL 등), 바꾸면 onSortChange·onSizeChange만 부른다.
// 정렬·개수를 바꾸면 1쪽으로 돌리는 것은 쓰는 쪽 몫이다. onSizeChange가 없으면 표시 개수 칸을 그리지 않는다.
// 사용: <ListControls sort={sort} sortOptions={SORTS} onSortChange={setSort} size={size} onSizeChange={setSize} />
export default function ListControls({ sort, sortOptions, onSortChange, size, onSizeChange, className = '' }) {
  const sortId = useId()
  const sizeId = useId()
  return (
    <div className={`list-controls ${className}`.trim()}>
      <label className="list-controls__field" htmlFor={sortId}>
        <span>정렬</span>
        <select id={sortId} value={sort} onChange={(event) => onSortChange(event.target.value)}>
          {sortOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      {onSizeChange && (
        <label className="list-controls__field" htmlFor={sizeId}>
          <span>표시 개수</span>
          <select id={sizeId} value={size} onChange={(event) => onSizeChange(Number(event.target.value))}>
            {PAGE_SIZE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}개씩
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}
