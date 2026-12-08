import './Skeleton.css'

// 공용 불러오는 중 표시 (chagok-frontend#133 R9, COMPONENT_SPEC 「공통 상태 8종」 Loading = Skeleton(자리 크기 유지)).
// 처음 불러올 때만 쓴다. 다시 불러올 때는 이전 내용을 흐리게 두는 각 화면 방식(refreshing)을 그대로 쓴다.
// 화면에는 회색 자리만 보이고, 화면 낭독기에는 label이 읽힌다(role="status" + 숨긴 글자).
// shape: 'rows'(기본, 회색 줄 — 목록·영역) | 'cards'(테두리 카드 — 화면 전체 자리). 이 둘만 있고, 다른 값은 rows로 그린다
// sizes: 줄·카드마다의 높이(px). 기본은 rows면 44px 3줄, cards면 240px 1장
// className: 놓이는 곳의 여백 등(모양은 이 컴포넌트가 정한다)
// 사용: <Skeleton label="예약을 불러오는 중" /> · <Skeleton shape="cards" sizes={[104, 260]} /> · <Skeleton sizes={[240]} />

const DEFAULT_SIZES = { rows: [44, 44, 44], cards: [240] }

export default function Skeleton({ label = '불러오는 중', shape = 'rows', sizes, className = '' }) {
  const kind = shape === 'cards' ? 'cards' : 'rows'
  const heights = sizes ?? DEFAULT_SIZES[kind]
  return (
    <div className={`skeleton skeleton--${kind}${className ? ` ${className}` : ''}`} role="status">
      <span className="visually-hidden">{label}</span>
      {heights.map((height, index) => (
        <span key={index} className="skeleton__block" style={{ height }} aria-hidden="true" />
      ))}
    </div>
  )
}
