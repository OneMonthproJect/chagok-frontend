// 일반 승용차를 위에서 본 약식 도면 — 정적 그림만 (S-07 약식 도면, 04 F-CUS-08, chagok-frontend#113).
// 출처: 자체 제작(2026-12-02, @eunjung01230 작업에서 손으로 쓴 SVG 경로). 특정 제조사·차종 그림이 아니며 상표·로고·제원 수치가 없다.
//   참고: 팀원이 준비한 AI 생성 참고 이미지(차량 기본점검·통합 상세 도면·구조 참고도 등, 저장소에 넣지 않음)의
//   구성(위에서 본 차체에 엔진룸·실내·하부를 겹쳐 보이는 방식, 차콜·실버 선)만 참고했고 그림을 옮기지 않았다.
// - 앞이 왼쪽, 위가 조수석 쪽(좌핸들). 좌표계는 vehicleDiagramFlow GENERIC_TOP.viewBox(1000 × 480).
// - 고객·차량번호·상태·제원을 넣지 않는다. 상태 표시(점·선·설명)는 VehicleDiagram이 이 위에 얹는다.
// - 정기 관리 6개 항목의 부품은 vd-managed(차콜), 나머지 구조는 vd-general(실버·회색)로 그린다. 색은 vehicleDiagram.css.
// - 표시 전용: 누르기·초점 없음.

/** y축 대칭(가운데 240) 경로를 위·아래 한 쌍으로 */
function mirrorY(y) {
  return 480 - y
}

const BODY =
  'M70 240 C70 150 92 94 160 81 C260 70 700 68 850 76 C905 80 930 112 933 170 L934 310 C930 368 905 400 850 404 C700 412 260 410 160 399 C92 386 70 330 70 240 Z'

const WHEELS = [
  { cx: 235, cy: 78 },
  { cx: 235, cy: 402 },
  { cx: 735, cy: 78 },
  { cx: 735, cy: 402 },
]
const TIRE_LENGTH = 118
const TIRE_WIDTH = 40

function Tire({ cx, cy }) {
  const x = cx - TIRE_LENGTH / 2
  const y = cy - TIRE_WIDTH / 2
  const grooves = []
  for (let gx = x + 8; gx < x + TIRE_LENGTH - 4; gx += 8) grooves.push(gx)
  return (
    <g className="vd-tire">
      <rect className="vd-tire__rubber" x={x} y={y} width={TIRE_LENGTH} height={TIRE_WIDTH} rx="11" />
      {grooves.map((gx) => (
        <path key={gx} className="vd-tire__tread" d={`M${gx} ${y + 4} L${gx - 4} ${cy - 8} M${gx - 4} ${cy + 8} L${gx} ${y + TIRE_WIDTH - 4}`} />
      ))}
      <path className="vd-tire__rib" d={`M${x + 6} ${cy - 7} H${x + TIRE_LENGTH - 6} M${x + 6} ${cy + 7} H${x + TIRE_LENGTH - 6}`} />
    </g>
  )
}

/** 바퀴 안쪽 브레이크(디스크·허브·캘리퍼)를 잘라 보인 그림 */
function Brake({ cx, cy }) {
  const lugs = [0, 72, 144, 216, 288].map((deg) => {
    const rad = (deg * Math.PI) / 180
    return [cx + 6.5 * Math.cos(rad), cy + 6.5 * Math.sin(rad)]
  })
  return (
    <g className="vd-brake">
      <circle className="vd-brake__disc" cx={cx} cy={cy} r="15" />
      <circle className="vd-brake__vent" cx={cx} cy={cy} r="11" />
      <circle className="vd-brake__hub" cx={cx} cy={cy} r="4" />
      {lugs.map(([lx, ly]) => (
        <circle key={`${lx}-${ly}`} className="vd-brake__lug" cx={lx} cy={ly} r="1.4" />
      ))}
      {/* 캘리퍼: 디스크 뒤쪽 위에 걸친 집게 */}
      <path className="vd-brake__caliper" d={`M${cx + 6} ${cy - 16} A17 17 0 0 1 ${cx + 17} ${cy - 4} L${cx + 12} ${cy - 3} A12 12 0 0 0 ${cx + 4} ${cy - 11} Z`} />
    </g>
  )
}

function Seat({ x, y, h }) {
  // 앞좌석 한 개: 방석 + 등받이 + 머리받침 (앞이 왼쪽)
  return (
    <g className="vd-seat">
      <rect x={x} y={y} width="70" height={h} rx="12" />
      <path d={`M${x + 12} ${y + 10} V${y + h - 10} M${x + 58} ${y + 10} V${y + h - 10}`} className="vd-detail" />
      <rect x={x + 68} y={y - 2} width="30" height={h + 4} rx="9" />
      <rect x={x + 98} y={y + h / 2 - 15} width="12" height="30" rx="5" />
    </g>
  )
}

