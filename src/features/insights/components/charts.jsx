// 운영 분석 그래프 부품 (P1-보완 04). 라이브러리 없이 SVG로 그린다(설치 없음, 운영 번들 증가 최소).
// 원칙(dataviz 절차): 정보에 맞는 형태(선=추이, 도넛=구성비, 히트맵=요일×시간, 막대=비교), 범주색은 검증된 고정 순서(--viz-1~6,
// 색각 이상 인접 ΔE ≥ 11.8 통과 — 대비 3:1 미만 색이 있어 값 글자·범례·표 보기를 늘 함께 둔다), 크기는 단일 색 농도(히트맵).
// 이중 축 없음. 마우스를 올리면 SVG title로 값이 보이고, 화면 읽기는 그림 대신 범례·표(표로 보기)를 읽는다.

import { useEffect, useRef, useState } from 'react'
import { rateText } from '../insightsFlow'

/** 요소의 실제 가로 폭(px). 그래프를 그 폭으로 그려 글자 크기가 화면 폭에 따라 커지지 않게 한다. 재기 전·jsdom은 fallback */
function useWidth(fallback) {
  const ref = useRef(null)
  const [width, setWidth] = useState(fallback)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width)
      if (w > 0) setWidth(w)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

const SEQUENTIAL = ['var(--viz-seq-1)', 'var(--viz-seq-2)', 'var(--viz-seq-3)', 'var(--viz-seq-4)', 'var(--viz-seq-5)', 'var(--viz-seq-6)']

/** 0부터 max 이상인 보기 좋은 눈금 상한과 간격 (정수 건수용) */
function niceScale(max) {
  if (max <= 4) return { top: Math.max(max, 1), step: 1 }
  const raw = max / 4
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw)
  return { top: Math.ceil(max / step) * step, step }
}

export function Legend({ items }) {
  return (
    <ul className="viz-legend">
      {items.map((item) => (
        <li key={item.label}>
          <span
            className={`viz-legend__swatch${item.dashed ? ' viz-legend__swatch--dashed' : ''}`}
            style={item.dashed ? { color: item.color } : { background: item.color }}
            aria-hidden="true"
          />
          {item.label}
          {item.value != null && <strong>{item.value}</strong>}
        </li>
      ))}
    </ul>
  )
}

/**
 * 선 그래프 (날짜별 추이). series: [{ label, color, values }], labels: x축 글자(날짜). 한 축(건수)만 쓴다.
 * 두 번째 계열부터 점선 — 색만으로 계열을 가르지 않게(색각 이상·흑백 인쇄). 범례 견본도 같은 점선.
 */
export function LineChart({ series, labels, ariaLabel }) {
  const [ref, W] = useWidth(640)
  const H = 220
  const pad = { l: 36, r: 12, t: 12, b: 28 }
  const max = Math.max(0, ...series.flatMap((s) => s.values))
  const { top, step } = niceScale(max)
  const n = labels.length
  const x = (i) => pad.l + (n <= 1 ? 0 : (i * (W - pad.l - pad.r)) / (n - 1))
  const y = (v) => H - pad.b - (v / top) * (H - pad.t - pad.b)
  const ticks = []
  for (let v = 0; v <= top; v += step) ticks.push(v)
  const xTicks = n <= 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1]
  return (
    <figure className="viz" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="viz-svg viz-svg--line" role="img" aria-label={ariaLabel}>
        {ticks.map((v) => (
          <g key={v}>
            <line className="viz-grid" x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} />
            <text className="viz-tick" x={pad.l - 6} y={y(v) + 4} textAnchor="end">{v}</text>
          </g>
        ))}
        {xTicks.map((i) => (
          <text key={i} className="viz-tick" x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{labels[i]}</text>
        ))}
        {series.map((s, si) => (
          <g key={s.label}>
            <polyline className={`viz-line${si > 0 ? ' viz-line--dashed' : ''}`} stroke={s.color} points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
            {s.values.map((v, i) => (
              <g key={i}>
                {n <= 31 && <circle className="viz-dot" cx={x(i)} cy={y(v)} r="3" fill={s.color} />}
                <circle cx={x(i)} cy={y(v)} r="9" fill="transparent">
                  <title>{`${labels[i]} ${s.label} ${v}건`}</title>
                </circle>
              </g>
            ))}
          </g>
        ))}
      </svg>
      <Legend items={series.map((s, si) => ({ label: s.label, color: s.color, dashed: si > 0 }))} />
    </figure>
  )
}

