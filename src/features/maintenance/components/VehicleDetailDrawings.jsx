// S-07 약식 도면 「상세도면」 그림 — 패널별 정적 SVG (chagok-frontend#113 후속, chagok-docs#306).
// 출처: 자체 제작(2026-12-02, 손으로 쓴 SVG 경로). 특정 제조사·차종이 아니며 상표·로고·제원 수치·글자가 없다.
//   참고: 팀원이 준비한 AI 생성 참고 이미지(구조 참고도·통합 상세 도면 등, 저장소에 넣지 않음)의 패널 구성만 참고했다.
// - 좌표는 vehicleDetailSheet DETAIL_PANELS의 viewBox, 부위 위치(anchor)와 짝이다. 그림을 고치면 anchor도 함께 확인한다.
// - 정기 관리 6개 항목 부품은 vds-managed(차콜), 나머지는 vds-general·vds-line(실버·회색). 색은 vehicleDiagram.css.

const polar = (cx, cy, r, deg) => {
  const rad = (deg * Math.PI) / 180
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)]
}

/** 옆에서 본 바퀴(측면도) */
function SideWheel({ cx, cy }) {
  return (
    <g>
      <circle className="vds-dark" cx={cx} cy={cy} r="27" />
      <circle className="vds-white" cx={cx} cy={cy} r="17" />
      <g className="vds-line vds-thin">
        <circle cx={cx} cy={cy} r="17" />
        {[0, 72, 144, 216, 288].map((deg) => {
          const [x1, y1] = polar(cx, cy, 5, deg - 90)
          const [x2, y2] = polar(cx, cy, 16, deg - 90)
          return <path key={deg} d={`M${x1} ${y1} L${x2} ${y2}`} />
        })}
      </g>
      <circle className="vds-ink" cx={cx} cy={cy} r="4" />
    </g>
  )
}

