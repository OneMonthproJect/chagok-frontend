// 04 운영 지원 화면 문구·표시 규칙 (P1-보완 04, 사장 전용). 계산은 서버 몫 — 여기서는 받은 값을 글자로 바꾸기만 한다
// (건수·비율을 다시 세지 않는다, CONVENTIONS 7장). 비율 null은 「—」(계산할 수 없음)이고 0%와 다르다.

import { dateDotText } from '@/shared/lib/date'
import type {
  Band, BriefingTaskKey, BriefingUnit, ChartSummary, Comparison, ContactResultKey, RecordTypeKey, Recovery, ReportResponse, ReservationStatusKey,
  Suggestion, SummaryChart, Weekday,
} from './types'

export const BRIEFING_TEXT = {
  TITLE: '오늘 운영 브리핑',
  DESC: '오늘 먼저 확인할 업무를 급한 순서대로 모았습니다. 숫자는 정비소에 쌓인 예약·연락·정비 기록으로 센 값입니다.',
  TASKS_TITLE: '확인할 업무',
  CUSTOMERS: (n: number) => `오늘 확인할 고객 ${n}명`,
  CUSTOMERS_NOTE: '재점검 미연락·연락 후 미예약·취소 후 미재예약 고객을 한 번씩만 센 수입니다.',
  LOAD_FAILED: '운영 브리핑을 불러오지 못했습니다.',
  EMPTY_TASK: '해당 없음',
  MORE: (n: number) => `외 ${n}건`,
  SLOTS_TITLE: '내일부터 7일 등록 예약',
  SLOTS_NOTE: '영업시간·작업 가능 대수 정보가 없어 「예약 가능」이 아니라 등록된 예약 수만 보입니다.',
  OPEN_REPORT: '운영 분석 보기',
} as const

export const TASK_LABELS: Record<BriefingTaskKey, string> = {
  PAST_DUE_RESERVATION: '처리 필요 예약',
  DUE_NOT_CONTACTED: '재점검 도래 · 미연락',
  SOON_NOT_CONTACTED: '재점검 임박 · 미연락',
  CONTACTED_NO_RESERVATION: '연락 후 미예약',
  CANCELED_NOT_REBOOKED: '취소 후 미재예약',
  TODAY_RESERVATIONS: '오늘 예약',
}

const UNIT_WORDS: Record<BriefingUnit, string> = { RESERVATION: '건', VEHICLE: '대', CUSTOMER: '명' }

/** 업무 건수 글자. 대상 수가 건수와 다르면(한 고객 여러 차량) 함께: 「차량 3대 · 고객 2명」 */
export function taskCountText(key: BriefingTaskKey, count: number, targetCount: number, unit: BriefingUnit): string {
  if (key === 'DUE_NOT_CONTACTED' || key === 'SOON_NOT_CONTACTED') return `차량 ${count}대 · 고객 ${targetCount}명`
  return `${count}${UNIT_WORDS[unit]}`
}

/** 목록에 처음 보이는 줄 수(나머지는 「외 n건」 — 서버는 최대 20건) */
export const TASK_PREVIEW = 3

export const REPORT_TEXT = {
  TITLE: '운영 분석',
  DESC: '정비소에 쌓인 예약·방문·연락·정비 기록으로 센 숫자입니다. 추정값은 없고, 계산할 수 없는 비율은 「—」로 보입니다.',
  LOAD_FAILED: '운영 분석을 불러오지 못했습니다.',
  NO_SUGGESTION: '지금 조건에 맞는 제안이 없습니다.',
  WEEKDAY_NOTE: '하루 평균 = 그 요일 예약 수 ÷ 기간 안 그 요일 날짜 수(휴무일도 포함 — 영업일 정보 없음).',
  ASSIGNEE_NOTE: '담당별 배정 건수입니다. 소요 시간·난이도 정보가 없어 업무 평가에 쓰지 않습니다.',
  ITEM_NOTE: '기록일이 기간 안인 정비 기록 수입니다(방문 횟수가 아님).',
  CANCEL_NOTE: '취소한 예약을 등록한 뒤 새로 등록된 예약(취소·노쇼 제외)도, 취소된 예약 날짜 이후 방문도 없는 차량입니다. 같은 정비 목적의 재예약인지는 알 수 없습니다.',
  RESERVED_RATE_NOTE: '연락 결과를 「예약함」으로 남긴 비율입니다. 「예약함」 연락에서 바로 등록한 예약만 연결로 세고, 연결 기능 전 기록·따로 등록한 예약은 세지 않아 전환율이 아닙니다.',
  CANCELLATION_NOTE: '취소 시각이 기록된 취소만 셉니다. 「14일 안 재예약」은 취소한 때부터 14일 안에 같은 차량에 새로 등록된 예약(취소·노쇼 제외)이 있는 비율이고, 취소 전에 이미 잡아 둔 예약은 치지 않습니다.',
  RETURNING_NOTE: '기간 안 방문 고객 중 그 전에도 방문한 고객의 비율입니다(고객 집계와 같은 기준, 장기 유지율이 아님).',
} as const

