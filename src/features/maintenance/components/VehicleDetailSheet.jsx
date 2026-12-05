import {
  DETAIL_LEGEND,
  DETAIL_NOTE,
  DETAIL_PANELS,
  MANAGED_TAG,
} from '../vehicleDetailSheet'
import CalloutFigure from './CalloutFigure.jsx'
import DetailDrawing from './VehicleDetailDrawings.jsx'
import './vehicleDiagram.css'

// S-07 약식 도면 「상세도면」 — 차량 구조 참고도 (P1, chagok-frontend#113 후속, chagok-docs#306). 읽기 전용, 데이터 없음.
// - 패널 5개(외관 4면도·엔진룸·브레이크·타이어·차량 하부)에 부위 이름을 번호·선으로 잇는다.
// - 정기 관리 6개 항목 부위: 차콜 번호 + 「정기 관리」 글자. 일반 부위: 실버 번호 + 이름만(상태·판정 낱말 없음).
// - 점검 주기 상태는 여기서 보이지 않는다(기본점검에서만). 부위를 누르거나 입력할 수 없다.

function partCallout(part, index) {
  const managed = part.itemCode != null
  return {
    key: part.key,
    number: index + 1,
    anchor: part.anchor,
    row: part.row,
    slotX: part.slotX,
    markerClass: managed ? 'vd__marker--managed' : 'vd__marker--general',
    calloutClass: managed ? 'vd__callout--managed' : 'vd__callout--general',
    content: managed ? (
      <>
        <span className="vd__name">{part.label}</span>
        <span className="vd__tag">{MANAGED_TAG}</span>
      </>
    ) : (
      <span className="vd__name">{part.label}</span>
    ),
  }
}

export default function VehicleDetailSheet() {
  return (
    <div className="vds">
      <ul className="vds__legend" aria-label="표시 구분">
        <li>
          <i className="vds__swatch vds__swatch--managed" aria-hidden="true" />
          {DETAIL_LEGEND.managed}
        </li>
        <li>
          <i className="vds__swatch vds__swatch--general" aria-hidden="true" />
          {DETAIL_LEGEND.general}
        </li>
      </ul>
      <div className="vds__grid">
        {DETAIL_PANELS.map((panel) => (
          <section
            key={panel.id}
            className={`vds-panel${panel.wide ? ' vds-panel--wide' : ''}`}
            aria-labelledby={`vds-${panel.id}`}
            data-panel={panel.id}
          >
            <h3 id={`vds-${panel.id}`} className="vds-panel__title">
              {panel.title}
            </h3>
            <CalloutFigure
              viewBox={panel.viewBox}
              imageLabel={panel.imageLabel}
              listLabel={`${panel.title} 부위`}
              callouts={panel.parts.map(partCallout)}
              captions={panel.captions}
              small={panel.small}
            >
              <DetailDrawing id={panel.id} />
            </CalloutFigure>
          </section>
        ))}
      </div>
      <p className="vds__note">{DETAIL_NOTE}</p>
    </div>
  )
}
