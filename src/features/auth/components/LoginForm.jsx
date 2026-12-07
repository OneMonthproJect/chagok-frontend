import { useRef, useState } from 'react'
import { createSubmitGuard } from '@/shared/lib/submitGuard'
import { adminLogin, login } from '../api'
import { ADMIN_LOGIN_LABEL, STAFF_LOGIN_LABEL, emptyFieldErrors, loginErrorMessage } from '../loginFlow'
import './LoginForm.css'

// S-01 로그인 카드 (09 S-01, 디자인 v3.0 S-01 상태 01~07).
// - 빈 칸으로 누르면 칸 아래 문구(상태 02), 실패는 버튼 아래 공통 문구 하나(상태 03), 요청 중 "로그인 중"(상태 04),
//   응답 없음은 연결 확인 문구(상태 05), 만료·로그아웃 안내는 notice로 받는다(상태 06·07).
// - 입력값은 컴포넌트 상태에만 둔다(브라우저 저장소에 두지 않음). 실패해도 입력값을 지우지 않는다 (05 POL-122).
// - Enter로도 보내고, 요청 중 두 번 보내지 않는다 (05 POL-120).
// - (P1) 403 ACCOUNT_INACTIVE, (P2 S6) 403 SHOP_SUSPENDED는 폼 아래 문구를 비운다 — client가 로그인 화면으로 다시 보내 notice(kind 'inactive'·'suspended')로 한 번만 보인다.
// - (P1) 「서비스 관리자 로그인」 전환 (09 S-01 💡, #128 31-b): admin이면 02, 아니면 01을 부른다. 칸·검사·실패 문구는 같다(08 02).
//   전환하면 아이디는 그대로 두고(POL-122) 비밀번호와 실패 문구는 지운다(#164 리뷰 — 다른 계정 종류로 비밀번호가 넘어가지 않게). 요청 중에는 바꾸지 않는다.
// 사용: <LoginForm mascotSrc={img} notice={{ kind: 'expired', message: '…' }} admin={false} onSwitchMode={() => ...} onSuccess={(res) => ...} />
//   mascotSrc: 카드 안 오른쪽 위(서비스명 옆)에 두는 마스코트 이미지(장식). 이미지 파일은 화면(pages)이 넘긴다.
//   카드 안의 파란 로봇 로고는 두지 않는다(#144 후속 — 같은 로고가 브라우저 탭 파비콘이다). ChagokLogo는 메뉴·관리자 머리에서 쓴다.
//   onSwitchMode가 없으면 전환 버튼을 그리지 않는다(S-01은 관리자 로그인 카드에서만 넘긴다 — 사장·정비사 카드에는 버튼 없음).
export default function LoginForm({ notice = null, mascotSrc = null, admin = false, onSwitchMode, onSuccess }) {
  const guardRef = useRef(null)
  if (guardRef.current === null) guardRef.current = createSubmitGuard()
  const [loginId, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)

  function handleSubmit(event) {
    event.preventDefault()
    if (guardRef.current.isPending()) return
    const empty = emptyFieldErrors(loginId, password)
    setFieldErrors(empty)
    if (empty.loginId || empty.password) return

    setPending(true)
    setError(null)
    guardRef.current
      .run(() => (admin ? adminLogin : login)({ loginId: loginId.trim(), password }))
      .then((response) => onSuccess?.(response))
      .catch((e) => setError(loginErrorMessage(e)))
      .finally(() => setPending(false))
  }

  function change(setter, field) {
    return (event) => {
      setter(event.target.value)
      if (fieldErrors[field]) setFieldErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  return (
    <form className="login-card" onSubmit={handleSubmit} noValidate aria-busy={pending}>
      <div className="login-card__head">
        <div className="login-card__brand">
          <h1 className="login-card__title">차곡</h1>
          <p className="login-card__title-en" lang="en">CHAGOK</p>
          <p className="login-card__caption">{admin ? ADMIN_LOGIN_LABEL : '정비 기록을 차곡차곡, 다음 방문까지'}</p>
        </div>
        {mascotSrc && (
          // 로그인 화면에서 가장 큰 그림(LCP)이라 먼저 받게 하고(fetchpriority), 크기를 적어 자리가 흔들리지 않게 한다(CLS)
          <span className="login-card__mascot" aria-hidden="true">
            <img src={mascotSrc} alt="" width="132" height="132" fetchPriority="high" decoding="async" />
          </span>
        )}
      </div>

      {notice && (
        <p className={`login-notice${notice.kind === 'logout' ? ' login-notice--logout' : ''}`} role="status">
          {notice.message}
        </p>
      )}

      <div className="login-card__fields">
        <div className={`login-field${fieldErrors.loginId ? ' is-error' : ''}`}>
          <label htmlFor="login-id">아이디</label>
          <input
            id="login-id"
            name="loginId"
            autoComplete="username"
            placeholder="아이디를 입력해 주세요"
            value={loginId}
            onChange={change(setLoginId, 'loginId')}
            aria-invalid={fieldErrors.loginId ? 'true' : 'false'}
            aria-describedby={fieldErrors.loginId ? 'login-id-error' : undefined}
          />
          {fieldErrors.loginId && <span id="login-id-error" className="login-field__error">⚠ {fieldErrors.loginId}</span>}
        </div>

        <div className={`login-field${fieldErrors.password ? ' is-error' : ''}`}>
          <label htmlFor="login-pw">비밀번호</label>
          <div className="login-field__password">
            <input
              id="login-pw"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="비밀번호를 입력해 주세요"
              value={password}
              onChange={change(setPassword, 'password')}
              aria-invalid={fieldErrors.password ? 'true' : 'false'}
              aria-describedby={fieldErrors.password ? 'login-pw-error' : undefined}
            />
            <button
              type="button"
              className="login-field__toggle"
              aria-pressed={showPassword}
              aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
              onClick={() => setShowPassword((v) => !v)}
            >
              <EyeIcon />
              <span>{showPassword ? '숨기기' : '보기'}</span>
            </button>
          </div>
          {fieldErrors.password && <span id="login-pw-error" className="login-field__error">⚠ {fieldErrors.password}</span>}
        </div>
      </div>

      <button type="submit" className="login-submit" disabled={pending} aria-busy={pending}>
        {pending && <i className="login-submit__spinner" aria-hidden="true" />}
        {pending ? '로그인 중' : '로그인'}
      </button>

      {error && <p className="login-error" role="alert">{error}</p>}

      {onSwitchMode && (
        <button
          type="button"
          className="login-switch"
          disabled={pending}
          onClick={() => {
            setError(null)
            setFieldErrors({})
            setPassword('')
            onSwitchMode()
          }}
        >
          {admin ? STAFF_LOGIN_LABEL : ADMIN_LOGIN_LABEL}
        </button>
      )}
    </form>
  )
}

function EyeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  )
}
