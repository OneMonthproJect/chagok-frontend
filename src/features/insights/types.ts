// 04 운영 지원 — API 57 운영 브리핑·58 운영 분석 (P1-보완 04, 사장 전용, 계약 chagok-docs#317 issuecomment-7344348004·7344703034).
// 필드 이름·null 가능 여부는 서버 응답(chagok-backend#205 BriefingResponse·ReportResponse)과 글자까지 같다. 계약 원본은 08 8.9(57)·8.10(58, P2-E2·E3는 「P2-E2·E3 확장」 절).
// 비율(…Rate)은 분모가 0이면 null — 0%가 아니다(화면 「—」).
// 57 P2-E2 확장(today·NO_SHOW_NOT_FOLLOWED·topTask·inventory·slots.days[].closed)은 계약 chagok-docs#335 issuecomment-7406155741(확정) — 08 반영은 최종 문서 때 일괄(추적: chagok-docs#371).

export type BriefingTaskKey =
  | 'PAST_DUE_RESERVATION'
  | 'DUE_NOT_CONTACTED'
  | 'SOON_NOT_CONTACTED'
  | 'CONTACTED_NO_RESERVATION'
  | 'CANCELED_NOT_REBOOKED'
  | 'NO_SHOW_NOT_FOLLOWED'
  | 'TODAY_RESERVATIONS'

export type BriefingUnit = 'RESERVATION' | 'VEHICLE' | 'CUSTOMER'

/** 57 tasks[].items[] */
export interface BriefingTaskItem {
  /** 처리 필요 예약일 때만 */
  reservationId: number | null
  customerId: number
  customerName: string
  vehicleId: number | null
  plateNumber: string
  /** 그 업무의 기준 날짜(예약 날짜·다음 정비일·연락일·취소·노쇼된 예약의 날짜). null 없음(08 8.9, BE#256) */
  date: string
}

/** 57 tasks[] — 우선순위 순, 0건도 있다 */
export interface BriefingTask {
  key: BriefingTaskKey
  /** 업무 건수 */
  count: number
  /** 중복을 뺀 대상 수(단위 unit). RESERVATION 단위는 예약 건수와 같고, TODAY_RESERVATIONS만 0(건수만, 대상 목록 없음 — PM 확정 chagok-docs#315 issuecomment-7365068668) */
  targetCount: number
  unit: BriefingUnit
  /** 판정 규칙 문구(서버 고정) */
  reason: string
  /** 최대 20 */
  items: BriefingTaskItem[]
}

export interface BriefingDay {
  date: string
  /** 등록 예약 수(쉬는 날에 잡힌 예약도 셈) */
  count: number
  /** 운영시간을 설정한 정비소에서 정기 휴무 요일·임시 휴무 날짜면 true, 미설정이면 늘 false */
  closed: boolean
}

/** 57 slots — 등록 예약이 적은 날(「예약 가능」이 아님, 작업 가능 대수 데이터 없음) */
export interface BriefingSlots {
  days: BriefingDay[]
  /** closed가 아닌 날 가운데 등록 예약이 가장 적은 날짜들. 7일이 모두 쉬는 날이면 빈 배열 */
  lowest: string[]
  hint: string | null
}

/** 57 today — 예약 시각이 오늘(서울)인 예약의 상태별 건수(5개 상태 모두, 0 포함)와 오늘 연락 수 */
export interface BriefingToday {
  byStatus: Record<ReservationStatusKey, number>
  contacts: number
}

/** 57 inventory — 사용 중 부품 품목 수, 그 가운데 75 stockStatus OUT·LOW 품목 수(수량 합 아님) */
export interface BriefingInventory {
  total: number
  out: number
  low: number
}

/** 57 응답 data */
export interface BriefingResponse {
  date: string
  today: BriefingToday
  tasks: BriefingTask[]
  /** tasks 순서대로 count > 0인 첫 업무(TODAY_RESERVATIONS 제외), 모두 0이면 null */
  topTask: Exclude<BriefingTaskKey, 'TODAY_RESERVATIONS'> | null
  distinctCustomerCount: number
  inventory: BriefingInventory
  slots: BriefingSlots
}

export type ReservationStatusKey = 'RESERVED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELED' | 'NO_SHOW'
export type ContactResultKey = 'RESERVED' | 'ABSENT' | 'ALREADY_DONE' | 'CONTACTED' | 'WRONG_NUMBER' | 'REFUSED'
export type RecordTypeKey = 'REPLACE' | 'INSPECT' | 'EXTERNAL' | 'DECLINE'
export type Weekday = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY'