/**
 * 도넛 (구성비). slices: [{ label, value, rate, color }] — rate는 서버가 준 비율(0~1, 분모 0이면 null → 「—」).
 * 조각 각도만 value로 그리고, 글자로 보이는 %는 서버 rate를 그대로 쓴다(화면에서 비율을 다시 세지 않음).
 */
export function DonutChart({ slices, centerLabel, ariaLabel, unit = '건' }) {
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  const R = 70
  const r = 44
  const C = 90
  let angle = -Math.PI / 2
  const arcs = slices.filter((s) => s.value > 0).map((s) => {
    const sweep = (s.value / total) * Math.PI * 2
    const a0 = angle
    const a1 = angle + sweep
    angle = a1
    const large = sweep > Math.PI ? 1 : 0
    const p = (rad, radius) => `${C + radius * Math.cos(rad)} ${C + radius * Math.sin(rad)}`
    // 한 조각이 전부면 원 두 개로(호 끝점이 같아 그려지지 않으므로)
    const d = sweep >= Math.PI * 2 - 1e-6
      ? `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R} L ${C - 0.01} ${C - r} A ${r} ${r} 0 1 0 ${C} ${C - r} Z`
      : `M ${p(a0, R)} A ${R} ${R} 0 ${large} 1 ${p(a1, R)} L ${p(a1, r)} A ${r} ${r} 0 ${large} 0 ${p(a0, r)} Z`
    return { ...s, d }
  })
  return (
    <figure className="viz viz--donut">
      <svg viewBox="0 0 180 180" className="viz-svg viz-svg--donut" role="img" aria-label={ariaLabel}>
        {total === 0 && <circle cx={C} cy={C} r={(R + r) / 2} className="viz-empty-ring" strokeWidth={R - r} />}
        {arcs.map((a) => (
          <path key={a.label} d={a.d} fill={a.color} className="viz-arc">
            <title>{`${a.label} ${a.value}${unit} (${rateText(a.rate)})`}</title>
          </path>
        ))}
        <text x={C} y={C - 4} textAnchor="middle" className="viz-center-value">{total}{unit}</text>
        <text x={C} y={C + 16} textAnchor="middle" className="viz-center-label">{centerLabel}</text>
      </svg>
      <Legend
        items={slices.map((s) => ({
          label: s.label, color: s.color,
          value: `${s.value}${unit}${s.rate != null ? ` · ${rateText(s.rate)}` : ''}`,
        }))}
      />
    </figure>
  )
}

/**
 * 히트맵 (시간×요일 예약 수). rows: [{ key, label }] (시간, 위→아래), cols: [{ key, label }] (요일, 왼→오), value(rowKey, colKey) → 건수.
 * 색은 한 색의 농도(많을수록 진함), 0은 거의 바탕색. 칸 안에 건수 글자를 함께 쓴다(색만으로 읽지 않게).
 */
