import { useRef, useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import { ADDRESS_SEARCH_TEXT } from '../shopFlow'
import AddressSearchDialog from './AddressSearchDialog.jsx'
import BusinessStatusCheck from './BusinessStatusCheck.jsx'

// S-10 정비소 정보 칸 4개(이름·연락처·사업자등록번호·주소) — 개설 폼(32)과 정보 수정 모달(54, chagok-docs#301)이 함께 쓴다.
// 칸 이름은 요청 필드 그대로(서버 fieldErrors[].field와 같은 키). 검사·문구는 shopFlow.shopFieldError 한 곳이고, 이 컴포넌트는 그리기만 한다.
// 사업자등록번호는 숫자·하이픈 입력을 허용하고 입력한 그대로 보인다. 하이픈 제거는 서버가 한다(09 S-10, 08 8.1 32).
// P1-보완 02-2(chagok-docs#317): 사업자등록번호 아래 「국세청 상태 확인」(60, 참고만), 주소 칸 아래 [주소 검색](59). 둘 다 칸 값을
// 대신하지 않는다 — 칸은 늘 직접 입력할 수 있고, 검색으로 고른 도로명주소는 칸에 들어간 뒤 사람이 상세주소를 이어 쓴다.
// props: idPrefix(칸 id 앞부분), values{field: string}, errorOf(field) → 문구|undefined, onChange(field, value), onBlur(field),
//        inDialog(정보 수정 모달 안이면 true — 주소 검색을 겹친 모달로 연다)

const SHOP_INFO_INPUTS = [
  { field: 'name', label: '정비소 이름', autoComplete: 'organization' },
  { field: 'phone', label: '정비소 연락처', inputMode: 'tel', autoComplete: 'off' },
  { field: 'brn', label: '사업자등록번호', inputMode: 'numeric', autoComplete: 'off', hint: '숫자 10자리, 하이픈은 넣어도 됩니다' },
  { field: 'shopAddress', label: '정비소 주소', autoComplete: 'off' },
]

export default function ShopInfoFields({ idPrefix, values, errorOf, onChange, onBlur, inDialog = false }) {
  const [searching, setSearching] = useState(false)
  const addressRef = useRef(null)

  return (
    <>
      {SHOP_INFO_INPUTS.map(({ field, label, hint, ...inputProps }) => (
        <div key={field} className="shop-info-field">
          <FormField id={`${idPrefix}-${field}`} label={label} required hint={hint} error={errorOf(field)}>
            <input
              ref={field === 'shopAddress' ? addressRef : undefined}
              type="text"
              value={values[field]}
              onChange={(event) => onChange(field, event.target.value)}
              onBlur={() => onBlur(field)}
              {...inputProps}
            />
          </FormField>
          {field === 'brn' && <BusinessStatusCheck brn={values.brn} onInvalid={() => onBlur('brn')} />}
          {field === 'shopAddress' && (
            <div className="shop-info-field__action">
              <Button variant="secondary" size="sm" onClick={() => setSearching(true)}>
                {ADDRESS_SEARCH_TEXT.open}
              </Button>
            </div>
          )}
        </div>
      ))}
      {searching && (
        <AddressSearchDialog
          stacked={inDialog}
          onClose={() => setSearching(false)}
          onPick={(roadAddress) => {
            onChange('shopAddress', `${roadAddress} `)
            setSearching(false)
            // 대화상자가 닫히며 연 버튼으로 초점이 돌아간 뒤, 상세주소를 이어 쓰도록 주소 칸 끝으로 옮긴다
            setTimeout(() => {
              const input = addressRef.current
              if (!input) return
              input.focus()
              input.setSelectionRange(input.value.length, input.value.length)
            }, 0)
          }}
        />
      )}
    </>
  )
}
