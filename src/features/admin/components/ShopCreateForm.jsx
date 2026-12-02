import { useRef, useState } from 'react'
import { NETWORK_ERROR } from '@/shared/api/client'
import { createSubmitGuard } from '@/shared/lib/submitGuard'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import { createShop } from '../api'
import {
  EMPTY_SHOP_FORM,
  LOGIN_ID_HINT,
  TEMP_PASSWORD_HINT,
  TEMP_PASSWORD_NOTICE,
  shopCreateBody,
  shopFieldError,
  shopFormErrors,
  shopSubmitFailure,
} from '../shopFlow'
import ShopInfoFields from './ShopInfoFields.jsx'
import './admin.css'

// S-10 정비소 개설 (09 S-10, 04 F-ADM-01, 08 8.1 32): 정비소 정보(이름·연락처·사업자등록번호·정비소 주소) + 사장(아이디·이름·임시 비밀번호).
// - 오류는 칸을 벗어날 때(blur) 보이고, 보인 뒤에는 입력마다 다시 검사한다(09 S-01·S-10). 문구는 aria-describedby, 칸은 aria-invalid(FormField).
// - [개설]을 누르면 모든 칸을 검사해 오류가 있으면 보내지 않는다. 두 번 눌러도 요청 하나(POL-120).
// - 실패: 400 fieldErrors는 그 칸에, 409 CONFLICT(사장 아이디 중복)는 아이디 칸에(09 S-10), 그 밖은 위 공통 안내. 값은 지우지 않는다(POL-121).
// - 성공: onCreated(응답, 정비소 이름)을 부르고 입력을 비운다. 임시 비밀번호는 다시 보여 주지 않는다(D-60 A03) — 별도 채널 전달 안내는 칸 아래에 늘 보인다.
// - 사업자등록번호는 숫자·하이픈 입력을 허용하고 입력한 그대로 보인다. 하이픈 제거는 서버가 한다(09 S-10, 08 8.1 32).
// - 입력값은 컴포넌트 상태에만 둔다(브라우저 저장소·로그에 두지 않음, POL-148).

// 정비소 정보 칸 4개는 정보 수정 모달(54)과 같은 ShopInfoFields로 그린다(id는 그대로 shop-<칸 이름>)
const OWNER_FIELDS = [
  { field: 'owner.loginId', label: '사장 아이디', autoComplete: 'off', hint: LOGIN_ID_HINT },
  { field: 'owner.name', label: '사장 이름', autoComplete: 'off' },
]
const PASSWORD_FIELD = 'owner.temporaryPassword'

// onUnknownResult(): 32가 응답 없이 끝났을 때(만들어졌는지 모름) — 화면이 31을 다시 불러 목록에서 확인하게 한다
export default function ShopCreateForm({ onCreated, onCancel, onUnknownResult }) {
  const guardRef = useRef(null)
  if (guardRef.current === null) guardRef.current = createSubmitGuard()
  const [values, setValues] = useState(EMPTY_SHOP_FORM)
  const [errors, setErrors] = useState({}) // 화면 검사(blur) 오류
  const [serverErrors, setServerErrors] = useState({}) // 32 fieldErrors·409 — 그 칸 값을 바꿀 때만 지운다
  const [notice, setNotice] = useState(null)
  const [pending, setPending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const change = (field) => (event) => setField(field, event.target.value)
  const setField = (field, value) => {
    const next = { ...values, [field]: value }
    setValues(next)
    if (serverErrors[field]) setServerErrors((prev) => ({ ...prev, [field]: undefined }))
    if (errors[field] !== undefined) setErrors((prev) => ({ ...prev, [field]: shopFieldError(field, next[field]) }))
  }
  const blur = (field) => () => setErrors((prev) => ({ ...prev, [field]: shopFieldError(field, values[field]) }))

  const submit = (event) => {
    event.preventDefault()
    if (guardRef.current.isPending()) return
    const found = shopFormErrors(values)
    if (Object.keys(found).length > 0) {
      setErrors(found)
      return
    }
    setPending(true)
    setNotice(null)
    guardRef.current
      .run(() => createShop(shopCreateBody(values)))
      .then((data) => {
        const name = values.name.trim()
        setValues(EMPTY_SHOP_FORM)
        setErrors({})
        setServerErrors({})
        onCreated?.(data, name)
      })
      .catch((e) => {
        const failure = shopSubmitFailure(e)
        setServerErrors(failure.fieldErrors)
        setNotice(failure.notice)
        // 응답 없음: 만들어졌는지 모르므로 다시 보내지 않고, 화면이 목록을 한 번 다시 불러 사람이 확인하게 한다(POL-125)
        if (e?.code === NETWORK_ERROR) onUnknownResult?.()
      })
      .finally(() => setPending(false))
  }

  const field = ({ field: key, label, hint, ...inputProps }) => (
    <FormField key={key} id={`shop-${key}`} label={label} required hint={hint} error={serverErrors[key] ?? errors[key]}>
      <input type="text" value={values[key]} onChange={change(key)} onBlur={blur(key)} {...inputProps} />
    </FormField>
  )

  return (
    <form className="shop-form" onSubmit={submit} noValidate aria-busy={pending} aria-labelledby="shop-form-title">
      <h2 id="shop-form-title" className="shop-form__title">정비소 개설</h2>
      {notice && <ErrorNotice error={notice} onRetry={() => submit({ preventDefault() {} })} />}
      <fieldset className="shop-form__group">
        <legend>정비소 정보</legend>
        <ShopInfoFields
          idPrefix="shop"
          values={values}
          errorOf={(key) => serverErrors[key] ?? errors[key]}
          onChange={setField}
          onBlur={(key) => blur(key)()}
        />
      </fieldset>
      <fieldset className="shop-form__group">
        <legend>사장 계정</legend>
        {OWNER_FIELDS.map(field)}
        <FormField
          id="shop-owner.temporaryPassword"
          label="임시 비밀번호"
          required
          hint={TEMP_PASSWORD_HINT}
          error={serverErrors[PASSWORD_FIELD] ?? errors[PASSWORD_FIELD]}
        >
          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={values[PASSWORD_FIELD]}
            onChange={change(PASSWORD_FIELD)}
            onBlur={blur(PASSWORD_FIELD)}
          />
        </FormField>
        <button
          type="button"
          className="shop-form__toggle"
          aria-pressed={showPassword}
          aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
          onClick={() => setShowPassword((v) => !v)}
        >
          {showPassword ? '숨기기' : '보기'}
        </button>
        <p className="shop-form__notice">{TEMP_PASSWORD_NOTICE}</p>
      </fieldset>
      <div className="shop-form__actions">
        {onCancel && (
          <Button variant="secondary" disabled={pending} onClick={onCancel}>
            취소
          </Button>
        )}
        <Button type="submit" loading={pending} pendingText="개설 중…">
          개설
        </Button>
      </div>
    </form>
  )
}