export default function VehicleTopDrawing() {
  return (
    <g className="vd-drawing">
      {/* 1. 차체 바탕 */}
      <path className="vd-body" d={BODY} />

      {/* 2. 하부·구동 — 일반 구조(실버, 아래층) */}
      <g className="vd-general">
        {/* 앞 서브프레임 */}
        <rect className="vd-dashed" x="160" y="122" width="148" height="236" rx="18" />
        {/* 앞 구동축·로어암 */}
        <path d="M232 146 V100 M238 146 V100 M232 334 V380 M238 334 V380" />
        <ellipse cx="235" cy="132" rx="7" ry="4" />
        <ellipse cx="235" cy="348" rx="7" ry="4" />
        <path d="M196 138 L230 104 L266 138 M196 342 L230 376 L266 342" />
        {/* 조향 기어·타이로드 */}
        <rect className="vd-soft" x="294" y="148" width="9" height="184" rx="4" />
        <path d="M298 150 L262 102 M298 330 L262 378" />
        {/* 배기: 매니폴드 → 촉매 → 중간 소음기 → 뒤 소음기 → 꼬리관 */}
        <path className="vd-pipe" d="M290 236 C306 236 316 250 336 252 L500 252 M560 252 L826 252 C840 252 846 262 846 270" />
        <rect className="vd-soft" x="336" y="241" width="54" height="22" rx="10" />
        <rect className="vd-soft" x="500" y="242" width="60" height="20" rx="9" />
        <rect className="vd-soft" x="830" y="266" width="62" height="54" rx="14" />
        <path className="vd-pipe" d="M892 300 H930" />
        {/* 연료 탱크(뒷좌석 아래) */}
        <rect className="vd-dashed" x="606" y="150" width="96" height="180" rx="20" />
        {/* 뒤 토션빔·트레일링암·스프링·쇼크 */}
        <rect className="vd-soft" x="728" y="100" width="14" height="280" rx="5" />
        <path d="M735 116 L668 134 M735 364 L668 346" />
        <circle cx="760" cy="128" r="11" />
        <circle cx="760" cy="128" r="6" />
        <circle cx="760" cy="352" r="11" />
        <circle cx="760" cy="352" r="6" />
        <circle cx="778" cy="112" r="4" />
        <circle cx="778" cy="368" r="4" />
      </g>

      {/* 4. 차체 선: 보닛·카울·벨트라인·문·트렁크 */}
      <g className="vd-line">
        <path d="M104 112 C150 100 240 94 322 96 M104 368 C150 380 240 386 322 384 M104 112 C86 170 86 310 104 368" />
        <path d="M322 96 C314 170 314 310 322 384" />
        <path d="M332 90 C450 84 700 84 812 98 M332 390 C450 396 700 396 812 382" />
        <path d="M806 124 C850 118 892 118 914 128 M806 356 C850 362 892 362 914 352" />
        {[338, 572, 766].map((x) => (
          <path key={x} d={`M${x} 72 V88 M${x} ${mirrorY(72)} V${mirrorY(88)}`} />
        ))}
        {[500, 640].map((x) => (
          <rect key={x} className="vd-fill-soft" x={x} y="76" width="24" height="5" rx="2.5" />
        ))}
        {[500, 640].map((x) => (
          <rect key={x} className="vd-fill-soft" x={x} y={mirrorY(81)} width="24" height="5" rx="2.5" />
        ))}
        {/* 그릴·범퍼 */}
        <path d="M80 196 C76 220 76 260 80 284 M90 188 C86 214 86 266 90 292" />
      </g>

      {/* 5. 엔진룸 — 일반 구조(실버): 라디에이터·냉각수·흡기·배기 매니폴드·브레이크액·스트럿 */}
      <g className="vd-general">
        {/* 라디에이터 + 팬 슈라우드 */}
        <rect className="vd-soft" x="100" y="150" width="14" height="180" rx="3" />
        <path
          className="vd-detail"
          d={Array.from({ length: 21 }, (_, i) => `M102 ${156 + i * 8} H112`).join(' ')}
        />
        <rect x="117" y="166" width="8" height="148" rx="3" />
        <path className="vd-pipe" d="M114 176 C136 176 148 168 166 170 M114 300 C132 300 140 288 150 284" />
        {/* 냉각수 보조 탱크 */}
        <rect className="vd-soft" x="128" y="276" width="22" height="32" rx="6" />
        <circle cx="139" cy="284" r="4" />
        {/* 배기 매니폴드(엔진 앞쪽) — 배기관은 엔진 아래로 지나 차체 가운데로 */}
        <path className="vd-pipe" d="M166 196 C154 198 150 218 150 240 M166 280 C154 278 150 262 150 240 M166 226 C158 228 152 234 150 240 M166 254 C158 252 152 246 150 240" />
        {/* 흡기 매니폴드(엔진 뒤쪽): 러너 4개 + 서지탱크 */}
        {[180, 216, 252, 288].map((y) => (
          <rect key={y} className="vd-soft" x="268" y={y} width="24" height="16" rx="6" />
        ))}
        <rect className="vd-soft" x="288" y="170" width="12" height="138" rx="6" />
        {/* 스트럿 상단 */}
        <circle cx="236" cy="114" r="11" />
        <circle cx="236" cy="114" r="4" />
        <circle cx="236" cy="366" r="11" />
        <circle cx="236" cy="366" r="4" />
        {/* 브레이크 부스터·마스터 실린더·브레이크액 통 */}
        <circle className="vd-soft" cx="302" cy="350" r="18" />
        <rect className="vd-soft" x="268" y="344" width="18" height="12" rx="3" />
        <rect className="vd-soft" x="266" y="326" width="22" height="15" rx="4" />
        <circle cx="277" cy="331" r="3" />
        {/* 변속기(트랜스액슬) */}
        <rect className="vd-soft" x="176" y="318" width="86" height="38" rx="12" />
        <path className="vd-detail" d="M196 326 V348 M214 326 V348 M232 326 V348" />
        {/* 전조등 */}
        <path className="vd-fill-soft" d="M84 142 C92 116 110 98 136 89 L152 87 C132 100 112 120 100 150 Z" />
        <path className="vd-fill-soft" d={`M84 ${mirrorY(142)} C92 ${mirrorY(116)} 110 ${mirrorY(98)} 136 ${mirrorY(89)} L152 ${mirrorY(87)} C132 ${mirrorY(100)} 112 ${mirrorY(120)} 100 ${mirrorY(150)} Z`} />
        {/* 후미등 */}
        <path className="vd-fill-soft" d="M906 98 C922 110 930 128 932 152 L921 152 C918 134 912 118 898 104 Z" />
        <path className="vd-fill-soft" d={`M906 ${mirrorY(98)} C922 ${mirrorY(110)} 930 ${mirrorY(128)} 932 ${mirrorY(152)} L921 ${mirrorY(152)} C918 ${mirrorY(134)} 912 ${mirrorY(118)} 898 ${mirrorY(104)} Z`} />
      </g>

      {/* 6. 엔진룸 — 정기 관리 항목(차콜): 엔진(엔진오일)·에어클리너·배터리 */}
      <g className="vd-managed">
        {/* 에어클리너 상자 + 흡기 덕트(스로틀까지) */}
        <path className="vd-duct" d="M196 128 C232 132 262 140 288 160" />
        <circle className="vd-part" cx="292" cy="164" r="7" />
        <rect className="vd-part" x="136" y="104" width="60" height="42" rx="7" />
        <path className="vd-detail" d="M144 112 H188 M144 138 H188" />
        <circle cx="140" cy="108" r="1.6" className="vd-dot" />
        <circle cx="192" cy="108" r="1.6" className="vd-dot" />
        <circle cx="140" cy="142" r="1.6" className="vd-dot" />
        <circle cx="192" cy="142" r="1.6" className="vd-dot" />
        {/* 엔진 본체(가로 배치 4기통) */}
        <rect className="vd-part" x="166" y="150" width="110" height="168" rx="14" />
        {/* 헤드 커버: 가장자리 볼트 + 가운데 점화 코일 4개 */}
        <rect className="vd-part-inner" x="180" y="160" width="82" height="148" rx="10" />
        {[168, 200, 234, 268, 300].map((y) => (
          <g key={y}>
            <circle className="vd-dot" cx="185" cy={y} r="1.6" />
            <circle className="vd-dot" cx="257" cy={y} r="1.6" />
          </g>
        ))}
        {[174, 210, 246, 282].map((y) => (
          <g key={y}>
            <rect className="vd-part" x="210" y={y} width="28" height="20" rx="4" />
            <rect className="vd-part-inner" x="238" y={y + 6} width="7" height="8" rx="1.5" />
            <circle className="vd-dot" cx="224" cy={y + 10} r="2.6" />
          </g>
        ))}
        {/* 오일 필터(엔진 앞 아래) */}
        <circle className="vd-part" cx="160" cy="300" r="9" />
        <circle className="vd-part-inner" cx="160" cy="300" r="3.5" />
        {/* 엔진오일 주입구(캡) */}
        <circle className="vd-cap" cx="196" cy="186" r="10" />
        <path className="vd-cap-mark" d="M190 186 H202 M196 180 V192" />
        {/* 오일 게이지 손잡이 */}
        <circle className="vd-part-inner" cx="252" cy="296" r="5" />
        <path d="M249 292 L242 284" />
        {/* 배터리 + 단자 */}
        <rect className="vd-part" x="118" y="326" width="54" height="40" rx="5" />
        <rect className="vd-part-inner" x="124" y="332" width="42" height="28" rx="3" />
        <circle className="vd-terminal" cx="128" cy="336" r="4" />
        <circle className="vd-terminal" cx="162" cy="336" r="4" />
        <path className="vd-cap-mark" d="M125 336 H131 M159 336 H165 M162 333 V339" />
      </g>

      {/* 7. 실내 — 일반 구조(실버): 대시보드·좌석·콘솔·핸들 */}
      <g className="vd-general">
        <path className="vd-interior" d="M336 110 C352 107 366 107 378 110 L378 370 C366 373 352 373 336 370 C330 300 330 180 336 110 Z" />
        {/* 가운데 화면·송풍구, 계기판(운전석) */}
        <rect className="vd-soft" x="364" y="216" width="12" height="48" rx="3" />
        <path className="vd-detail" d="M344 206 H372 M344 274 H372 M360 292 C368 300 368 336 360 344" />
        {/* 문 안쪽 트림 */}
        <path className="vd-detail" d="M384 104 C450 100 640 100 708 106 M384 376 C450 380 640 380 708 374" />
        <rect className="vd-interior" x="380" y="226" width="182" height="28" rx="8" />
        <circle cx="470" cy="240" r="6" />
        <rect className="vd-interior" x="520" y="230" width="40" height="20" rx="6" />
        {/* 핸들(운전석 = 아래) */}
        <path className="vd-interior" d="M378 318 H386" />
        <ellipse className="vd-wheel" cx="392" cy="318" rx="7" ry="31" />
        <path d="M392 287 V349 M386 318 H398" />
        <Seat x={430} y={148} h={72} />
        <Seat x={430} y={260} h={72} />
        {/* 뒷좌석 */}
        <g className="vd-seat">
          <rect x="612" y="128" width="58" height="224" rx="14" />
          <rect x="668" y="124" width="32" height="232" rx="11" />
          <path className="vd-detail" d="M612 202 H700 M612 278 H700" />
          {[150, 225, 300].map((y) => (
            <rect key={y} x="700" y={y} width="11" height="30" rx="4" />
          ))}
        </g>
      </g>

      {/* 8. 에어컨필터(조수석 대시보드 안) — 정기 관리 항목(차콜) */}
      <g className="vd-managed">
        <rect className="vd-part" x="343" y="142" width="26" height="44" rx="4" />
        <path className="vd-detail" d={Array.from({ length: 7 }, (_, i) => `M347 ${149 + i * 5} H365`).join(' ')} />
      </g>

      {/* 9. 유리·지붕(투시) — 앞유리·뒷유리·A·C 필러 */}
      <g className="vd-line">
        <path className="vd-glass" d="M326 100 C370 98 410 104 446 114 L446 366 C410 376 370 382 326 380 C318 310 318 170 326 100 Z" />
        <path className="vd-glass" d="M720 114 C760 116 792 126 812 140 C818 200 818 280 812 340 C792 354 760 364 720 366 Z" />
        <path className="vd-roof" d="M446 114 H720 M446 366 H720" />
        {/* B 필러(옆유리 사이) */}
        <path d="M572 88 L576 114 M572 392 L576 366" />
        <path className="vd-detail" d="M352 112 C344 160 344 320 352 368 M740 122 C752 180 752 300 740 358" />
        {/* 와이퍼 */}
        <path className="vd-detail" d="M330 260 L372 150 M330 340 L370 234" />
      </g>

      {/* 10. 사이드미러 */}
      <g className="vd-line">
        <path className="vd-fill-white" d="M352 84 C350 70 358 56 372 52 L394 52 C400 54 400 62 394 66 L372 82 Z" />
        <path className="vd-fill-white" d={`M352 ${mirrorY(84)} C350 ${mirrorY(70)} 358 ${mirrorY(56)} 372 ${mirrorY(52)} L394 ${mirrorY(52)} C400 ${mirrorY(54)} 400 ${mirrorY(62)} 394 ${mirrorY(66)} L372 ${mirrorY(82)} Z`} />
      </g>

      {/* 11. 차체 외곽선 */}
      <path className="vd-outline" d={BODY} />

      {/* 12. 바퀴 4개(타이어)와 브레이크 — 정기 관리 항목(차콜), 차체 선 위에 */}
      <g className="vd-managed">
        {WHEELS.map((w) => (
          <Tire key={`${w.cx}-${w.cy}`} {...w} />
        ))}
        {WHEELS.map((w) => (
          <Brake key={`${w.cx}-${w.cy}`} {...w} />
        ))}
      </g>
    </g>
  )
}
