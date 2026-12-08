import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import { PROFILE_TEXT as T } from '../shopProfileFlow'
import { useBusinessHours, useShopProfile } from '../useShopData'
import BusinessHoursEditor from './BusinessHoursEditor.jsx'
import ShopProfileForm from './ShopProfileForm.jsx'
import './shop.css'

// S-01 최초 로그인 「사업장정보 확인」 단계 (P2-E1, 08 0.6 새 5번 — 비밀번호 변경·약관 동의 뒤, 사장만).
// - 단계에 들어오는지·끝났는지는 서버 판정(03 shopProfileRequired, 67 profileCompleted). 화면은 그 값을 보여 줄 뿐이고,
//   새로 고침·직접 주소·다른 API로 건너뛰어도 서버가 403 SHOP_PROFILE_REQUIRED로 막는다(client가 이 단계로 다시 보냄).
// - 이 단계에서 부르는 API는 허용 목록(03·67·68·69·70·73) 안의 것만 — 임시 휴무(71·72)는 설정에서.
// props: onDone() — 서버가 완료라고 하면(67 profileCompleted) 사람이 [시작하기]를 눌러 03을 다시 읽게 한다

export default function ShopOnboardingStep({ onDone }) {
  const profile = useShopProfile()
  const hours = useBusinessHours()
  const completed = profile.data?.profileCompleted === true

  return (
    <div className="login-card shop-onboarding">
      <h1 className="shop-onboarding__title">{T.onboardingTitle}</h1>
      <p className="shop-hint">{T.onboardingLead}</p>
      {(profile.status === 'error' || hours.status === 'error') && (
        <ErrorNotice error={profile.error ?? hours.error} onRetry={() => { profile.reload(); hours.reload() }} retryLabel={T.reload} />
      )}
      {/* 운영시간 저장 뒤 배경 67 재조회 실패: 폼은 그대로, 사람이 누를 때만 다시 확인(FE1-3) */}
      {profile.refreshError && (
        <p className="shop-notice shop-notice--warn" role="status">
          {T.profileRefreshFailed}
          <Button variant="secondary" size="sm" onClick={profile.refresh}>{T.refreshAgain}</Button>
        </p>
      )}
      {!profile.data && profile.status === 'loading' && <Skeleton shape="rows" />}
      {profile.data && profile.status === 'success' && (
        <section className="shop-section" aria-label={T.profileTitle}>
          <h2 className="shop-section__title">{T.profileTitle}</h2>
          <ShopProfileForm key={profile.reloads} profile={profile.data} onReload={profile.reload} onSaved={(saved) => profile.replace(saved)} />
        </section>
      )}
      {hours.data && hours.status === 'success' && (
        <section className="shop-section" aria-label={T.hoursTitle}>
          <h2 className="shop-section__title">{T.hoursTitle}</h2>
          <BusinessHoursEditor key={hours.reloads} hours={hours.data} onReload={hours.reload}
            onSaved={(saved) => { hours.replace(saved); profile.refresh() }} />
        </section>
      )}
      <div className="shop-form__actions">
        <Button disabled={!completed} onClick={onDone}>{T.onboardingNext}</Button>
      </div>
    </div>
  )
}