function ExteriorDrawing() {
  return (
    <g className="vds-art">
      {/* 정면도 */}
      <g className="vds-line">
        <path d="M10 212 H210" className="vds-thin" />
        <rect className="vds-dark" x="34" y="176" width="28" height="36" rx="6" />
        <rect className="vds-dark" x="158" y="176" width="28" height="36" rx="6" />
        <path className="vds-white" d="M27 186 L27 146 C27 132 33 122 46 118 L174 118 C187 122 193 132 193 146 L193 186 C193 192 189 195 183 195 L37 195 C31 195 27 192 27 186 Z" />
        <path className="vds-white" d="M50 118 L66 78 C70 71 77 68 86 68 L134 68 C143 68 150 71 154 78 L170 118 Z" />
        <path className="vds-glass" d="M60 114 L73 82 C76 77 80 75 87 75 L133 75 C140 75 144 77 147 82 L160 114 Z" />
        <path className="vds-white" d="M48 112 L32 108 C28 108 27 112 28 116 L30 120 L48 120 Z M172 112 L188 108 C192 108 193 112 192 116 L190 120 L172 120 Z" />
        <path className="vds-soft" d="M34 128 L72 132 L70 142 L36 140 Z M186 128 L148 132 L150 142 L184 140 Z" />
        <rect className="vds-soft" x="82" y="134" width="56" height="26" rx="6" />
        <path className="vds-thin" d="M86 141 H134 M86 147 H134 M86 153 H134" />
        <rect x="70" y="168" width="80" height="12" rx="5" />
        <circle cx="52" cy="170" r="5" />
        <circle cx="168" cy="170" r="5" />
      </g>

      {/* 측면도(앞이 왼쪽) */}
      <g className="vds-line">
        <path d="M230 212 H630" className="vds-thin" />
        <path
          className="vds-white"
          d="M238 182 C236 166 240 154 252 148 L300 138 C328 116 360 96 402 88 L470 84 C512 84 542 92 572 114 L612 132 C624 136 628 146 628 160 L628 180 C628 188 624 192 616 192 L581 192 A36 36 0 0 0 509 192 L348 192 A36 36 0 0 0 276 192 L248 192 C242 192 238 188 238 182 Z"
        />
        <path className="vds-glass" d="M320 136 L362 104 C374 96 390 94 406 94 L470 92 C500 92 522 100 544 118 L556 134 Z" />
        <rect className="vds-white" x="446" y="93" width="6" height="43" />
        <path className="vds-thin" d="M300 138 L612 132 M340 138 L338 190 M449 138 L449 190 M554 136 L558 176" />
        <rect className="vds-soft" x="410" y="146" width="18" height="4" rx="2" />
        <rect className="vds-soft" x="518" y="146" width="18" height="4" rx="2" />
        <path className="vds-soft" d="M240 152 L266 146 L264 156 L242 160 Z" />
        <path className="vds-soft" d="M612 133 L627 140 L627 152 L612 148 Z" />
        <path className="vds-white" d="M330 132 L320 124 C318 120 322 118 326 118 L340 122 L340 132 Z" />
      </g>
      {/* 측면 투시: 대시보드·핸들·좌석(일반) */}
      <g className="vds-general vds-dashed">
        <path d="M330 140 C345 134 360 134 372 140" />
        <ellipse cx="380" cy="128" rx="4" ry="10" />
        <path d="M420 176 L414 122 C414 116 420 114 424 118 L432 160 L470 162 L470 176 Z" />
        <path d="M500 176 L496 126 C496 120 502 118 506 122 L512 160 L540 162 L540 176 Z" />
      </g>
      {/* 에어컨필터(글로브박스 뒤) — 정기 관리 */}
      <rect className="vds-managed" x="342" y="138" width="20" height="14" rx="2" />
      <path className="vds-line vds-thin" d="M345 142 H359 M345 145 H359 M345 148 H359" />
      <SideWheel cx={312} cy={185} />
      <SideWheel cx={545} cy={185} />

      {/* 후면도 */}
      <g className="vds-line">
        <path d="M650 212 H850" className="vds-thin" />
        <rect className="vds-dark" x="674" y="176" width="28" height="36" rx="6" />
        <rect className="vds-dark" x="798" y="176" width="28" height="36" rx="6" />
        <path className="vds-white" d="M667 186 L667 146 C667 132 673 122 686 118 L814 118 C827 122 833 132 833 146 L833 186 C833 192 829 195 823 195 L677 195 C671 195 667 192 667 186 Z" />
        <path className="vds-white" d="M690 118 L706 80 C710 73 717 70 726 70 L774 70 C783 70 790 73 794 80 L810 118 Z" />
        <path className="vds-glass" d="M700 114 L712 84 C715 79 720 77 727 77 L773 77 C780 77 785 79 788 84 L800 114 Z" />
        <path className="vds-white" d="M688 112 L672 108 C668 108 667 112 668 116 L670 120 L688 120 Z M812 112 L828 108 C832 108 833 112 832 116 L830 120 L812 120 Z" />
        <path className="vds-soft" d="M672 128 L716 130 L714 142 L674 140 Z M828 128 L784 130 L786 142 L826 140 Z" />
        <rect className="vds-white" x="728" y="146" width="44" height="16" rx="2" />
        <path className="vds-thin" d="M700 124 H800 M676 172 H824" />
        <rect x="694" y="188" width="16" height="7" rx="3" />
      </g>

      {/* 상부도(앞이 위) */}
      <g className="vds-line">
        <rect className="vds-dark" x="879" y="54" width="7" height="22" rx="2" />
        <rect className="vds-dark" x="954" y="54" width="7" height="22" rx="2" />
        <rect className="vds-dark" x="879" y="158" width="7" height="22" rx="2" />
        <rect className="vds-dark" x="954" y="158" width="7" height="22" rx="2" />
        <path className="vds-white" d="M920 28 C940 28 954 36 955 56 L956 180 C956 198 944 206 920 206 C896 206 884 198 884 180 L885 56 C886 36 900 28 920 28 Z" />
        <path className="vds-glass" d="M893 78 C905 72 935 72 947 78 L943 98 C930 95 910 95 897 98 Z" />
        <rect x="896" y="100" width="48" height="56" rx="6" />
        <path className="vds-glass" d="M897 158 C910 161 930 161 943 158 L946 174 C934 178 906 178 894 174 Z" />
        <path className="vds-white" d="M885 84 L876 80 L876 88 L885 90 Z M955 84 L964 80 L964 88 L955 90 Z" />
      </g>
    </g>
  )
}

