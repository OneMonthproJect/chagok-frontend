import { todayText } from '../shopProfileFlow'
import './shop.css'

// S-02 홈 머리 정비소 이름 옆 「오늘 운영시간 · 정비소 전화 · 대표자 전화」 (P2-E1, 67).
// 오늘 영업·휴무·휴게는 서버(67 today) 판정을 글자로만 바꾼다. 대표자 전화는 서버가 사장에게만 준다(정비사는 null → 보이지 않음).
// 운영시간이 아직 없으면 시간 칸을 그리지 않는다(지어내지 않음).
// props: profile(67 응답 | null)

export default function ShopTodayInfo({ profile }) {
  if (!profile) return null
  const today = todayText(profile.today)
  const parts = [
    today && { key: 'today', text: today, closed: profile.today?.closed },
    profile.phone && { key: 'phone', text: `전화 ${profile.phone}` },
    profile.ownerPhone && { key: 'owner', text: `대표 ${profile.ownerPhone}` },
  ].filter(Boolean)
  if (parts.length === 0) return null
  return (
    <span className="shop-today" role="group" aria-label="오늘 운영 정보">
      {parts.map((p) => (
        <span key={p.key} className={`shop-today__item${p.closed ? ' is-closed' : ''}`}>{p.text}</span>
      ))}
    </span>
  )
}