/** 그래프 범주색 고정 순서(insights.css --viz-1~6, 검증된 팔레트). 계열은 이 순서대로만 쓰고 돌려 쓰지 않는다 */
export const SERIES = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)', 'var(--viz-5)', 'var(--viz-6)']

/** 기간 버튼(P2-E2: 1년 추가, 서버 상한 366일). 「직접 선택」은 공통 기간 팝업(chagok-frontend#225) 뒤 */
export const PERIOD_PRESETS = [7, 30, 90, 365] as const

/** 기간 버튼 글자 — 365일은 「최근 1년」 */
export function presetLabel(days: number): string {
  return days === 365 ? '최근 1년' : `최근 ${days}일`
}

/** 운영 분석 탭 — 중요도 순(사용자 결정 2026-12-03: 한 화면에 몰지 않고 탭으로 나눔). 첫 탭(요약)은 주소에 넣지 않는다 */
export const REPORT_TABS = [
  { key: 'summary', label: '요약' },
  { key: 'reservations', label: '예약' },
  { key: 'customers', label: '고객·연락' },
  { key: 'work', label: '정비·담당' },
  { key: 'vehicles', label: '차량' }, // P2-E3 — 같은 화면 안 탭(새 화면·메뉴 아님)
] as const
export type ReportTab = (typeof REPORT_TABS)[number]['key']
export const DEFAULT_REPORT_TAB: ReportTab = 'summary'

/** 주소의 ?tab= 값 → 탭(모르는 값이면 요약) */
export function parseReportTab(value: string | null): ReportTab {
  return REPORT_TABS.some((t) => t.key === value) ? (value as ReportTab) : DEFAULT_REPORT_TAB
}

export const STATUS_LABELS: Record<ReservationStatusKey, string> = {
  RESERVED: '예약', IN_PROGRESS: '진행중', COMPLETED: '방문 완료', CANCELED: '취소', NO_SHOW: '노쇼',
}
export const CONTACT_RESULT_LABELS: Record<ContactResultKey, string> = {
  RESERVED: '예약함', ABSENT: '부재', ALREADY_DONE: '이미 정비함', CONTACTED: '연락함', WRONG_NUMBER: '번호 오류', REFUSED: '연락 거부',
}
export const RECORD_TYPE_WORDS: Record<RecordTypeKey, string> = { REPLACE: '교체', INSPECT: '점검', EXTERNAL: '외부', DECLINE: '거절' }
export const WEEKDAY_LABELS: Record<Weekday, string> = {
  MONDAY: '월', TUESDAY: '화', WEDNESDAY: '수', THURSDAY: '목', FRIDAY: '금', SATURDAY: '토', SUNDAY: '일',
}

/** 표본 적음 기준 — 분모가 이 값 미만이면 비율 옆에 「표본 적음(n건)」(PM 결정 5장 ①, chagok-docs#315 issuecomment-7343928641). 분모 0은 비율 null → 「—」 */
export const SMALL_SAMPLE = 5

/** 분모 n이 1~4면 「표본 적음(n건)」, 그 밖(0 포함)이면 null. 0은 비율이 「—」(산정 불가)라 따로 붙이지 않는다 */
export function sampleNote(base: number): string | null {
  return base > 0 && base < SMALL_SAMPLE ? `표본 적음(${base}건)` : null
}

/** 비율(0~1) → 「12.5%」, null(분모 0) → 「—」 */
export function rateText(rate: number | null): string {
  if (rate == null) return '—'
  return `${Math.round(rate * 1000) / 10}%`
}

/** 하루 평균 → 「1.5건」, null(그 요일 날짜 없음) → 「—」 */
export function averageText(average: number | null): string {
  return average == null ? '—' : `${average}건`
}

/** 이전 기간 대비 차이(서버 totalChange) → 「+4」·「−2」·「변화 없음」 */
export function deltaText(change: number): string {
  if (change === 0) return '변화 없음'
  return change > 0 ? `+${change}` : `−${Math.abs(change)}`
}