// muted(row, col)이 true인 칸은 빗금(영업하지 않은 시간, E1 연동) — 값·색 규칙은 그대로, 칸 모양만 구분한다
export function Heatmap({ rows, cols, value, ariaLabel, muted = null }) {
  const max = Math.max(0, ...rows.flatMap((row) => cols.map((col) => value(row.key, col.key))))
  const shade = (v) => (v === 0 || max === 0 ? 'var(--viz-seq-0)' : SEQUENTIAL[Math.min(SEQUENTIAL.length - 1, Math.floor(((v - 1) / Math.max(max, 1)) * SEQUENTIAL.length))])
  const dark = (v) => max > 0 && v / max > 0.5
  return (
    <figure className="viz">
      <div className="viz-heatmap" role="img" aria-label={ariaLabel} style={{ gridTemplateColumns: `3em repeat(${cols.length}, minmax(36px, 1fr))` }}>
        <span />
        {cols.map((col) => <span key={col.key} className="viz-heatmap__col">{col.label}</span>)}
        {rows.map((row) => (
          <div key={row.key} className="viz-heatmap__row">
            <span className="viz-heatmap__label">{row.label}</span>
            {cols.map((col) => {
              const v = value(row.key, col.key)
              const closed = muted ? muted(row.key, col.key) : false
              return (
                <span key={col.key} className={`viz-heatmap__cell${dark(v) ? ' is-dark' : ''}${closed ? ' is-closed' : ''}`} style={{ backgroundColor: shade(v) }}
                  title={`${col.label}요일 ${row.label} ${v}건${closed ? ' · 영업하지 않은 시간' : ''}`}>
                  {v > 0 ? v : ''}
                </span>
              )
            })}
          </div>
        ))}
      </div>
      <div className="viz-scale" aria-hidden="true">
        <span>적음</span>
        {['var(--viz-seq-0)', ...SEQUENTIAL].map((c) => <i key={c} style={{ background: c }} />)}
        <span>많음</span>
      </div>
    </figure>
  )
}

/**
 * 가로 막대 (항목 비교). rows: [{ label, detail?, values: number[] }], series: [{ label, color }].
 * stacked면 한 막대 안에 구분별로 쌓고(합계가 길이), 아니면 계열마다 막대를 나란히 둔다. 값 글자를 막대 끝에 쓴다.
 * overlay면 계열을 한 줄에 겹친다: 첫 계열(긴 막대)을 뒤에, 다음 계열을 앞에 깐다. 값 글자는 이름 옆 detail에 쓴다.
 */
export function BarChart({ rows, series, stacked = false, overlay = false, unit = '건', ariaLabel }) {
  const max = Math.max(1, ...rows.map((row) => (stacked ? row.values.reduce((a, b) => a + b, 0) : Math.max(0, ...row.values))))
  return (
    <figure className="viz">
      <div className={`viz-bars${overlay ? ' viz-bars--overlay' : ''}`} role="img" aria-label={ariaLabel}>
        {rows.map((row) => (
          <div key={row.label} className="viz-bars__row">
            <span className="viz-bars__label">
              {row.label}
              {row.detail && <span className="viz-bars__detail">{row.detail}</span>}
            </span>
            <div className="viz-bars__tracks">
              {overlay ? (
                <div className="viz-bars__track viz-bars__track--overlay">
                  {row.values.map((v, i) => (
                    <span key={i} className="viz-bars__fill viz-bars__fill--layer" style={{ width: `${(v / max) * 100}%`, background: series[i].color }} title={`${row.label} ${series[i].label} ${v}${unit}`} />
                  ))}
                </div>
              ) : stacked ? (
                <div className="viz-bars__track">
                  {row.values.map((v, i) => v > 0 && (
                    <span key={i} className="viz-bars__fill" style={{ width: `${(v / max) * 100}%`, background: series[i].color }} title={`${row.label} ${series[i].label} ${v}${unit}`} />
                  ))}
                  <span className="viz-bars__value">{row.values.reduce((a, b) => a + b, 0)}{unit}</span>
                </div>
              ) : row.values.map((v, i) => (
                <div key={i} className="viz-bars__track">
                  <span className="viz-bars__fill" style={{ width: `${(v / max) * 100}%`, background: series[i].color }} title={`${row.label} ${series[i].label} ${v}${unit}`} />
                  <span className="viz-bars__value">{v}{unit}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {series.length > 1 && <Legend items={series} />}
    </figure>
  )
}
