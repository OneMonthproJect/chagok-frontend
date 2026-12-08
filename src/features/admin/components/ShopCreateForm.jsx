import { useRef, useState } from 'react'
import { NETWORK_ERROR } from '@/shared/api/client'
import { createSubmitGuard } from '@/shared/lib/submitGuard'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import { createShop, listShops } from '../api'
import {
  CREATE_UNKNOWN_TEXT as U,
  EMPTY_SHOP_CREATE_FORM,
  LOGIN_ID_HINT,
  TEMP_PASSWORD_HINT,
  TEMP_PASSWORD_NOTICE,
  errorFieldOf,
  hasShopNamed,
  shopCreateBody,
  shopFormErrors,
  shopFormFieldError,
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

// - 응답 없음(NETWORK_ERROR, 만들어졌는지 모름): [다시 시도]를 보이지 않고 31을 한 번 불러 같은 이름이 있는지 이 화면에서 알린다.
//   입력은 그대로 두고, 다시 개설할지는 사람이 [개설]로 정한다(POL-121·125 — 32 자동 재전송 없음). 31 실패면 사람이 누르는 [다시 확인].
// onCreated(응답, 이름), onCancel()(목록으로 — 같은 이름이 있을 때 「목록에서 보기」도 이것)
export default function ShopCreateForm({ onCreated, onCancel }) {
  const guardRef = useRef(null)
  if (guardRef.current === null) guardRef.current = createSubmitGuard()
  const checkSeq = useRef(0) // 늦게 온 31 응답이 새 개설 결과를 덮지 않게
  const [unknown, setUnknown] = useState(null) // { name, status: checking|found|notFound|error }
  const [values, setValues] = useState(EMPTY_SHOP_CREATE_FORM)
  const [errors, setErrors] = useState({}) // 화면 검사(blur) 오류
  const [serverErrors, setServerErrors] = useState({}) // 32 fieldErrors·409 — 그 칸 값을 바꿀 때만 지운다
  const [notice, setNotice] = useState(null)
  const [pending, setPending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const change = (field) => (event) => setField(field, event.target.value)
  // 상세주소는 주소 칸과 합쳐 검사하고 오류도 주소 칸에 보인다(errorFieldOf)
  const setField = (field, value) => {
    const next = { ...values, [field]: value }
    const target = errorFieldOf(field)
    setValues(next)
    if (serverErrors[target]) setServerErrors((prev) => ({ ...prev, [target]: undefined }))
    if (errors[target] !== undefined) setErrors((prev) => ({ ...prev, [target]: shopFormFieldError(target, next) }))
  }
  const blur = (field) => () => {
    const target = errorFieldOf(field)
    setErrors((prev) => ({ ...prev, [target]: shopFormFieldError(target, values) }))
  }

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
    checkSeq.current += 1
    setUnknown(null)
    guardRef.current
      .run(() => createShop(shopCreateBody(values)))
      .then((data) => {
        const name = values.name.trim()
        setValues(EMPTY_SHOP_CREATE_FORM)
        setErrors({})
        setServerErrors({})
        onCreated?.(data, name)
      })
      .catch((e) => {
        // 응답 없음: 만들어졌는지 모르므로 다시 보내지 않고, 31로 같은 이름이 있는지만 확인해 알린다(POL-125)
        if (e?.code === NETWORK_ERROR) {
          checkCreated(values.name.trim())
          return
        }
        const failure = shopSubmitFailure(e)
        setServerErrors(failure.fieldErrors)
        setNotice(failure.notice)
      })
      .finally(() => setPending(false))
  }

  // 31을 한 번 부른다(조회라 자동 재전송 금지 대상 아님). [다시 확인]도 사람이 누를 때만
  const checkCreated = (name) => {
    const seq = ++checkSeq.current
    setUnknown({ name, status: 'checking' })
    listShops().then(
      (shops) => {
        if (seq === checkSeq.current) setUnknown({ name, status: hasShopNamed(shops, name) ? 'found' : 'notFound' })
      },
      () => {
        if (seq === checkSeq.current) setUnknown({ name, status: 'error' })
      },
    )
  }

  const unknownNotice = unknown && {
    checking: { body: U.checking },
    found: { body: U.found(unknown.name), onRetry: onCancel, retryLabel: U.toList },
    notFound: { body: U.notFound(unknown.name) },
    error: { body: U.listError, onRetry: () => checkCreated(unknown.name), retryLabel: U.recheck },
  }[unknown.status]

  // 칸을 감싼 div는 넓은 화면(PC·태블릿)에서 2열 배치에 쓴다(shop-form__cell--<칸 이름>). 모바일은 1열 그대로
  const field = ({ field: key, label, hint, ...inputProps }) => (
    <div key={key} className={`shop-form__cell shop-form__cell--${key.replace('owner.', 'owner-')}`}>
      <FormField id={`shop-${key}`} label={label} required hint={hint} error={serverErrors[key] ?? errors[key]}>
        <input type="text" value={values[key]} onChange={change(key)} onBlur={blur(key)} {...inputProps} />
      </FormField>
    </div>
  )

  return (
    // 제목(「정비소 개설」)은 화면 머리(S-10 개설 화면 h1)가 단다
    <form className="shop-form" onSubmit={submit} noValidate aria-busy={pending} aria-label="정비소 개설">
      {notice && <ErrorNotice error={notice} onRetry={() => submit({ preventDefault() {} })} />}
      {unknownNotice && <ErrorNotice tone="warn" title={U.title} {...unknownNotice} />}
      {/* 개설 중에는 칸을 잠근다 — 늦게 온 409·fieldErrors가 바꾼 값에 붙거나, 성공 때 요청 뒤에 넣은 값까지 지우지 않게 */}
      <fieldset className="shop-form__group" disabled={pending}>
        <legend>정비소 정보</legend>
        <ShopInfoFields
          idPrefix="shop"
          values={values}
          errorOf={(key) => serverErrors[key] ?? errors[key]}
          onChange={setField}
          onBlur={(key) => blur(key)()}
        />
      </fieldset>
      <fieldset className="shop-form__group" disabled={pending}>
        <legend>사장 계정</legend>
        {OWNER_FIELDS.map(field)}
        <div className="shop-form__cell shop-form__cell--owner-password">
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
        </div>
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
