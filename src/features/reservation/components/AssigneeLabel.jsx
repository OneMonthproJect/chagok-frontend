import { assigneeColorClass } from '../assigneeColor'
import './AssigneeLabel.css'

// 담당 정비사 라벨 (04 F-RSV-05 「담당 색」, 09 S-02 "목록 줄·카드에 담당(이름+색)", chagok-frontend#30).
// 색은 서버의 colorIndex(08 15·17·36, 계정 id 순서 8색 순환) 그대로 쓰고, 색만으로 구분하지 않도록 이름을 항상 함께 보인다.
// UI·UX 통합 개선 8절(#110): 파스텔 이름 박스(theme.css --ck-assignee-N-bg/fg). 04 F-RSV-05대로 8색 순환·상태 색과 다른 계열
//   (보라·청록·분홍·갈색·연두·남색·올리브·자주). 지시서의 6색 원안(블루·옐로우·그레이블루 포함)은 상태 색과 겹쳐 쓰지 않았다(결정 대기).
//   같은 정비사는 어느 화면에서나 같은 색. 이름 박스에만 칠하고 예약 칸 전체를 칠하지 않는다.
// assignee가 없으면(P0-핵심 서버 응답) 아무것도 그리지 않는다.
// 사용: <AssigneeLabel assignee={{ staffId: 1, name: '박사장', colorIndex: 0 }} />
// 색 클래스 assigneeColorClass(assignee)는 다른 담당 표시(주 캘린더 카드 색 띠, #36)도 쓴다 — 색 규칙은 ../assigneeColor.ts·AssigneeLabel.css 한 곳.

export default function AssigneeLabel({ assignee }) {
  if (!assignee) return null
  return (
    <span className={`assignee-label ${assigneeColorClass(assignee)}`} title={`담당 ${assignee.name}`}>
      <i className="assignee-label__dot" aria-hidden="true" />
      <span className="visually-hidden">담당 </span>
      {assignee.name}
    </span>
  )
}