function EngineDrawing() {
  return (
    <g className="vds-art">
      {/* 엔진룸 테두리·카울·앞 크로스멤버 */}
      <g className="vds-line">
        <path className="vds-white" d="M30 285 C42 190 62 116 92 58 L508 58 C538 116 558 190 570 285 Z" />
        <path className="vds-thin" d="M58 270 C68 196 84 132 108 74 M542 270 C532 196 516 132 492 74" />
      </g>
      <g className="vds-general">
        <rect className="vds-soft" x="92" y="58" width="416" height="16" />
        <rect className="vds-soft" x="70" y="252" width="460" height="22" rx="6" />
        {/* 라디에이터 + 호스(냉각계통) */}
        <rect className="vds-soft" x="150" y="222" width="300" height="24" rx="3" />
        <path className="vds-thin" d={Array.from({ length: 29 }, (_, i) => `M${156 + i * 10} 225 V243`).join(' ')} />
        <path className="vds-pipe" d="M420 222 C420 206 404 200 388 198 M180 222 C180 210 194 204 206 200" />
        {/* 냉각수 보조 탱크 */}
        <rect className="vds-soft" x="412" y="164" width="40" height="36" rx="8" />
        <circle cx="424" cy="170" r="5" />
        {/* 브레이크액 통 + 마스터 실린더 */}
        <rect className="vds-soft" x="112" y="76" width="36" height="20" rx="5" />
        <circle cx="130" cy="78" r="5" />
        <rect className="vds-soft" x="118" y="96" width="24" height="14" rx="3" />
        {/* 퓨즈 박스 */}
        <rect className="vds-soft" x="172" y="80" width="46" height="30" rx="4" />
        {/* 워셔액 통 */}
        <rect className="vds-soft" x="470" y="160" width="66" height="50" rx="12" />
        <circle cx="486" cy="166" r="7" />
        <path className="vds-thin" d="M492 186 C498 180 506 180 512 186 M496 194 C500 190 506 190 510 194" />
      </g>
      {/* 엔진(엔진오일) — 정기 관리 */}
      <g className="vds-managed">
        <rect x="200" y="96" width="200" height="116" rx="16" />
        <rect className="vds-white" x="218" y="108" width="164" height="50" rx="10" />
        {[262, 292, 322, 352].map((x) => (
          <rect key={x} x={x} y="114" width="20" height="38" rx="4" />
        ))}
        <rect x="240" y="170" width="120" height="26" rx="10" />
        <circle className="vds-white" cx="382" cy="186" r="6" />
      </g>
      <path className="vds-line vds-thin" d="M262 158 V170 M292 158 V170 M322 158 V170 M352 158 V170" />
      {[272, 302, 332, 362].map((x) => (
        <circle key={x} className="vds-ink" cx={x} cy="133" r="2.6" />
      ))}
      <circle className="vds-ink" cx="244" cy="133" r="11" />
      <path className="vds-line" d="M238 133 H250 M244 127 V139" style={{ stroke: 'var(--ck-surface)' }} />
      {/* 에어클리너 + 흡기 덕트 — 정기 관리 */}
      <g className="vds-managed">
        <path d="M162 152 C186 152 190 172 206 176" style={{ strokeWidth: 6, fill: 'none' }} />
        <rect x="62" y="126" width="100" height="56" rx="10" />
      </g>
      <path className="vds-line vds-thin" d="M72 136 H152 M72 172 H152" />
      {/* 배터리 — 정기 관리 */}
      <g className="vds-managed">
        <rect x="440" y="88" width="94" height="50" rx="5" />
        <rect className="vds-white" x="448" y="98" width="78" height="32" rx="3" />
      </g>
      <circle className="vds-ink" cx="456" cy="92" r="6" />
      <circle className="vds-ink" cx="518" cy="92" r="6" />
    </g>
  )
}

