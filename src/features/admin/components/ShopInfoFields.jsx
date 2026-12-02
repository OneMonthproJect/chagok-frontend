import FormField from '@/shared/ui/FormField.jsx'

// S-10 정비소 정보 칸 4개(이름·연락처·사업자등록번호·주소) — 개설 폼(32)과 정보 수정 모달(54, chagok-docs#301)이 함께 쓴다.
// 칸 이름은 요청 필드 그대로(서버 fieldErrors[].field와 같은 키). 검사·문구는 shopFlow.shopFieldError 한 곳이고, 이 컴포넌트는 그리기만 한다.
// 사업자등록번호는 숫자·하이픈 입력을 허용하고 입력한 그대로 보인다. 하이픈 제거는 서버가 한다(09 S-10, 08 8.1 32).
// props: idPrefix(칸 id 앞부분), values{field: string}, errorOf(field) → 문구|undefined, onChange(field, value), onBlur(field)

const SHOP_INFO_INPUTS = [
  { field: 'name', label: '정비소 이름', autoComplete: 'organization' },
  { field: 'phone', label: '정비소 연락처', inputMode: 'tel', autoComplete: 'off' },
  { field: 'brn', label: '사업자등록번호', inputMode: 'numeric', autoComplete: 'off', hint: '숫자 10자리, 하이픈은 넣어도 됩니다' },
  { field: 'shopAddress', label: '정비소 주소', autoComplete: 'off' },
]

export default function ShopInfoFields({ idPrefix, values, errorOf, onChange, onBlur }) {
  return SHOP_INFO_INPUTS.map(({ field, label, hint, ...inputProps }) => (
    <FormField key={field} id={`${idPrefix}-${field}`} label={label} required hint={hint} error={errorOf(field)}>
      <input
        type="text"
        value={values[field]}
        onChange={(event) => onChange(field, event.target.value)}
        onBlur={() => onBlur(field)}
        {...inputProps}
      />
    </FormField>
  ))
}
