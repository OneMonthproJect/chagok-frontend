import { percentOf } from '../vehicleDiagramFlow'

// 그림 + 부품 위치의 번호 점 + 연결선 + 위·아래 줄 설명 (S-07 약식 도면 공통 틀, chagok-frontend#113).
// 기본점검(VehicleDiagram: 설명 = 항목명 + StatusBadge)과 상세도면(VehicleDetailSheet: 설명 = 부위 이름)이 함께 쓴다.
// - 그림(children)은 viewBox 좌표의 정적 SVG. 점·설명은 HTML이라 그림이 작아져도 글자 크기가 그대로다.
// - 넓으면 설명을 그림 위·아래 줄에 두고 선으로 잇는다. 좁으면(컨테이너 640px 미만, small은 440px 미만) 선을 감추고 번호 목록으로.
// - 표시 전용: 누르기·초점 없음. 번호·점은 보는 사람용(aria-hidden), 화면 읽기는 그림 이름 → 설명 목록 순.
// callouts: [{ key, number, anchor: {x,y}, row: 'top'|'bottom', slotX, markerClass?, calloutClass?, content }]
// captions: [{ x, text }] — 그림 바로 아래 줄의 짧은 이름(정면도 등)

export default function CalloutFigure({
  viewBox,
  imageLabel,
  listLabel,
  callouts = [],
  captions = [],
  loading = false,
  small = false,
  children,
}) {
  const { width, height } = viewBox
  const rows = new Set(callouts.map((c) => c.row))
  const stageClass = [
    'vd__stage',
    rows.has('top') ? 'vd__stage--top' : '',
    rows.has('bottom') ? 'vd__stage--bottom' : '',
    loading ? 'is-loading' : '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <div className={`vd__frame${small ? ' vd__frame--small' : ''}`}>
      <div className={stageClass}>
        <div className="vd__figure">
          <svg className="vd__svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={imageLabel} focusable="false">
            {children}
            <g className="vd__leaders" aria-hidden="true">
              {callouts.map(({ key, anchor, row, slotX }) => (
                <line key={key} className="vd__leader" x1={anchor.x} y1={anchor.y} x2={slotX} y2={row === 'top' ? 0 : height} />
              ))}
            </g>
          </svg>
          {callouts.map(({ key, number, anchor, markerClass }) => (
            <span
              key={key}
              className={`vd__marker${markerClass ? ` ${markerClass}` : ''}`}
              data-code={key}
              style={{ left: percentOf(anchor.x, width), top: percentOf(anchor.y, height) }}
              aria-hidden="true"
            >
              {number}
            </span>
          ))}
        </div>
        {captions.length > 0 && (
          <div className="vd__captions" aria-hidden="true">
            {captions.map(({ x, text }) => (
              <span key={text} className="vd__caption-item" style={{ left: percentOf(x, width) }}>
                {text}
              </span>
            ))}
          </div>
        )}
        {callouts.length > 0 && (
          <ol className="vd__callouts" aria-label={listLabel}>
            {callouts.map(({ key, number, row, slotX, calloutClass, content }) => (
              <li
                key={key}
                className={`vd__callout vd__callout--${row}${calloutClass ? ` ${calloutClass}` : ''}`}
                data-code={key}
                style={{ '--vd-slot': percentOf(slotX, width) }}
              >
                <span className="vd__number" aria-hidden="true">
                  {number}
                </span>
                {content}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}
