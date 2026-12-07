import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import LoginForm from '@/features/auth/components/LoginForm.jsx'
import PasswordChangeStep from '@/features/auth/components/PasswordChangeStep.jsx'
import TermsAgreementStep from '@/features/auth/components/TermsAgreementStep.jsx'
import ShopOnboardingStep from '@/features/shop/components/ShopOnboardingStep.jsx'
import { logout } from '@/features/auth/api'
import { isAdminReturn, isOnboardingRedirect, loginNotice, returnPath } from '@/features/auth/loginFlow'
import { nextOnboardingStep } from '@/features/auth/onboardingFlow'
import { useOnboardingStep } from '@/features/auth/useOnboardingStep'
import { onUnauthorized } from '@/shared/api/client'
import { getAccountKind } from '@/shared/lib/tokenStore'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { PATHS } from '@/app/paths'
import repairShopImage from './assets/login-repair-shop.webp'
import mascotImage from './assets/login-mascot-wrench.webp'
import './LoginPage.css'

// S-01 로그인 (09 S-01, D-68, 디자인 v3.0 S-01). 넓은 화면은 왼쪽 브랜드 영역 + 오른쪽 로그인 카드, 1023px 이하는 카드만(#144).
// - 성공: state.from(로그인 가드·401 처리가 넘긴 원래 화면)이 있으면 그곳, 없으면 홈(S-02).
// - 안내: 401 만료(reason='expired'), 로그아웃(reason='logout', 앱 골격 #17이 넘김), (P1) 비활성 계정(reason='inactive'), (P2 S6) 정지 정비소(reason='suspended')
// - (P1) 단계 (09 S-01, 08 0.6): 로그인 성공 또는 이미 토큰이 있으면 03을 불러 남은 단계를 이 화면 안에서 보인다(새 라우트 없음).
//   비밀번호 변경 → (사장이면) 약관 동의 → S-02. 단계를 거쳤으면 from이 아니라 S-02로 간다(09 S-01). 단계 도중 로그아웃은 항상 가능.
//   403 PASSWORD_CHANGE_REQUIRED·TERMS_AGREEMENT_REQUIRED로 보내져 왔는데(reason='onboarding') 03이 남은 단계가 없다고 하면
//   자동으로 다시 보내지 않고 사람이 「홈으로」를 누르게 한다(서버 응답이 엇갈릴 때 S-01↔S-02 반복 이동을 막음).
// - (P1) 「서비스 관리자 로그인」 전환 (09 S-01 💡, 08 02, #128 31-b): 같은 카드에서 02로 로그인하고 S-10으로 간다. 03·단계는 거치지 않는다.
//   돌아갈 곳(from)이 관리자 화면이면(관리자 화면의 401·다른 탭 로그아웃·로그아웃) 관리자 로그인으로 연다(#128 결정 3).
//   사람이 전환한 값은 이번 S-01 이동(location.key) 동안만 쓴다. 이미 관리자 토큰이 있으면 S-10으로 바로.
//   사장·정비사 로그인 카드에는 「서비스 관리자 로그인」 버튼을 두지 않는다 — 관리자는 S-10 주소(/admin)로 들어와 관리자 로그인으로 연다.
//   관리자 로그인 카드의 「정비소 계정으로 로그인」(되돌아가기)은 남긴다.
// - 이미지: design/improved-v3.0/prototype/의 정비소 사진·마스코트(렌치)를 이 화면 전용으로 복사해 쓴다.
//   글꼴 Pretendard는 공통 토큰(#18)이 정할 때까지 설치된 경우에만 쓰이고, 없으면 시스템 글꼴.

// 약관 전문은 법률 검토 전이다(04 F-AUTH-04, chagok-docs#245). 확정 전에는 확정되지 않은 문구임을 드러낸다(09 S-01) 💡.
// 전문·개인정보 처리방침 주소가 정해지면 TermsAgreementStep의 terms·privacyHref로 넘긴다(#128 ❓).
const TERMS_DRAFT_NOTICE = '약관 전문은 법률 검토 전이라 아직 확정되지 않았습니다. 확정되면 이 화면에서 전문을 볼 수 있습니다.'
const NO_STEP_LEFT_MESSAGE = '남은 확인 단계가 없습니다. 홈으로 이동해 주세요.' // 💡

