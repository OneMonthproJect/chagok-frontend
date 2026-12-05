import { DIAGRAM_VIEWS, DIAGRAM_VIEWS_LABEL } from '../vehicleDiagramFlow'
import './vehicleDiagram.css'

// S-07 약식 도면 보기 전환 버튼 (chagok-docs#306). 고른 보기만 바꾸고 아무것도 저장·요청하지 않는다.
// 모양·접근성은 S-02 고객 집계 기간 버튼과 같다(role="group" + aria-pressed).
// 사용: <DiagramViewToggle value={view} onChange={setView} />

export default function DiagramViewToggle({ value, onChange }) {
  return (
    <div className="vd-views" role="group" aria-label={DIAGRAM_VIEWS_LABEL}>
      {DIAGRAM_VIEWS.map((v) => (
        <button key={v.key} type="button" aria-pressed={value === v.key} onClick={() => onChange(v.key)}>
          {v.label}
        </button>
      ))}
    </div>
  )
}
