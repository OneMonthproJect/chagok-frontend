import ItemIcon from '@/shared/ui/ItemIcon.jsx'
import { DIAGRAM_CAPTION, DIAGRAM_IMAGE_LABEL, GENERIC_TOP } from '../vehicleDiagramFlow'
import { VISIT_DETAIL_TEXT, diagramTypeText, visitDiagramCallouts } from '../visitDetailFlow'
import CalloutFigure from './CalloutFigure.jsx'
import VehicleTopDrawing from './VehicleTopDrawing.jsx'
import './vehicleDiagram.css'

// S-11 도면 재활용 (P1-보완 03-3, chagok-docs#314 ②ⓒ). 약식 도면(기본점검)과 같은 그림·위치·틀(CalloutFigure)을 쓰고,
// 얹는 값만 「이 방문에서 기록한 항목」으로 바꾼다. 읽기 전용 — 누르기·입력·초점 없음(D-95 조건 유지).
// - 점검 주기 상태 색(StatusBadge)은 쓰지 않는다. 기록한 항목 = 차콜 번호(vd__marker--managed) + 구분 글자,
//   안 한 항목 = 실버 번호(vd__marker--general) + 「기록 없음」. 색만으로 구분하지 않는다(글자가 함께 있다).
// props: items(08 13), visit(08 55)

export default function VisitDiagram({ items, visit, layout = GENERIC_TOP }) {
  const callouts = visitDiagramCallouts(items, visit, layout).map(({ code, name, type, number, spot }) => ({
    key: code,
    number,
    anchor: spot.anchor,
    row: spot.row,
    slotX: spot.slotX,
    markerClass: type ? 'vd__marker--managed' : 'vd__marker--general',
    calloutClass: type ? undefined : 'vd__callout--none',
    content: (
      <>
        <span className="vd__name">
          <ItemIcon code={code} name={name} />
          {name}
        </span>
        <span className={`vd__tag${type ? '' : ' vd__tag--none'}`}>{diagramTypeText(type)}</span>
      </>
    ),
  }))
  return (
    <div className="vd">
      <CalloutFigure
        viewBox={layout.viewBox}
        imageLabel={DIAGRAM_IMAGE_LABEL}
        listLabel={VISIT_DETAIL_TEXT.DIAGRAM_LIST_LABEL}
        callouts={callouts}
      >
        <VehicleTopDrawing />
      </CalloutFigure>
      <p className="vd__caption">{DIAGRAM_CAPTION}</p>
    </div>
  )
}
