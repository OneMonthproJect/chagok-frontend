import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import { todaySeoul } from '@/shared/lib/date'
import { PROFILE_TEXT as T } from '../shopProfileFlow'
import { useBusinessHours, useShopProfile } from '../useShopData'
import BusinessHoursEditor from './BusinessHoursEditor.jsx'
import ClosuresEditor from './ClosuresEditor.jsx'
import ShopProfileForm from './ShopProfileForm.jsx'
import './shop.css'

// S-09 정비소 설정의 첫 탭 「사업장정보」 (P2-E1, 사장 전용 — 정비사는 S-09에 들어오지 못하고 막는 것은 서버 403).
// 사업장 기본 정보(68) → 운영시간(70) → 임시 휴무(71·72) 순. 저장 응답으로 바로 바꾼다. 홈(S-02)은 열 때 67·69를 다시 읽는다.

export default function ShopProfileTab() {
  const profile = useShopProfile()
  const hours = useBusinessHours()
  // 운영시간·임시 휴무가 바뀌면 67(missingFields·today)과 69 목록만 조용히 다시 읽는다(refresh) — 입력 중인 폼은 내리지 않고,
  // 폼은 자기가 받은 version을 그대로 보낸다(FE1-1). 실패해도 폼을 다시 그리지 않고 안내 + 사람이 누르는 「다시 확인」만(FE1-3, POL-125)
  const refreshToday = profile.refresh
  const refreshClosures = hours.refresh

  return (
    <div className="shop-tab">
      <section className="shop-section" aria-labelledby="shop-profile-title">
        <h2 id="shop-profile-title" className="shop-section__title">{T.profileTitle}</h2>
        {profile.status === 'error' && <ErrorNotice title="사업장정보를 불러오지 못했습니다." error={profile.error} onRetry={profile.reload} retryLabel={T.reload} />}
        {!profile.data && profile.status === 'loading' && <Skeleton shape="rows" />}
        {profile.refreshError && <RefreshFailed text={T.profileRefreshFailed} onRetry={profile.refresh} />}
        {/* 사람이 누른 다시 불러오기만 폼을 내리고 새 값으로 다시 그린다(key = reload 횟수). 저장 응답·배경 refresh로는 그대로 둔다 */}
        {profile.data && profile.status === 'success' && (
          <ShopProfileForm key={profile.reloads} profile={profile.data} onReload={profile.reload}
            onSaved={(saved) => profile.replace(saved)} />
        )}
      </section>
      <section className="shop-section" aria-labelledby="shop-hours-title">
        <h2 id="shop-hours-title" className="shop-section__title">{T.hoursTitle}</h2>
        {hours.status === 'error' && <ErrorNotice title="운영시간을 불러오지 못했습니다." error={hours.error} onRetry={hours.reload} retryLabel={T.reload} />}
        {hours.refreshError && <RefreshFailed text={T.hoursRefreshFailed} onRetry={hours.refresh} />}
        {!hours.data && hours.status === 'loading' && <Skeleton shape="rows" />}
        {hours.data && hours.status === 'success' && (
          <BusinessHoursEditor key={hours.reloads} hours={hours.data} onReload={hours.reload}
            onSaved={(saved) => { hours.replace(saved); refreshToday() }} />
        )}
      </section>
      <section className="shop-section" aria-labelledby="shop-closures-title">
        <h2 id="shop-closures-title" className="shop-section__title">{T.closuresTitle}</h2>
        {hours.data && (
          <ClosuresEditor closures={hours.data.closures} today={todaySeoul()} onChanged={() => { refreshClosures(); refreshToday() }} />
        )}
      </section>
    </div>
  )
}

function RefreshFailed({ text, onRetry }) {
  return (
    <p className="shop-notice shop-notice--warn" role="status">
      {text}
      <Button variant="secondary" size="sm" onClick={onRetry}>{T.refreshAgain}</Button>
    </p>
  )
}
