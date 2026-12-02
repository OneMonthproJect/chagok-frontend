import ItemIcon from '@/shared/ui/ItemIcon.jsx'
import StatusBadge from '@/shared/ui/StatusBadge.jsx'
import { DIAGRAM_CAPTION, DIAGRAM_IMAGE_LABEL, DIAGRAM_LIST_LABEL, GENERIC_TOP, diagramCallouts } from '../vehicleDiagramFlow'
import CalloutFigure from './CalloutFigure.jsx'
import VehicleTopDrawing from './VehicleTopDrawing.jsx'
import './vehicleDiagram.css'

// S-07 약식 도면 「기본점검」 (P1, 04 F-CUS-08, D-33, 09 S-07, chagok-frontend#113). 읽기 전용 — 누르기·입력·초점 없음.
// - 정적 그림(VehicleTopDrawing) 위에 08 10 items[] 상태를 얹는다: 부품 위치의 번호 점(StatusBadge 점 색) + 연결선 + 항목명·StatusBadge.
//   상태는 서버 값 그대로이고 문구·색은 StatusBadge 한 곳이 정한다(09 0장, CONVENTIONS 4장).
// - 10에 없는 항목은 그리지 않는다(vehicleDiagramFlow). 불러오는 중·실패는 쓰는 화면이 정한다(이 컴포넌트는 items만 받는다).
// 사용: <VehicleDiagram items={itemStatus.data.items} loading={itemStatus.status === 'loading'} />

export default function VehicleDiagram({ items = [], loading = false, layout = GENERIC_TOP }) {
  const callouts = diagramCallouts(items, layout).map(({ code, name, status, number, spot }) => ({
    key: code,
    number,
    anchor: spot.anchor,
    row: spot.row,
    slotX: spot.slotX,
    markerClass: `vd__marker--${status}`,
    content: (
      <>
        <span className="vd__name">
          <ItemIcon code={code} name={name} />
          {name}
        </span>
        <span className="vd__status">
          <StatusBadge status={status} />
        </span>
      </>
    ),
  }))
  return (
    <div className="vd" aria-busy={loading}>
      <CalloutFigure
        viewBox={layout.viewBox}
        imageLabel={DIAGRAM_IMAGE_LABEL}
        listLabel={DIAGRAM_LIST_LABEL}
        callouts={callouts}
        loading={loading}
      >
        <VehicleTopDrawing />
      </CalloutFigure>
      <p className="vd__caption">{DIAGRAM_CAPTION}</p>
    </div>
  )
}
