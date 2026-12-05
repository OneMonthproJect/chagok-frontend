import { useEffect, useRef, useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import { formatQuantity } from '../inventoryRules'
import { MAX_USAGE_ROWS, SOURCES, SOURCE_LABEL, rowFromPart } from '../partUsageForm'
import { usePartSearch } from '../useInventory'
import StockBadge from './StockBadge.jsx'
import './inventory.css'

// 사용 부품 고르기 (P2-E4 2단계, chagok-docs#335 계약 5장) — S-08 방문 기록(12 `parts`)·S-11 방문 상세(84)가 pages에서 끼운다(CONVENTIONS 7장).
// - 부품 검색은 75(활성만 10개, 입력이 멈춘 뒤 0.3초). 고른 부품은 줄로 들어가고 현재고·재고 상태(서버 stockStatus)를 함께 보인다.
//   정비사도 75로 현재고만 본다(확정값 2 — S-14는 사장만).
// - 줄마다 수량(EA 정수·L 소수 둘째 자리)과 출처(정비소 재고·외부 구매·고객 지참 — 정비소 재고만 재고를 줄임). 같은 부품은 한 번만, 20개까지.
// - 재고 부족은 서버가 판정한다(409 → 부모가 그 줄 수량 칸에 「현재고 n보다 많습니다.」). 화면에서 막지 않는다 — 현재고가 그사이 바뀔 수 있다.
// - 검색 실패는 사람이 누르는 다시 불러오기만(POL-125). 입력 줄은 그대로 둔다(POL-121).
// 사용: <PartUsageEditor idPrefix="s08-parts" rows={UsageRow[]} errors={UsageErrors} disabled={bool} onChange={(rows, changedPartId) => …} />
export default function PartUsageEditor({ idPrefix, rows, errors, disabled = false, onChange }) {
  const [query, setQuery] = useState('')
  const search = usePartSearch(query)
  const full = rows.length >= MAX_USAGE_ROWS
  const chosen = new Set(rows.map((r) => r.partId))
  const results = search.data?.items ?? []
  // 「추가」 버튼은 누르면 바로 꺼져 초점이 사라진다 — 새 줄의 수량 칸으로 옮긴다(WCAG 2.4.3)
  const focusNext = useRef(null)
  useEffect(() => {
    if (focusNext.current == null) return
    document.getElementById(`${idPrefix}-${focusNext.current}-quantity`)?.focus()
    focusNext.current = null
  }, [rows, idPrefix])

  const update = (partId, patch) => onChange(rows.map((r) => (r.partId === partId ? { ...r, ...patch } : r)), partId)
  const remove = (partId) => onChange(rows.filter((r) => r.partId !== partId), partId)
  const add = (part) => {
    if (full || chosen.has(part.partId)) return
    focusNext.current = part.partId
    onChange([...rows, rowFromPart(part)], part.partId)
  }

  return (
    <div className="part-usage">
      {rows.length === 0 ? (
        <p className="part-usage__empty">사용한 부품이 없으면 비워 두세요.</p>
      ) : (
        <ul className="part-usage__rows" aria-label="사용 부품">
          {rows.map((row) => {
            const rowErrors = errors.rows[row.partId] ?? {}
            const base = `${idPrefix}-${row.partId}`
            return (
              <li key={row.partId} className="part-usage__row">
                <div className="part-usage__name">
                  <strong>{row.name}</strong>
                  <small>{row.partNo}</small>
                  {row.currentQuantity != null && (
                    <small className="part-usage__stock">
                      현재고 {formatQuantity(row.currentQuantity, row.unit)} <StockBadge status={row.stockStatus} />
                    </small>
                  )}
                  {rowErrors.partId && (
                    <p className="part-usage__error" role="alert">
                      {rowErrors.partId}
                    </p>
                  )}
                </div>
                <FormField id={`${base}-quantity`} label={`${row.name} 수량(${row.unit === 'EA' ? '개' : 'L'})`} required error={rowErrors.quantity}>
                  <input
                    inputMode="decimal"
                    autoComplete="off"
                    disabled={disabled}
                    value={row.quantity}
                    onChange={(e) => update(row.partId, { quantity: e.target.value })}
                  />
                </FormField>
                <FormField id={`${base}-source`} label={`${row.name} 출처`} required error={rowErrors.source}>
                  <select disabled={disabled} value={row.source} onChange={(e) => update(row.partId, { source: e.target.value })}>
                    {SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {SOURCE_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </FormField>
                <Button variant="ghost" size="sm" disabled={disabled} onClick={() => remove(row.partId)} aria-label={`${row.name} 빼기`}>
                  빼기
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      {errors.list && (
        <p className="part-usage__error" role="alert">
          {errors.list}
        </p>
      )}

      <div className="part-usage__search">
        <FormField id={`${idPrefix}-search`} label="부품 추가" hint={full ? `${MAX_USAGE_ROWS}개까지 넣을 수 있습니다.` : '품번·이름·제조사로 찾아 고르세요.'}>
          <input
            type="search"
            autoComplete="off"
            placeholder="품번·이름·제조사 검색"
            maxLength={50} // 75 q 1~50자(계약 2장) — 넘으면 서버 400
            disabled={disabled || full}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </FormField>
        {search.status === 'error' ? (
          <ErrorNotice title="부품을 불러오지 못했습니다." error={search.error} onRetry={search.reload} retryLabel="다시 불러오기" />
        ) : (
          search.query !== '' && (
            <ul className="part-usage__results" aria-label="부품 검색 결과" aria-busy={search.status === 'loading'}>
              {results.map((part) => {
                const added = chosen.has(part.partId)
                return (
                  <li key={part.partId}>
                    <button type="button" className="part-usage__result" disabled={disabled || full || added} onClick={() => add(part)}>
                      <span>
                        {part.name} <small>{part.partNo}</small>
                      </span>
                      <span className="part-usage__stock">
                        {formatQuantity(part.currentQuantity, part.unit)} <StockBadge status={part.stockStatus} />
                      </span>
                      <i>{added ? '추가됨' : '추가'}</i>
                    </button>
                  </li>
                )
              })}
              {search.status === 'success' && results.length === 0 && <li className="part-usage__empty">찾는 부품이 없습니다.</li>}
            </ul>
          )
        )}
      </div>
    </div>
  )
}