export interface ReportPeriod {
  from: string
  to: string
  days: number
}

export interface ReportReservations {
  total: number
  byStatus: Record<ReservationStatusKey, number>
  /** 상태 → 건수 / total(0~1). total 0이면 값이 null */
  byStatusRate: Record<ReservationStatusKey, number | null>
  cancelRate: number | null
  noShowRate: number | null
  /** 노쇼율 분모 — 예약 시각이 지난 예약 중 취소 아닌 것(「표본 적음(n건)」 표시용) */
  pastReservations: number
  previousTotal: number
  previousCanceled: number
  /** total − previousTotal (이전 기간 대비 차이) */
  totalChange: number
}

/** 날짜별 추이 — 기간의 모든 날짜(0 포함) */
export interface DayCount {
  date: string
  /** 취소 제외 예약 */
  reservations: number
  canceled: number
}

/** 요일×시 예약 수(취소 제외, 0인 칸은 없음) — 히트맵 */
export interface WeekdayHourCount {
  weekday: Weekday
  hour: number
  count: number
}

export interface WeekdayCount {
  weekday: Weekday
  count: number
  /** 기간 안 그 요일 날짜 수(휴무일 포함 — 영업일 기준은 businessHours.byWeekday) */
  days: number
  average: number | null
}

export interface HourCount {
  hour: number
  count: number
}

export interface ReportVisits {
  visits: number
  visitedVehicles: number
  visitedCustomers: number
  returningCustomers: number
  returningRate: number | null
}

export interface ReportContacts {
  total: number
  byResult: Record<ContactResultKey, number>
  /** 결과 → 건수 / total(0~1). total 0이면 값이 null */
  byResultRate: Record<ContactResultKey, number | null>
  /** 기간 안 연락한 고객 수. 연락 → 예약 전환율은 서버가 산정하지 않는다(PM 결정 5장 ④ — 예약함 비율 byResultRate.RESERVED만) */
  contactedCustomers: number
  /** P2-E2 2단계 #39: 기간 안 「부재」 연락 중 7일 안 같은 고객 다음 연락 */
  absentFollowUp: Recovery
}

export interface CanceledItem {
  vehicleId: number
  plateNumber: string
  customerId: number
  customerName: string
  canceledReservationDate: string
}

export interface AssigneeCount {
  staffId: number
  name: string
  reservations: number
  completed: number
}

export interface ItemCount {
  itemId: number
  name: string
  total: number
  byType: Record<RecordTypeKey, number>
}

/** 사실 기반 제안만(PM 결정 5장 ⑥): R2 취소 후 미재예약 → 목록, R3 연락 후 미예약(57 목록과 같은 수) → 브리핑 */
export type SuggestionLink = 'CANCELED_LIST' | 'CONTACTED_LIST' | 'NO_SHOW_LIST' | 'UPCOMING' | 'RESERVATIONS_TAB' | 'WORK_TAB'

export interface Suggestion {
  /** P2-E2 2단계: R6 노쇼 미회복·R7 반복 노쇼 앞으로 예약·R8 칸 집중·R9 직전 취소 증가·R13 담당 집중(평가 아님). 우선순위 순으로 온다 */
  id: 'R2' | 'R3' | 'R6' | 'R7' | 'R8' | 'R9' | 'R13' | 'R10'
  message: string
  evidence: Record<string, unknown>
  link: SuggestionLink
}

/** 취소 시점 구간: 예약 날짜 − 취소 날짜 (0 이하 / 1~2 / 3~7 / 8 이상) */
export type LeadTimeKey = 'SAME_DAY' | 'D1_2' | 'D3_7' | 'D8_PLUS'

/** 58 cancellations — 취소 시각이 있는 취소(withTime)만 두 지표에 센다. 비율은 분모 0이면 null */
export interface ReportCancellations {
  withTime: number
  withoutTime: number
  rebookedWithin14Days: number
  rebookedWithin14DaysRate: number | null
  leadTime: Record<LeadTimeKey, number>
  /** P2-E2 2단계 #30: 취소 날짜 뒤 30일 안 같은 차량 방문 */
  visitedWithin30Days: Recovery
  /** #29: 오늘 기준 최근 12개월 취소 2회 이상 차량 수 */
  repeatVehicles: number
}