export default function LoginPage() {
  const location = useLocation()
  const navigate = useNavigate()
  // 로그인 성공·로그아웃 때 다시 그리기 위한 값(토큰 자체는 tokenStore에만 있다)
  const [session, setSession] = useState(0)
  // 로그인 한 번·S-01 이동 한 번. 바뀌면 앞 계정의 03 응답·지난 단계 표시를 쓰지 않는다
  const sessionKey = `${location.key}:${session}`
  // 이번 sessionKey에서 단계를 하나라도 마쳤으면 from이 아니라 S-02로 (09 S-01). 로그아웃 뒤 늦게 온 24 응답은 다른 키라 무시된다
  const [passedKey, setPassedKey] = useState(null)
  const passedStep = passedKey === sessionKey
  const target = returnPath(location.state, PATHS.LOGIN)
  const kind = getAccountKind()
  const loggedIn = kind !== null
  // 서비스 관리자 토큰은 03이 403이라 부르지 않는다(08 0.1 공통 오류)
  const onboarding = useOnboardingStep(kind === 'staff', sessionKey)
  // 사람이 고른 로그인 종류 { key, admin }. 다른 S-01 이동(location.key)에서는 from으로 다시 정한다
  const [modeChoice, setModeChoice] = useState(null)
  const adminMode = modeChoice?.key === location.key ? modeChoice.admin : isAdminReturn(location.state, PATHS.LOGIN, PATHS.ADMIN)
  // 다시 부르는 동안에도 직전 단계를 그대로 보인다(같은 sessionKey의 data만 남음 — 비밀번호를 바꾼 뒤 03 재호출 사이)
  const step = nextOnboardingStep(onboarding.data)

  // 이미 S-01에 있을 때 온 단계 403(onboarding): 로그인 가드는 이동하지 않으므로(#285) 같은 화면에서 03만 다시 부른다.
  // 같은 sessionKey라 직전 단계 화면과 입력값이 남는다(05 POL-122). 03을 기다리는 중에 온 403은 그 응답으로 충분해 다시 부르지 않는다
  const onboardingRef = useRef(onboarding)
  useEffect(() => {
    onboardingRef.current = onboarding
  }, [onboarding])
  useEffect(
    () => onUnauthorized((reason) => {
      if (reason === 'onboarding' && onboardingRef.current.status !== 'loading') onboardingRef.current.reload()
    }),
    [],
  )

  const handleLogout = () => {
    logout()
    setSession((n) => n + 1)
    navigate(PATHS.LOGIN, { replace: true, state: { reason: 'logout' } })
  }

  if (kind === 'admin') return <Navigate to={PATHS.ADMIN} replace />

  let content
  if (!loggedIn) {
    content = (
      <LoginForm
        mascotSrc={mascotImage}
        notice={loginNotice(location.state)}
        admin={adminMode}
        onSwitchMode={adminMode ? () => setModeChoice({ key: location.key, admin: false }) : undefined}
        onSuccess={() => setSession((n) => n + 1)}
      />
    )
  } else if (step === 'password') {
    content = (
      <PasswordChangeStep
        onChanged={() => {
          setPassedKey(sessionKey)
          onboarding.reload()
        }}
      />
    )
  } else if (step === 'terms') {
    content = (
      <TermsAgreementStep
        termsVersion={onboarding.data?.termsVersion ?? null}
        draftNotice={TERMS_DRAFT_NOTICE}
        onAgreed={() => navigate(PATHS.HOME, { replace: true })}
        onVersionMismatch={onboarding.reload}
      />
    )
  } else if (step === 'shopProfile') {
    // P2-E1 08 0.6 새 5번(사장만): 사업장 필수정보·운영시간을 저장해 서버가 완료라고 하면 [시작하기] → 03 다시 읽기 → 단계 없음이면 S-02
    content = (
      <ShopOnboardingStep
        onDone={() => {
          setPassedKey(sessionKey)
          onboarding.reload()
        }}
      />
    )
  } else if (onboarding.status !== 'success') {
    content = null // 03 응답을 기다리는 중, 또는 아래 오류 안내만
  } else if (isOnboardingRedirect(location.state) && !passedStep) {
    content = (
      <div className="login-card login-page__notice">
        <p>{NO_STEP_LEFT_MESSAGE}</p>
        <Button onClick={() => navigate(PATHS.HOME, { replace: true })}>홈으로</Button>
      </div>
    )
  } else {
    return <Navigate to={passedStep ? PATHS.HOME : (target ?? PATHS.HOME)} replace />
  }

  return (
    <main className="login-page">
      <div className="login-page__frame">
        {/* 왼쪽 브랜드 패널(플랫 스플릿, #144 후속): 배지 → 소제목·헤드라인·설명 → 정비소 그림. 그림 위 조명 층은 꾸밈이라 보조기기에서 숨긴다 */}
        <section className="login-visual" aria-hidden="true">
          <div className="login-visual__note"><i />정비 기록부터 다음 방문까지</div>
          <div className="login-visual__copy">
            <span>SMART GARAGE CRM</span>
            <h2>차곡 쌓이는 기록,<br />놓치지 않는 고객 관리.</h2>
            <p>정비 이력과 재점검 일정을 한눈에 관리하세요.</p>
          </div>
          <div className="login-visual__shop">
            <div className="login-visual__art">
              <img className="login-visual__image" src={repairShopImage} alt="" width="1280" height="1024" loading="lazy" decoding="async" />
              <span className="login-visual__dim" />
              <span className="login-visual__glow login-visual__glow--room" />
              <span className="login-visual__glow login-visual__glow--strip login-visual__glow--strip-l" />
              <span className="login-visual__glow login-visual__glow--strip login-visual__glow--strip-r" />
              <span className="login-visual__glow login-visual__glow--eave login-visual__glow--eave-1" />
              <span className="login-visual__glow login-visual__glow--eave login-visual__glow--eave-2" />
              <span className="login-visual__glow login-visual__glow--eave login-visual__glow--eave-3" />
              <span className="login-visual__glow login-visual__glow--side login-visual__glow--side-l" />
              <span className="login-visual__glow login-visual__glow--side login-visual__glow--side-r" />
            </div>
          </div>
        </section>
        <section className="login-page__form" aria-busy={onboarding.status === 'loading'}>
          {onboarding.status === 'error' && (
            <div className="login-page__error">
              <ErrorNotice error={onboarding.error} onRetry={onboarding.reload} />
            </div>
          )}
          {content}
          {loggedIn && (
            <button type="button" className="login-page__logout" onClick={handleLogout}>
              로그아웃
            </button>
          )}
        </section>
      </div>
      <p className="login-page__footer">© 2026 ChaGok</p>
    </main>
  )
}
