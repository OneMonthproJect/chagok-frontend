import ItemIcon from '@/shared/ui/ItemIcon.jsx'
import StatusBadge from '@/shared/ui/StatusBadge.jsx'
import {
  DIAGRAM_CAPTION,
  DIAGRAM_IMAGE_LABEL,
  DIAGRAM_LIST_LABEL,
  GENERIC_TOP,
  diagramCallouts,
  percentOf,
} from '../vehicleDiagramFlow'
import VehicleTopDrawing from './VehicleTopDrawing.jsx'
import './vehicleDiagram.css'

// S-07 약식 도면 (P1, 04 F-CUS-08, D-33, 09 S-07, chagok-frontend#113). 읽기 전용 — 누르기·입력·초점 없음.
// - 정적 그림(VehicleTopDrawing) 위에 08 10 items[] 상태를 얹는다: 부품 위치의 번호 점(StatusBadge 점 색) + 연결선 + 항목명·StatusBadge.
//   상태는 서버 값 그대로이고 문구·색은 StatusBadge 한 곳이 정한다(09 0장, CONVENTIONS 4장).
// - 10에 없는 항목은 그리지 않는다(vehicleDiagramFlow). 불러오는 중·실패는 쓰는 화면이 정한다(이 컴포넌트는 items만 받는다).
// - 넓으면 설명을 그림 위·아래 줄에 두고 선으로 잇는다. 좁으면(컨테이너 640px 미만) 선을 감추고 번호로 잇는 목록으로 내린다.
// - 화면 읽기 프로그램은 그림 이름 → 항목 목록(받은 순서) 순으로 읽는다. 번호·점은 보는 사람용(aria-hidden).
// 사용: <VehicleDiagram items={itemStatus.data.items} loading={itemStatus.status === 'loading'} />

export default function VehicleDiagram({ items = [], loading = false, layout = GENERIC_TOP }) {
  const { width, height } = layout.viewBox
  const callouts = diagramCallouts(items, layout)
  return (
    <div className="vd" aria-busy={loading}>
      <div className={`vd__stage${loading ? ' is-loading' : ''}`}>
        <div className="vd__figure">
          <svg
            className="vd__svg"
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={DIAGRAM_IMAGE_LABEL}
            focusable="false"
          >
            <VehicleTopDrawing />
            <g className="vd__leaders" aria-hidden="true">
              {callouts.map(({ code, spot }) => (
                <line
                  key={code}
                  className="vd__leader"
                  x1={spot.anchor.x}
                  y1={spot.anchor.y}
                  x2={spot.slotX}
                  y2={spot.row === 'top' ? 0 : height}
                />
              ))}
            </g>
          </svg>
          {callouts.map(({ code, status, number, spot }) => (
            <span
              key={code}
              className={`vd__marker vd__marker--${status}`}
              data-code={code}
              style={{ left: percentOf(spot.anchor.x, width), top: percentOf(spot.anchor.y, height) }}
              aria-hidden="true"
            >
              {number}
            </span>
          ))}
        </div>
        <ol className="vd__callouts" aria-label={DIAGRAM_LIST_LABEL}>
          {callouts.map(({ code, name, status, number, spot }) => (
            <li
              key={code}
              className={`vd__callout vd__callout--${spot.row}`}
              data-code={code}
              style={{ '--vd-slot': percentOf(spot.slotX, width) }}
            >
              <span className="vd__number" aria-hidden="true">
                {number}
              </span>
              <span className="vd__name">
                <ItemIcon code={code} name={name} />
                {name}
              </span>
              <span className="vd__status">
                <StatusBadge status={status} />
              </span>
            </li>
          ))}
        </ol>
      </div>
      <p className="vd__caption">{DIAGRAM_CAPTION}</p>
    </div>
  )
}
