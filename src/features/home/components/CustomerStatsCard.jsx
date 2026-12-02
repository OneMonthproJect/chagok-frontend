import { useId, useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import { STATS_BASIS, formatStatsDate, presetRange, validateCustomRange } from '../statsPeriod'
import { useCustomerStats } from '../useCustomerStats'
import './CustomerStatsCard.css'

// 홈 요약 줄 「고객 집계」 카드 (09 S-02 P1, F-STAT-01, 08 30, chagok-frontend#116). 사장·정비사 공통.
// - 숫자는 30 응답 그대로. 재방문·신규를 화면에서 다시 세지 않는다(정의는 04 한 곳).
// - P1-보완(chagok-docs#317 04 통계 신뢰): 30 newCustomers는 `customer.created_at`(차곡에 등록한 날) 기준이라 「신규 등록 고객」으로 쓴다
//   (처음 방문한 고객과 같은 뜻으로 보이지 않게). 계산식은 바꾸지 않는다. 「집계 기준」을 펼치면 정의와
//   「조회할 때 지금 기록으로 다시 센다(지난 기간도 바뀔 수 있음)」를 보인다.
// - 기간: 이번 달(기본)·지난달은 그 달 1일~말일. 직접 선택은 시작일·종료일을 고르고 [조회]를 눌러야 요청한다(입력 중에는 부르지 않음).
// - 실패하면 공통 안내 + [다시 시도](자동 재요청 없음, POL-125). 숫자 칸 누르기(드릴다운)는 09에 없어 두지 않는다.
// - compact: 홈 위쪽 요약 줄에서 [오늘 예약]·[오늘 연락할 고객] 카드 옆에 같은 높이로 둘 때(#144 후속). 내용·동작은 같고 모양만 작다.
// 사용: <CustomerStatsCard today={todaySeoul()} compact />
const PRESETS = [
  { key: 'thisMonth', label: '이번 달' },
  { key: 'lastMonth', label: '지난달' },
  { key: 'custom', label: '직접 선택' },
]

export default function CustomerStatsCard({ today, compact = false }) {
  const titleId = useId()
  const [preset, setPreset] = useState('thisMonth')
  const [period, setPeriod] = useState(() => presetRange('thisMonth', today))
  const [draft, setDraft] = useState(period)
  const [errors, setErrors] = useState({})
  const stats = useCustomerStats(period)

  const choose = (key) => {
    setPreset(key)
    setErrors({})
    if (key === 'custom') setDraft(period) // 지금 보는 기간에서 시작한다. [조회] 전에는 요청하지 않는다
    else setPeriod(presetRange(key, today))
  }

  const apply = (event) => {
    event.preventDefault()
    const next = validateCustomRange(draft.from, draft.to)
    setErrors(next)
    if (Object.keys(next).length === 0) setPeriod({ from: draft.from, to: draft.to })
  }

  const edit = (field) => (event) => {
    const value = event.target.value
    setDraft((d) => ({ ...d, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined })) // 입력하면 그 칸 오류를 지운다
  }

  const data = stats.status === 'ready' ? stats.data : null
  const value = (n) => (data ? n : '–')

  return (
    <section className={`stats-card${compact ? ' stats-card--compact' : ''}`} aria-labelledby={titleId}>
      <div className="stats-card__head">
        <div>
          <h2 id={titleId} className="stats-card__title">고객 집계</h2>
          <p className="stats-card__sub">
            {formatStatsDate(period.from)} ~ {formatStatsDate(period.to)}
          </p>
        </div>
        <div className="stats-card__presets" role="group" aria-label="집계 기간">
          {PRESETS.map((p) => (
            <button key={p.key} type="button" aria-pressed={preset === p.key} onClick={() => choose(p.key)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="stats-card__body">
        {preset === 'custom' && (
          <form className="stats-card__range" onSubmit={apply} noValidate>
            <FormField label="시작일" required error={errors.from}>
              <input type="date" value={draft.from} onChange={edit('from')} />
            </FormField>
            <FormField label="종료일" required error={errors.to}>
              <input type="date" value={draft.to} onChange={edit('to')} />
            </FormField>
            <Button type="submit" variant="secondary" size="sm">조회</Button>
          </form>
        )}

        {stats.status === 'error' ? (
          <ErrorNotice title="고객 집계를 불러오지 못했습니다." error={stats.error} onRetry={stats.reload} />
        ) : (
          <dl className="stats-card__numbers" aria-busy={stats.status === 'loading'}>
            <div className="stats-card__number">
              <dt>신규 등록 고객</dt>
              <dd>{value(data?.newCustomers)}<span>명</span></dd>
            </div>
            <div className="stats-card__number">
              <dt>재방문 고객</dt>
              <dd>{value(data?.returningCustomers)}<span>명</span></dd>
            </div>
          </dl>
        )}
        <details className="stats-card__basis">
          <summary>집계 기준</summary>
          <ul>
            {STATS_BASIS.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  )
}