/** 회복 지표 — observed(관찰 끝난 분모)·count·rate(분모 0이면 null)·pending(관찰 중, 미회복 아님) */
export interface Recovery {
  observed: number
  count: number
  rate: number | null
  pending: number
}

/** #25 요일×시 칸 결과(취소 포함, 0인 칸 없음) */
export interface OutcomeCell {
  weekday: Weekday
  hour: number
  total: number
  canceled: number
  noShow: number
}

export interface NoShowItem {
  vehicleId: number
  plateNumber: string
  customerId: number
  customerName: string
  noShowDate: string
}

/** 노쇼 분석(#11·#32~#36) — 손실 시간·금액은 없음 */
export interface NoShows {
  count: number
  firstVisitPlanned: number
  repeatVehicles: number
  contactedWithin7Days: Recovery
  rebookedWithin14Days: Recovery
  visitedWithin30Days: Recovery
  slotReused: number
  notRecovered: { count: number; items: NoShowItem[] }
}

/** 58 응답 data */
export interface ReportResponse {
  period: ReportPeriod
  previousPeriod: ReportPeriod
  reservations: ReportReservations
  byDay: DayCount[]
  byWeekday: WeekdayCount[]
  byHour: HourCount[]
  byWeekdayHour: WeekdayHourCount[]
  visits: ReportVisits
  contacts: ReportContacts
  canceledNotRebooked: { count: number; items: CanceledItem[] }
  /** ㉑ 취소 시각 기준 지표 (chagok-backend#224, 계약 chagok-docs#317 issuecomment-7371208653) */
  cancellations: ReportCancellations
  byAssignee: AssigneeCount[]
  byItem: ItemCount[]
  suggestions: Suggestion[]
  /** P2-E2 1단계(계약 chagok-docs#335 issuecomment-7372537183): 기간 끝이 오늘(서울)이면 true — 진행 중 안내 */
  includesToday: boolean
  /** 직전 같은 길이 기간과 비교 — 판단(comparable·direction)은 서버 값 그대로 */
  comparison: Comparison[]
  /** 차트별 요약 1~2문장 — 서버가 규칙·문장 틀로 만든 문장을 그대로 보여 준다(화면에서 문구를 만들지 않음) */
  summaries: ChartSummary[]
  /** P2-E2 2단계(계약 chagok-docs#335 issuecomment-7373056467) */
  byWeekdayHourOutcome: OutcomeCell[]
  noShows: NoShows
  /** P2-E3(계약 chagok-docs#335 issuecomment-7381693062) — 사례일 뿐 공식 주기·고장률·업무 평가가 아님 */
  maintenance: Maintenance
  assigneeLoads: AssigneeLoad[]
  vehicles: VehicleStats
  /** P2-E2 3단계(계약 chagok-docs#335 issuecomment-7401267187, 08 8.10) */
  cancelReasons: CancelReasons
  contactReservations: ContactReservations
  /** E1 연동(chagok-backend#233): 날짜마다 그날 적용된 운영시간 기준. 위 칸의 뜻은 그대로 */
  businessHours: BusinessHours
}

/** 예약 한 건의 그날 운영시간 판정 — 16·19와 같은 순서(임시 휴무 → 정기 휴무 → 영업시간 밖 → 휴게), 그날 운영시간을 모르면(처음 저장 전 등·미설정) UNKNOWN */
export type BusinessSlot = 'IN_HOURS' | 'BREAK' | 'OUTSIDE_HOURS' | 'CLOSED_DAY' | 'CLOSURE' | 'UNKNOWN'

/** 영업시간 기준 — 운영시간을 처음 저장한 날(effectiveFrom) 전은 「모름」이라 영업일 칸에서 뺀다. 가동률은 없음(수용량 없음) */
export interface BusinessHours {
  configured: boolean
  effectiveFrom: string | null
  knownDays: number
  unknownDays: number
  openDays: number
  regularClosedDays: number
  closureDays: number
  /** 기간 안 예약(취소 제외)을 6가지로 — 합 = 응답 최상위 ReportResponse.byWeekday[].count 합(아래 이 묶음의 byWeekday 합이 아님). 미설정이면 전부 UNKNOWN */
  reservationsBySlot: Record<BusinessSlot, number>
  /** 7개, 영업일만 센 요일별 평균(영업일 0이면 null) */
  byWeekday: BusinessWeekday[]
  /** 요일×시 중 영업한 날이 하루라도 있는 칸만 */
  openHours: OpenHour[]
}

