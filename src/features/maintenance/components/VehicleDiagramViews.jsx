import { DETAIL_TITLE } from '../vehicleDetailSheet'
import { DIAGRAM_VIEWS } from '../vehicleDiagramFlow'
import VehicleDetailSheet from './VehicleDetailSheet.jsx'
import './vehicleDiagram.css'

// S-07 약식 도면 보기별 배치 (chagok-docs#306): basic = 기본점검만 / detail = 상세도면만 / both = 함께 보기.
// - 기본점검 내용(basic)은 쓰는 화면이 만든다(불러오는 중·실패 안내 포함). 상세도면은 정적 그림이라 10 상태와 상관없이 보인다.
// - 함께 보기: 넓으면(컨테이너 1040px 이상) 좌우, 좁으면 위아래. 글자를 줄이지 않는다.

const BASIC_TITLE = DIAGRAM_VIEWS.find((v) => v.key === 'basic').label

export default function VehicleDiagramViews({ view, basic }) {
  if (view === 'detail') return <VehicleDetailSheet />
  if (view !== 'both') return basic
  return (
    <div className="vd-both">
      <div className="vd-both__row">
        <section className="vd-both__part vd-both__part--basic" aria-labelledby="vd-both-basic">
          <h3 id="vd-both-basic" className="vd-both__title">
            {BASIC_TITLE}
          </h3>
          {basic}
        </section>
        <section className="vd-both__part" aria-labelledby="vd-both-detail">
          <h3 id="vd-both-detail" className="vd-both__title">
            {DETAIL_TITLE}
          </h3>
          <VehicleDetailSheet />
        </section>
      </div>
    </div>
  )
}