function BrakeDrawing() {
  const vents = Array.from({ length: 16 }, (_, i) => polar(270, 160, 90, i * 22.5))
  const lugs = [0, 72, 144, 216, 288].map((deg) => polar(270, 160, 26, deg - 90))
  return (
    <g className="vds-art">
      <g className="vds-general">
        {/* 스트럿·로어암(뒤쪽) */}
        <path className="vds-soft" d="M230 140 L170 16 L202 10 L262 128 Z" />
        <path d="M240 196 L150 292 M262 200 L190 296" />
        {/* 디스크 */}
        <circle className="vds-soft" cx="270" cy="160" r="105" />
        <circle className="vds-thin" cx="270" cy="160" r="74" />
        {vents.map(([x, y]) => (
          <circle key={`${x}-${y}`} className="vds-thin" cx={x} cy={y} r="3" />
        ))}
        {/* 허브·볼트 */}
        <circle className="vds-white" cx="270" cy="160" r="42" />
        <circle className="vds-soft" cx="270" cy="160" r="12" />
        {lugs.map(([x, y]) => (
          <circle key={`${x}-${y}`} className="vds-white" cx={x} cy={y} r="6" />
        ))}
        {/* 캘리퍼(잘라 보임) + 브레이크 호스 */}
        <path className="vds-soft" d="M290.5 43.8 A118 118 0 0 1 386.2 139.5 L340.9 147.5 A72 72 0 0 0 282.5 89.1 Z" style={{ strokeWidth: 1.6 }} />
        <circle className="vds-white" cx="296" cy="58" r="4" />
        <circle className="vds-white" cx="366" cy="126" r="4" />
        <path className="vds-pipe" d="M386 120 C420 100 440 70 470 60" />
      </g>
      {/* 브레이크패드 — 정기 관리 */}
      <path className="vds-managed vds-pad" d="M301.5 63 A102 102 0 0 1 367 128.5 L349.9 134 A84 84 0 0 0 296 80.1 Z" />
    </g>
  )
}

function TireDrawing() {
  const notches = Array.from({ length: 56 }, (_, i) => {
    const [x1, y1] = polar(300, 160, 119, i * (360 / 56))
    const [x2, y2] = polar(300, 160, 128, i * (360 / 56) + 2)
    return `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`
  }).join(' ')
  const spokes = [0, 72, 144, 216, 288].map((deg) => {
    const [ax, ay] = polar(300, 160, 22, deg - 100)
    const [bx, by] = polar(300, 160, 76, deg - 106)
    const [cx, cy] = polar(300, 160, 76, deg - 74)
    const [dx, dy] = polar(300, 160, 22, deg - 80)
    return `M${ax.toFixed(1)} ${ay.toFixed(1)} L${bx.toFixed(1)} ${by.toFixed(1)} A76 76 0 0 1 ${cx.toFixed(1)} ${cy.toFixed(1)} L${dx.toFixed(1)} ${dy.toFixed(1)} Z`
  })
  const lugs = [0, 72, 144, 216, 288].map((deg) => polar(300, 160, 13, deg - 90))
  return (
    <g className="vds-art">
      {/* 타이어(트레드·사이드월) — 정기 관리 */}
      <circle className="vds-dark" cx="300" cy="160" r="128" style={{ strokeWidth: 1.6 }} />
      <path className="vds-tread" d={notches} />
      <circle cx="300" cy="160" r="104" className="vds-tread" style={{ fill: 'none' }} />
      <circle cx="300" cy="160" r="112" className="vds-tread" style={{ fill: 'none', strokeDasharray: '3 5' }} />
      {/* 휠 */}
      <g className="vds-line">
        <circle className="vds-white" cx="300" cy="160" r="86" />
        <circle className="vds-thin" cx="300" cy="160" r="78" />
        {spokes.map((d) => (
          <path key={d} className="vds-soft" d={d} />
        ))}
        <circle className="vds-soft" cx="300" cy="160" r="22" />
        {lugs.map(([x, y]) => (
          <circle key={`${x}-${y}`} className="vds-white" cx={x} cy={y} r="4" />
        ))}
        <rect className="vds-soft" x="292" y="236" width="6" height="12" rx="2" />
      </g>
      <circle className="vds-ink" cx="300" cy="160" r="6" />
    </g>
  )
}

