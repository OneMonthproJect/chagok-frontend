import { useId, useRef, useState } from 'react'
import { createSubmitGuard } from '@/shared/lib/submitGuard'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { agreeTerms } from '../api'
import { isTermsVersionMismatch } from '../onboardingFlow'
import './LoginForm.css'
import './OnboardingSteps.css'

// S-01 약관 동의 단계 (P1, 사장만, F-AUTH-04, 09 S-01, 08 52, chagok-frontend#128).
// - 약관 영역(스크롤) + 현재 버전(03 termsVersion), 「[필수] 차곡 서비스 이용약관에 동의합니다」 체크박스(기본 미선택, 라벨로도 체크),
//   개인정보 처리방침은 별도 링크·고지(체크박스와 묶지 않음 — 고지이지 동의 대상이 아님), 「동의하고 시작하기」(체크 전·요청 중 비활성).
// - 52가 성공해야 onAgreed(). 400(버전 불일치)이면 onVersionMismatch()로 화면이 03을 다시 부르고, 새 버전이 오면 체크가 풀린다(다시 체크).
//   그 밖의 실패는 공통 안내 + 수동 다시 시도(POL-125).
// - 약관 전문·처리방침 주소·「확정 전」 표시 문구는 법률 검토·PM 결정 전이라(04 F-AUTH-04, 09 S-01, #128 ❓) 이 컴포넌트가 정하지 않고 화면이 넘긴다.
//   terms가 없으면 약관 영역은 비워 두지 않고 draftNotice만 보인다. 최종 약관처럼 보이지 않게 하는 것은 화면 몫(09 S-01).
// 사용: <TermsAgreementStep termsVersion={me.termsVersion} terms={…} draftNotice="…" privacyHref="…" privacyNotice="…"
//         onAgreed={() => navigate(S-02)} onVersionMismatch={() => me.reload()} />
export default function TermsAgreementStep({ termsVersion, terms = null, draftNotice, privacyHref, privacyNotice, onAgreed, onVersionMismatch }) {
  const checkboxId = useId()
  const termsId = useId()
  const guardRef = useRef(null)
  if (guardRef.current === null) guardRef.current = createSubmitGuard()
  const [agreedVersion, setAgreedVersion] = useState(null) // 체크한 버전. 03이 새 버전을 주면 자동으로 풀린다
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState(null)
  // 버전이 없으면(03을 아직 못 받음) 체크·요청하지 않는다
  const checked = Boolean(termsVersion) && agreedVersion === termsVersion

  const submit = (event) => {
    event?.preventDefault()
    if (!checked || pending || guardRef.current.isPending()) return
    setPending(true)
    setNotice(null)
    guardRef.current
      .run(() => agreeTerms({ termsVersion }))
      .then(() => onAgreed?.())
      .catch((e) => {
        setNotice(e)
        if (isTermsVersionMismatch(e)) {
          setAgreedVersion(null)
          onVersionMismatch?.()
        }
      })
      .finally(() => setPending(false))
  }

  return (
    <form className="login-card onboarding-step" onSubmit={submit} noValidate aria-busy={pending} aria-labelledby="terms-step-title">
      <h1 id="terms-step-title" className="login-card__title">서비스 이용약관 동의</h1>
      {notice && <ErrorNotice error={notice} onRetry={isTermsVersionMismatch(notice) ? undefined : () => submit()} />}

      <section className="onboarding-step__terms" aria-labelledby={termsId}>
        <p id={termsId} className="onboarding-step__terms-head">
          차곡 서비스 이용약관 <span className="onboarding-step__version">버전 {termsVersion}</span>
        </p>
        {draftNotice && <p className="onboarding-step__draft" role="note">{draftNotice}</p>}
        {terms && (
          <div className="onboarding-step__terms-body" tabIndex={0} aria-label="서비스 이용약관 전문">
            {terms}
          </div>
        )}
      </section>

      <div className="onboarding-step__check">
        <input
          id={checkboxId}
          type="checkbox"
          checked={checked}
          disabled={!termsVersion}
          onChange={(e) => setAgreedVersion(e.target.checked ? termsVersion : null)}
        />
        <label htmlFor={checkboxId}>[필수] 차곡 서비스 이용약관에 동의합니다</label>
      </div>

      {(privacyHref || privacyNotice) && (
        <p className="onboarding-step__privacy">
          {privacyNotice}
          {privacyNotice && privacyHref && ' '}
          {privacyHref && (
            <a href={privacyHref} target="_blank" rel="noreferrer">
              개인정보 처리방침
            </a>
          )}
        </p>
      )}

      <button type="submit" className="login-submit" disabled={!checked || pending} aria-busy={pending}>
        {pending && <i className="login-submit__spinner" aria-hidden="true" />}
        {pending ? '처리 중' : '동의하고 시작하기'}
      </button>
    </form>
  )
}