export interface BusinessWeekday {
  weekday: Weekday
  openDays: number
  count: number
  average: number | null
}

export interface OpenHour {
  weekday: Weekday
  hour: number
  openDays: number
}

/** 취소 사유 구성(#28). 사유는 직원이 고른 분류(선택값), 고르지 않았거나 기능 전 취소는 notRecorded */
export interface CancelReasons {
  canceled: number
  recorded: number
  notRecorded: number
  byReason: Record<'CUSTOMER_SCHEDULE' | 'DONE_ELSEWHERE' | 'NOT_NEEDED' | 'SHOP_SCHEDULE' | 'OTHER', number>
}

/** 연락 → 예약 연결(#37·#38) — 「예약함」 연락에서 바로 등록한 예약만 센다. 전환율이 아니다 */
export interface ContactReservations {
  reservedContacts: number
  linked: number
  linkedRate: number | null
  visited: number
  pending: number
}

/** #40~#42 — 기록 수(방문 수 아님) */
export interface Maintenance {
  byType: Record<RecordTypeKey, number>
  previousByType: Record<RecordTypeKey, number>
  repeatReplacements: { count: number; vehicles: number; items: RepeatItem[] }
  declineFollowUp: Recovery
}

export interface RepeatItem {
  vehicleId: number
  plateNumber: string
  itemName: string
  previousDate: string
  date: string
}

/** #43 담당 부하(취소 제외) — 평가·순위 아님 */
export interface AssigneeLoad {
  staffId: number
  name: string
  reserved: number
  inProgress: number
  completed: number
  noShow: number
  peakDate: string | null
  peakCount: number
  byWeekday: Record<Weekday, number>
}

/** #44~#46 — 제조사·연료는 차량 기록에 없어 makerFuel = NOT_AVAILABLE, 모델명 null = 미입력 */
export interface VehicleStats {
  byModel: ModelCount[]
  otherVisits: number
  yearBands: Band[]
  hiddenYearBands: number
  unknownYear: number
  mileageBands: Band[]
  hiddenMileageBands: number
  unknownMileage: number
  top: TopVehicle[]
  makerFuel: 'NOT_AVAILABLE'
}

export interface ModelCount {
  model: string | null
  vehicles: number
  visits: number
  records: number
}

/** 구간 [from, to](연도 또는 km), sample = 구간 교체 기록 수(5 미만 구간은 오지 않음) */
export interface Band {
  from: number
  to: number
  sample: number
  items: Array<{ itemId: number; name: string; count: number }>
}

export interface TopVehicle {
  vehicleId: number
  plateNumber: string
  model: string | null
  visits: number
  records: number
  lastVisit: string | null
}

export type ComparisonKey =
  | 'RESERVATIONS' | 'CANCEL_RATE' | 'NO_SHOW_RATE' | 'VISITS' | 'RETURNING_RATE' | 'CONTACTS' | 'RESERVED_RESULT_RATE'

/** 58 comparison — RATE는 0~1, 분모 0이면 값 null. comparable = RATE 두 분모 모두 5 이상(COUNT는 항상 true) */
export interface Comparison {
  key: ComparisonKey
  unit: 'COUNT' | 'RATE'
  current: number | null
  previous: number | null
  currentBase: number
  previousBase: number
  change: number | null
  comparable: boolean
  direction: 'UP' | 'DOWN' | 'SAME' | null
}

export type SummaryChart =
  | 'TREND' | 'STATUS' | 'WEEKDAY_HOUR' | 'VISITS' | 'CONTACTS' | 'CANCELED_NOT_REBOOKED' | 'CANCELLATIONS' | 'ITEMS' | 'ASSIGNEES' | 'NO_SHOWS'
  | 'MAINTENANCE' | 'VEHICLE_MODELS' | 'VEHICLE_BANDS' | 'BUSINESS_HOURS'

/** 58 summaries — sentences 1~2개, suggestionIds는 관련 제안(R2·R3)의 「확인하기」로 잇는다 */
export interface ChartSummary {
  chart: SummaryChart
  sentences: string[]
  suggestionIds: Array<Suggestion['id']>
}

/** 58 쿼리 — 생략하면 서버가 오늘까지 30일 */
export interface ReportQuery {
  from?: string
  to?: string
}