function UnderbodyDrawing() {
  return (
    <g className="vds-art">
      <g className="vds-line">
        <path className="vds-white" d="M40 150 C40 92 58 58 110 52 L480 50 C540 52 566 80 568 120 L568 180 C566 220 540 248 480 250 L110 248 C58 242 40 208 40 150 Z" />
        {[
          [105, 36],
          [105, 240],
          [435, 36],
          [435, 240],
        ].map(([x, y]) => (
          <rect key={`${x}-${y}`} className="vds-dark" x={x} y={y} width="70" height="24" rx="7" />
        ))}
      </g>
      <g className="vds-general">
        {/* 차체 프레임·크로스멤버 */}
        <rect className="vds-soft" x="70" y="92" width="470" height="12" rx="4" />
        <rect className="vds-soft" x="70" y="196" width="470" height="12" rx="4" />
        <rect className="vds-soft" x="255" y="104" width="10" height="92" />
        <rect className="vds-soft" x="380" y="104" width="10" height="92" />
        {/* 엔진·변속기 아래(오일팬) */}
        <rect className="vds-dashed" x="70" y="110" width="110" height="80" rx="12" />
        {/* 앞 서스펜션(로어암·스트럿) */}
        <path d="M175 108 L140 62 L118 108 M175 192 L140 238 L118 192" />
        <circle cx="140" cy="74" r="7" />
        <circle cx="140" cy="226" r="7" />
        {/* 구동축 + 등속 조인트 부트 */}
        <rect className="vds-soft" x="136" y="60" width="8" height="50" rx="3" />
        <rect className="vds-soft" x="136" y="190" width="8" height="50" rx="3" />
        <ellipse className="vds-soft" cx="140" cy="104" rx="8" ry="5" />
        <ellipse className="vds-soft" cx="140" cy="196" rx="8" ry="5" />
        {/* 뒤 토션빔·트레일링암·스프링 */}
        <rect className="vds-soft" x="463" y="62" width="14" height="176" rx="4" />
        <path d="M470 70 L420 88 M470 230 L420 212" />
        <circle cx="490" cy="90" r="10" />
        <circle cx="490" cy="90" r="5" />
        <circle cx="490" cy="210" r="10" />
        <circle cx="490" cy="210" r="5" />
        {/* 연료 탱크 */}
        <rect className="vds-dashed" x="395" y="112" width="55" height="76" rx="12" />
        {/* 배기: 촉매 → 중간 소음기 → 뒤 소음기 → 꼬리관 */}
        <path className="vds-pipe" d="M180 150 L505 150 C515 150 518 158 520 162 M550 180 L572 180" />
        <rect className="vds-soft" x="205" y="140" width="46" height="20" rx="9" />
        <rect className="vds-soft" x="330" y="141" width="50" height="18" rx="8" />
        <rect className="vds-soft" x="500" y="158" width="50" height="40" rx="10" />
      </g>
    </g>
  )
}

const DRAWINGS = {
  exterior: ExteriorDrawing,
  engine: EngineDrawing,
  brake: BrakeDrawing,
  tire: TireDrawing,
  underbody: UnderbodyDrawing,
}

/** 패널 id의 그림. 모르는 id면 그리지 않는다 */
export default function DetailDrawing({ id }) {
  const Drawing = DRAWINGS[id]
  return Drawing ? <Drawing /> : null
}
