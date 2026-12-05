import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import LicensePlate from '@/shared/ui/LicensePlate.jsx'
import { useCustomerSearch } from '../useCustomerSearch'
import { FEATURED_TITLE, LOAD_FAILED_MESSAGE, NO_RESULTS_MESSAGE, RECENT_TITLE, RELOAD_LABEL, vehicleOptions } from '../searchFlow'
import CustomerSearchBox from './CustomerSearchBox.jsx'
import './customer.css'

// 차량 검색해서 고르기 (08 05, 09 M-02 "차량: 검색해서 고르기 또는 신규(M-01)", 디자인 v3.0 Modal-Create).
// 다른 feature(M-02 예약, S-08)는 이 파일을 직접 import하지 않고 pages에서 끼운다(CONVENTIONS 7장).
// - value: 고른 vehicleId(없으면 null), onChange(option): { vehicleId, plateNumber, customerId, customerName, phone }
// - onRegister(검색어): 있으면 "찾는 고객이 없나요? [신규 고객·차량 등록]"을 보인다(M-01을 여는 것은 쓰는 화면). 없으면 버튼도 없다.
// 검색어가 없으면 최근 등록 차량 2대를 보인다(디자인). 조회 실패는 사람이 누르는 다시 불러오기만(자동 재시도 없음).
// - featured(선택, M-02만 — chagok-frontend#252): { status: 'loading'|'ready'|'error', options: [{ ...선택지, note }] }.
//   검색어가 없을 때 options가 있으면 「재점검 추천 차량」으로, 비었거나 실패면 「최근 등록 차량」(최근 2대)으로 보인다.
//   추천을 고르고 거르는 일은 쓰는 화면이 한다(여기서는 받은 순서 그대로). 없으면(S-08 등) 지금 동작 그대로 — 제목 없음.

const RECENT_COUNT = 2

export default function VehiclePicker({ value = null, onChange, onRegister, label = '차량 검색', featured = null }) {
  const [query, setQuery] = useState('')
  const search = useCustomerSearch(query)
  const options = vehicleOptions(search.data?.items ?? [])
  // 무엇을 보일지: 검색어가 있으면 검색 결과, 없으면 추천 → (추천 없음·실패) 최근 등록. featured를 받지 않으면 예전처럼 최근 등록(제목 없음)
  const mode = search.query ? 'search'
    : !featured ? 'plain'
      : featured.status === 'loading' ? 'pending'
        : featured.status === 'ready' && featured.options.length > 0 ? 'featured' : 'recent'
  const shown = mode === 'search' ? options
    : mode === 'featured' ? featured.options
      : mode === 'pending' ? []
        : options.slice(0, RECENT_COUNT)
  const title = mode === 'featured' ? FEATURED_TITLE : mode === 'recent' ? RECENT_TITLE : null
  const searchFailed = search.status === 'error' && mode !== 'featured'

  return (
    <div className="vehicle-picker">
      <CustomerSearchBox value={query} onChange={setQuery} label={label} placeholder="차량번호·고객명·연락처 검색" />

      {title && <p className="vehicle-picker__heading">{title}</p>}
      {searchFailed ? (
        <ErrorNotice title={LOAD_FAILED_MESSAGE} error={search.error} onRetry={search.reload} retryLabel={RELOAD_LABEL} />
      ) : (
        <div className="vehicle-picker__list" role="listbox" aria-label={title ?? label}
          aria-busy={mode === 'pending' || (mode !== 'featured' && search.status === 'loading')}>
          {shown.map((option) => {
            const selected = option.vehicleId === value
            return (
              <button
                key={option.vehicleId}
                type="button"
                role="option"
                aria-selected={selected}
                className={`vehicle-picker__option${selected ? ' vehicle-picker__option--selected' : ''}`}
                onClick={() => onChange({
                  vehicleId: option.vehicleId, plateNumber: option.plateNumber, customerId: option.customerId,
                  customerName: option.customerName, phone: option.phone,
                })}
              >
                <span className="vehicle-picker__text">
                  <LicensePlate number={option.plateNumber} compact />
                  <small>
                    {option.customerName} · {option.phone}
                  </small>
                  {option.note && <small className="vehicle-picker__note">{option.note}</small>}
                </span>
                <i className="vehicle-picker__tag">{selected ? '선택됨' : '선택'}</i>
              </button>
            )
          })}
        </div>
      )}
      {search.status === 'ready' && search.query && shown.length === 0 && <p className="vehicle-picker__empty">{NO_RESULTS_MESSAGE}</p>}

      {onRegister && (
        <div className="vehicle-picker__register">
          <span className="customer-form__help">찾는 고객이 없나요?</span>
          <Button variant="ghost" size="sm" onClick={() => onRegister(query.trim())}>
            + 신규 고객·차량 등록
          </Button>
        </div>
      )}
    </div>
  )
}
