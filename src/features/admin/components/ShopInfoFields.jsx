import { useEffect, useRef, useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import { ADDRESS_DETAIL_FIELD, ADDRESS_DETAIL_TEXT, ADDRESS_SEARCH_TEXT } from '../shopFlow'
import AddressSearchDialog from './AddressSearchDialog.jsx'
import BusinessStatusCheck from './BusinessStatusCheck.jsx'

// S-10 정비소 정보 칸 4개(이름·연락처·사업자등록번호·주소) — 개설 폼(32)과 정보 수정 모달(54, chagok-docs#301)이 함께 쓴다.
// 칸 이름은 요청 필드 그대로(서버 fieldErrors[].field와 같은 키). 검사·문구는 shopFlow.shopFieldError 한 곳이고, 이 컴포넌트는 그리기만 한다.
// 사업자등록번호는 숫자·하이픈 입력을 허용하고 입력한 그대로 보인다. 하이픈 제거는 서버가 한다(09 S-10, 08 8.1 32).
// P1-보완 02-2(chagok-docs#317): 사업자등록번호 아래 「국세청 상태 확인」(60, 참고만), 주소 칸 아래 [주소 검색](59). 둘 다 칸 값을
// 대신하지 않는다 — 칸은 늘 직접 입력할 수 있다.
// 상세주소(선택, 화면 전용 — chagok-frontend#187 2026-12-04 사용자 결정): 주소 칸 아래 따로 받고, 저장할 때 주소 뒤에 공백 하나로 합친다
// (shopFlow.joinShopAddress, 08 shopAddress 한 칸 그대로). 검색으로 고르면 도로명주소가 주소 칸에 들어가고 초점이 상세주소 칸으로 간다.
// 상세주소 오류(합친 길이)는 주소 칸에 보이므로, 상세주소 칸을 벗어나면 onBlur('shopAddress')를 부른다.
// props: idPrefix(칸 id 앞부분), values{field: string}(shopAddressDetail 포함), errorOf(field) → 문구|undefined, onChange(field, value), onBlur(field),
//        inDialog(정보 수정 모달 안이면 true — 주소 검색을 겹친 모달로 연다)

const SHOP_INFO_INPUTS = [
  { field: 'name', label: '정비소 이름', autoComplete: 'organization' },
  { field: 'phone', label: '정비소 연락처', inputMode: 'tel', autoComplete: 'off' },
  { field: 'brn', label: '사업자등록번호', inputMode: 'numeric', autoComplete: 'off', hint: '숫자 10자리, 하이픈은 넣어도 됩니다' },
  { field: 'shopAddress', label: '정비소 주소', autoComplete: 'off', hint: '[주소 검색]으로 고르거나 직접 입력합니다' },
]

export default function ShopInfoFields({ idPrefix, values, errorOf, onChange, onBlur, inDialog = false }) {
  const [searching, setSearching] = useState(false)
  const detailRef = useRef(null)
  const focusDetailRef = useRef(false)
  // 주소를 고르면 대화상자가 닫히며(Modal 효과 정리) 연 버튼으로 초점이 돌아간다. React는 정리를 모두 끝낸 뒤 효과를 돌리므로,
  // 상세주소 초점은 타이머가 아니라 닫힌 뒤의 이 효과에서 옮긴다(브라우저에서 타이머가 정리보다 먼저 도는 경우가 있었음).
  useEffect(() => {
    if (searching || !focusDetailRef.current) return
    focusDetailRef.current = false
    detailRef.current?.focus()
  }, [searching])

  return (
    <>
      {SHOP_INFO_INPUTS.map(({ field, label, hint, ...inputProps }) => (
        <div key={field} className={`shop-info-field shop-info-field--${field}`}>
          <FormField id={`${idPrefix}-${field}`} label={label} required hint={hint} error={errorOf(field)}>
            <input
              type="text"
              value={values[field]}
              onChange={(event) => onChange(field, event.target.value)}
              onBlur={() => onBlur(field)}
              {...inputProps}
            />
          </FormField>
          {field === 'brn' && <BusinessStatusCheck brn={values.brn} onInvalid={() => onBlur('brn')} />}
          {field === 'shopAddress' && (
            <>
              <div className="shop-info-field__action">
                <Button variant="secondary" size="sm" onClick={() => setSearching(true)}>
                  {ADDRESS_SEARCH_TEXT.open}
                </Button>
              </div>
              <FormField id={`${idPrefix}-${ADDRESS_DETAIL_FIELD}`} label={ADDRESS_DETAIL_TEXT.label} hint={ADDRESS_DETAIL_TEXT.hint}>
                <input
                  ref={detailRef}
                  type="text"
                  autoComplete="off"
                  placeholder={ADDRESS_DETAIL_TEXT.placeholder}
                  value={values[ADDRESS_DETAIL_FIELD] ?? ''}
                  onChange={(event) => onChange(ADDRESS_DETAIL_FIELD, event.target.value)}
                  onBlur={() => onBlur('shopAddress')}
                />
              </FormField>
            </>
          )}
        </div>
      ))}
      {searching && (
        <AddressSearchDialog
          stacked={inDialog}
          onClose={() => setSearching(false)}
          onPick={(roadAddress) => {
            onChange('shopAddress', roadAddress)
            focusDetailRef.current = true // 상세주소를 바로 쓰도록 닫힌 뒤 상세주소 칸으로(위 효과)
            setSearching(false)
          }}
        />
      )}
    </>
  )
}
