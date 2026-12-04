import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import { todaySeoul } from '@/shared/lib/date'
import { PROFILE_TEXT as T } from '../shopProfileFlow'
import { getBusinessHours, getShopProfile } from '../api'
import { useBusinessHours, useShopProfile } from '../useShopData'
import BusinessHoursEditor from './BusinessHoursEditor.jsx'
import ClosuresEditor from './ClosuresEditor.jsx'
import ShopProfileForm from './ShopProfileForm.jsx'
import './shop.css'

// S-09 정비소 설정의 첫 탭 「사업장정보」 (P2-E1, 사장 전용 — 정비사는 S-09에 들어오지 못하고 막는 것은 서버 403).
// 사업장 기본 정보(68) → 운영시간(70) → 임시 휴무(71·72) 순. 저장 응답으로 바로 바꾸고, onChanged로 홈·캘린더가 다시 읽게 알린다.
// props: onChanged() — 저장 뒤 다른 화면(홈 오늘 운영시간·캘린더)이 다시 읽어야 할 때(없으면 생략)

export default function ShopProfileTab({ onChanged }) {
  const profile = useShopProfile()
  const hours = useBusinessHours()
  const changed = () => onChanged?.()
  // 운영시간·임시 휴무가 바뀌면 67(missingFields·today)과 69 목록만 조용히 다시 읽는다 — 입력 중인 폼은 내리지 않는다.
  // 실패하면 숨기지 않고 reload로 넘겨 오류 안내·「다시 불러오기」를 보인다(POL-125, 자동 재전송 없음)
  const refreshToday = () => getShopProfile().then(profile.replace, () => profile.reload())
  const refreshClosures = () => getBusinessHours().then(hours.replace, () => hours.reload())

  return (
    <div className="shop-tab">
      <section className="shop-section" aria-labelledby="shop-profile-title">
        <h2 id="shop-profile-title" className="shop-section__title">{T.profileTitle}</h2>
        {profile.status === 'error' && <ErrorNotice title="사업장정보를 불러오지 못했습니다." error={profile.error} onRetry={profile.reload} retryLabel={T.reload} />}
        {!profile.data && profile.status === 'loading' && <Skeleton shape="rows" />}
        {/* 다시 불러오는 동안은 폼을 내리고 새 값으로 다시 그린다(key = reload 횟수). 저장 응답으로는 그대로 둔다(안내 유지) */}
        {profile.data && profile.status === 'success' && (
          <ShopProfileForm key={profile.reloads} profile={profile.data} onReload={profile.reload}
            onSaved={(saved) => { profile.replace(saved); changed() }} />
        )}
      </section>
      <section className="shop-section" aria-labelledby="shop-hours-title">
        <h2 id="shop-hours-title" className="shop-section__title">{T.hoursTitle}</h2>
        {hours.status === 'error' && <ErrorNotice title="운영시간을 불러오지 못했습니다." error={hours.error} onRetry={hours.reload} retryLabel={T.reload} />}
        {!hours.data && hours.status === 'loading' && <Skeleton shape="rows" />}
        {hours.data && hours.status === 'success' && (
          <BusinessHoursEditor key={hours.reloads} hours={hours.data} onReload={hours.reload}
            onSaved={(saved) => { hours.replace(saved); refreshToday(); changed() }} />
        )}
      </section>
      <section className="shop-section" aria-labelledby="shop-closures-title">
        <h2 id="shop-closures-title" className="shop-section__title">{T.closuresTitle}</h2>
        {hours.data && (
          <ClosuresEditor closures={hours.data.closures} today={todaySeoul()} onChanged={() => { refreshClosures(); refreshToday(); changed() }} />
        )}
      </section>
    </div>
  )
}