/**
 * 직전 기간 비교 한 줄(서버 comparison 그대로, 계산 없음). 건수는 차이, 비율은 「직전 a → 이번 b」,
 * 서버가 비교 불가(분모 5건 미만·값 없음)로 보낸 비율은 증감을 쓰지 않는다
 */
export function compareText(c: Comparison | undefined): string | null {
  if (!c) return null
  // COUNT 증감이 없으면(null) 0으로 바꾸지 않고 문장을 내지 않는다
  if (c.unit === 'COUNT') return c.change == null ? null : `직전 기간 대비 ${deltaText(c.change)}`
  if (!c.comparable) return '직전 기간과 비교하지 않음(분모 5건 미만)'
  return `직전 ${rateText(c.previous)} → ${rateText(c.current)}`
}

/** 회복 지표 아래 줄: 「n건 / 관찰 m건」 + 관찰 중이면 「· 관찰 중 k건」 (서버 값 그대로) */
export function recoverySub(rec: Recovery | undefined): string {
  if (!rec) return ''
  const base = `${rec.count}건 / 관찰 ${rec.observed}건`
  return rec.pending > 0 ? `${base} · 관찰 중 ${rec.pending}건` : base
}

/** 제안의 대안 2개(서버 evidence.alternatives) — 없으면 빈 배열 */
export function alternativesOf(s: Suggestion): string[] {
  const alt = s.evidence?.alternatives
  return Array.isArray(alt) ? alt.filter((a): a is string => typeof a === 'string') : []
}

/** 연식 구간 → 「2015~2019년식」 */
export function yearBandText(b: Band): string {
  return `${b.from}~${b.to}년식`
}

/** 주행거리 구간 → 「0~5만 km」(구간 끝 + 1을 만 km로) */
export function mileageBandText(b: Band): string {
  return `${b.from / 10000}~${(b.to + 1) / 10000}만 km`
}

/** 구간 안 교체 항목 상위 3개 → 「엔진오일 5건 · 브레이크 2건」 */
export function bandItemsText(b: Band): string {
  return b.items.slice(0, 3).map((i) => `${i.name || '(이름 없음)'} ${i.count}건`).join(' · ')
}

/** 차트 키로 서버 요약을 찾는다(없으면 undefined — 예전 응답) */
export function summaryFor(report: ReportResponse, chart: SummaryChart): ChartSummary | undefined {
  return report.summaries?.find((s) => s.chart === chart)
}

export function periodText(from: string, to: string): string {
  return `${dateDotText(from)} ~ ${dateDotText(to)}`
}

/** 기간 버튼 → 쿼리(오늘까지 n일, 서울 날짜). 서버도 같은 기본값이라 30일은 쿼리를 비운다 */
export function presetQuery(days: number, today: string): { from?: string; to?: string } {
  if (days === 30) return {}
  const [y, m, d] = today.split('-').map(Number)
  const from = new Date(Date.UTC(y, m - 1, d - (days - 1))).toISOString().slice(0, 10)
  return { from, to: today }
}

/** 취소 시점 구간 순서·이름 (58 cancellations.leadTime) */
export const LEAD_TIME_LABELS = [
  { key: 'SAME_DAY', label: '당일·지난 뒤' },
  { key: 'D1_2', label: '1~2일 전' },
  { key: 'D3_7', label: '3~7일 전' },
  { key: 'D8_PLUS', label: '8일 이상 전' },
] as const

/** 취소 시각이 기록되기 전 취소가 있으면 두 지표에서 뺐다는 한 줄 — 없으면 null */
export function noTimeNote(withoutTime: number): string | null {
  return withoutTime > 0 ? `취소 시각이 기록되기 전 취소 ${withoutTime}건은 이 두 지표에서 뺐습니다.` : null
}

/** 취소 사유 글자 (P2-E2 3단계, 서버 cancelReasons.byReason 키 순서 그대로) */
export const CANCEL_REASON_LABELS: { key: 'CUSTOMER_SCHEDULE' | 'DONE_ELSEWHERE' | 'NOT_NEEDED' | 'SHOP_SCHEDULE' | 'OTHER'; label: string }[] = [
  { key: 'CUSTOMER_SCHEDULE', label: '고객 일정 변경' },
  { key: 'DONE_ELSEWHERE', label: '다른 곳에서 정비' },
  { key: 'NOT_NEEDED', label: '정비가 필요 없어짐' },
  { key: 'SHOP_SCHEDULE', label: '정비소 사정' },
  { key: 'OTHER', label: '기타' },
]
