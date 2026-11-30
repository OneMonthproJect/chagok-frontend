import { useLayoutEffect, useRef, useState } from 'react'
import { createSubmitGuard } from '@/shared/lib/submitGuard'
import { NEW_PASSWORD_HINT } from '@/shared/lib/accountRules'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { changePassword } from '../api'
import { passwordFieldError, passwordSubmitDisabled, passwordSubmitFailure } from '../onboardingFlow'
import './LoginForm.css'
import './OnboardingSteps.css'

// S-01 비밀번호 변경 단계 (P1, F-AUTH-03, 09 S-01, 08 24, chagok-frontend#128).
// - 칸 3개: 현재(임시) 비밀번호 · 새 비밀번호(중립 도움말) · 새 비밀번호 확인.
// - 오류는 칸을 벗어날 때(blur) 보이고, 보인 뒤에는 입력마다 다시 검사해 맞는 순간 지운다. 문구는 aria-describedby로 잇고 aria-invalid.
// - 칸마다 표시/숨김 토글(aria-label 「비밀번호 보기」/「비밀번호 숨기기」, aria-pressed). 토글해도 입력값·커서 유지.
// - 버튼 비활성 4조건(빈 칸·조합·확인 불일치·요청 중). 두 번 눌러도 요청 하나(POL-120).
// - 실패: 400 fieldErrors는 그 칸에(로그아웃하지 않음), 그 밖(500·네트워크)은 위 공통 안내 + 수동 다시 시도(POL-125). 값은 지우지 않는다.
// - 성공: 버튼을 다시 켜지 않는다(03 재호출 사이 재요청 방지). 「비밀번호를 바꿨습니다.」를 알리고 onChanged() — 다음 단계는 화면이 03을 다시 불러 정한다(여기서 판단하지 않음).
// - 입력값은 컴포넌트 상태에만 둔다(브라우저 저장소·로그에 두지 않음, POL-148).
// 사용: <PasswordChangeStep onChanged={() => me.reload()} />  (단계 가드·라우팅 연결은 별도 L3 작업)
const FIELDS = [
  { key: 'currentPassword', label: '현재(임시) 비밀번호', autoComplete: 'current-password' },
  { key: 'newPassword', label: '새 비밀번호', autoComplete: 'new-password', hint: NEW_PASSWORD_HINT },
  { key: 'confirmPassword', label: '새 비밀번호 확인', autoComplete: 'new-password' },
]

export default function PasswordChangeStep({ onChanged }) {
  const guardRef = useRef(null)
  if (guardRef.current === null) guardRef.current = createSubmitGuard()
  const [values, setValues] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [errors, setErrors] = useState({}) // 화면 규칙(blur 검사) 오류
  const [serverErrors, setServerErrors] = useState({}) // 24의 400 fieldErrors — 그 칸 값을 바꿀 때만 지운다
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState(null)
  const [done, setDone] = useState(false)

  const validate = (field, next) => {
    const message = passwordFieldError(field, next)
    setErrors((prev) => ({ ...prev, [field]: message }))
  }

  const change = (field) => (event) => {
    const next = { ...values, [field]: event.target.value }
    setValues(next)
    if (serverErrors[field]) setServerErrors((prev) => ({ ...prev, [field]: undefined }))
    // 오류가 보인 칸은 입력마다 다시 검사. 새 비밀번호를 고치면 이미 오류가 보인 확인 칸도 다시 본다
    if (errors[field] !== undefined) validate(field, next)
    if (field === 'newPassword' && errors.confirmPassword !== undefined) validate('confirmPassword', next)
  }

  const blur = (field) => () => validate(field, values)

  const submit = (event) => {
    event.preventDefault()
    if (done || passwordSubmitDisabled(values, pending) || guardRef.current.isPending()) return
    setPending(true)
    setNotice(null)
    guardRef.current
      .run(() => changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword }))
      .then(() => {
        setDone(true)
        onChanged?.()
      })
      .catch((e) => {
        const failure = passwordSubmitFailure(e)
        setServerErrors(failure.fieldErrors)
        setNotice(failure.notice)
      })
      .finally(() => setPending(false))
  }

  return (
    <form className="login-card onboarding-step" onSubmit={submit} noValidate aria-busy={pending} aria-labelledby="pw-step-title">
      <h1 id="pw-step-title" className="login-card__title">비밀번호 변경</h1>
      {notice && <ErrorNotice error={notice} onRetry={() => submit({ preventDefault() {} })} />}
      {done && <p className="onboarding-step__done" role="status">비밀번호를 바꿨습니다.</p>}

      <div className="login-card__fields">
        {FIELDS.map((f) => (
          <PasswordField
            key={f.key}
            id={`pw-step-${f.key}`}
            label={f.label}
            hint={f.hint}
            autoComplete={f.autoComplete}
            value={values[f.key]}
            error={serverErrors[f.key] ?? errors[f.key]}
            onChange={change(f.key)}
            onBlur={blur(f.key)}
          />
        ))}
      </div>

      <button type="submit" className="login-submit" disabled={done || passwordSubmitDisabled(values, pending)} aria-busy={pending}>
        {pending && <i className="login-submit__spinner" aria-hidden="true" />}
        {pending ? '변경 중' : '비밀번호 변경'}
      </button>
    </form>
  )
}

// 비밀번호 칸 하나 + 표시/숨김 토글. 아래 한 줄은 오류 > 도움말 중 하나.
function PasswordField({ id, label, hint, autoComplete, value, error, onChange, onBlur }) {
  const inputRef = useRef(null)
  const selectionRef = useRef(null)
  const [visible, setVisible] = useState(false)
  const messageId = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  // type을 바꾸면 브라우저가 커서 위치를 잃을 수 있어, 바꾸기 전 위치를 되돌린다(값은 React 상태라 그대로)
  useLayoutEffect(() => {
    const saved = selectionRef.current
    if (saved && inputRef.current) {
      inputRef.current.setSelectionRange(saved.start, saved.end)
      selectionRef.current = null
    }
  }, [visible])

  const toggle = () => {
    const input = inputRef.current
    if (input) selectionRef.current = { start: input.selectionStart ?? value.length, end: input.selectionEnd ?? value.length }
    setVisible((v) => !v)
  }

  return (
    <div className={`login-field${error ? ' is-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="login-field__password">
        <input
          ref={inputRef}
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={messageId}
        />
        <button
          type="button"
          className="login-field__toggle"
          aria-pressed={visible}
          aria-label={visible ? '비밀번호 숨기기' : '비밀번호 보기'}
          onClick={toggle}
        >
          <span>{visible ? '숨기기' : '보기'}</span>
        </button>
      </div>
      {error && <span id={`${id}-error`} className="login-field__error">⚠ {error}</span>}
      {!error && hint && <span id={`${id}-hint`} className="onboarding-step__hint">{hint}</span>}
    </div>
  )
}
