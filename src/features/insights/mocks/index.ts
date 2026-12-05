// 개발용 Mock (CONVENTIONS 7장 「Mock」) — 57·58의 사본이며 계약의 기준은 chagok-docs#317 issuecomment-7344348004다.
// 값은 07 7.2 A 정비소 시드 모양(차량·고객 이름)을 쓴 고정 예시이고 Mock은 계산하지 않는다(산식은 서버 몫). 날짜만 오늘(서울) 기준.
// 상태를 쌓지 않는다. api.ts만 동적 import()로 부른다.

import type { MockResponse } from '@/shared/api/client'
import { isOutsideQueryDateRange, isValidDate, QUERY_DATE_RANGE_ERROR } from '@/shared/lib/date'
import type { BriefingResponse, BusinessHours, ReportQuery, ReportResponse, Weekday } from '../types'

function todaySeoul(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

/** "YYYY-MM-DD" + n일 (UTC로만 더해 시간대와 무관) */
function plusDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

function ok(data: unknown): MockResponse {
  return { status: 200, body: { success: true, data, error: null } }
}

function invalid(field: string, reason: string): MockResponse {
  return {
    status: 400,
    body: { success: false, data: null, error: { code: 'INVALID_INPUT', message: '입력값을 확인해 주세요.', fieldErrors: [{ field, reason }], details: null } },
  }
}

/** 57 — P2-E2 확장(today·노쇼 후속·topTask·inventory·closed)은 chagok-docs#335 issuecomment-7406155741의 모양. 5번째 날을 휴무로 둔다 */
export function mockGetBriefing(): MockResponse {
  const today = todaySeoul()
  const days = Array.from({ length: 7 }, (_, i) => ({ date: plusDays(today, i + 1), count: [3, 1, 0, 2, 0, 4, 1][i], closed: i === 4 }))
  const data: BriefingResponse = {
    date: today,
    today: { byStatus: { RESERVED: 2, IN_PROGRESS: 1, COMPLETED: 0, CANCELED: 1, NO_SHOW: 0 }, contacts: 2 },
    tasks: [
      {
        key: 'PAST_DUE_RESERVATION', count: 1, targetCount: 1, unit: 'RESERVATION',
        reason: '예약 시각이 지났는데 방문 접수·완료·취소·노쇼 처리가 되지 않은 예약',
        items: [{ reservationId: 3, customerId: 6, customerName: '정우성', vehicleId: 6, plateNumber: '11바0006', date: plusDays(today, -1) }],
      },
      {
        key: 'DUE_NOT_CONTACTED', count: 3, targetCount: 2, unit: 'CUSTOMER',
        reason: '재점검 기한이 지났는데(도래) 예약이 없고 최근 30일 연락 기록이 없는 차량',
        items: [
          { reservationId: null, customerId: 7, customerName: '서민준', vehicleId: 7, plateNumber: '22사0007', date: plusDays(today, -20) },
          { reservationId: null, customerId: 8, customerName: '한소희', vehicleId: 8, plateNumber: '33아0008', date: plusDays(today, -5) },
          { reservationId: null, customerId: 8, customerName: '한소희', vehicleId: 9, plateNumber: '44자0009', date: plusDays(today, -2) },
        ],
      },
      {
        key: 'SOON_NOT_CONTACTED', count: 1, targetCount: 1, unit: 'CUSTOMER',
        reason: '재점검이 다가오는데(임박) 예약이 없고 최근 30일 연락 기록이 없는 차량',
        items: [{ reservationId: null, customerId: 2, customerName: '이영희', vehicleId: 2, plateNumber: '34나0002', date: plusDays(today, 12) }],
      },
      {
        key: 'CONTACTED_NO_RESERVATION', count: 1, targetCount: 1, unit: 'CUSTOMER',
        reason: '최근 30일 안 마지막 연락이 부재·연락함인데 그 뒤 예약이 생기지 않은 고객',
        items: [{ reservationId: null, customerId: 5, customerName: '강동원', vehicleId: 5, plateNumber: '90마0005', date: plusDays(today, -4) }],
      },
      {
        key: 'CANCELED_NOT_REBOOKED', count: 0, targetCount: 0, unit: 'VEHICLE',
        reason: '최근 30일 안 예약이 취소됐는데 그 뒤 예약·방문이 확인되지 않은 차량(같은 정비 목적인지는 알 수 없음)', items: [],
      },
      {
        key: 'NO_SHOW_NOT_FOLLOWED', count: 1, targetCount: 1, unit: 'VEHICLE',
        reason: '최근 30일 안 노쇼였는데 그 뒤 예약·방문·연락이 확인되지 않은 차량',
        items: [{ reservationId: null, customerId: 10, customerName: '오세훈', vehicleId: 10, plateNumber: '55차0010', date: plusDays(today, -6) }],
      },
      { key: 'TODAY_RESERVATIONS', count: 3, targetCount: 0, unit: 'RESERVATION', reason: '오늘 예약(취소 제외)', items: [] },
    ],
    topTask: 'PAST_DUE_RESERVATION',
    distinctCustomerCount: 5,
    inventory: { total: 12, out: 1, low: 2 },
    slots: {
      days,
      lowest: days.filter((d) => !d.closed && d.count === 0).map((d) => d.date),
      hint: '등록 예약이 적은 날에 재점검 방문을 제안해 볼 수 있습니다. 예약 가능 여부는 정비소 일정으로 확인하세요.',
    },
  }
  return ok(data)
}

/** 58 — 서버와 같은 순서: 형식(400 그 쿼리) → DB 날짜 범위 밖(400 그 쿼리) → from > to(400 from) → 366일 초과(400 from, P2-E2). 값은 고정 예시 */
export function mockGetReport(query: ReportQuery = {}): MockResponse {
  if (query.from && !isValidDate(query.from)) return invalid('from', '형식이 올바르지 않습니다.')
  if (query.to && !isValidDate(query.to)) return invalid('to', '형식이 올바르지 않습니다.')
  if (isOutsideQueryDateRange(query.from)) return invalid('from', QUERY_DATE_RANGE_ERROR)
  if (isOutsideQueryDateRange(query.to)) return invalid('to', QUERY_DATE_RANGE_ERROR)
  const to = query.to ?? todaySeoul()
  const from = query.from ?? plusDays(to, -29)
  if (from > to) return invalid('from', '시작일은 종료일보다 늦을 수 없습니다.')
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1
  if (days > 366) return invalid('from', '기간은 366일 이내로 골라 주세요.')
  const data: ReportResponse = {
    period: { from, to, days },
    previousPeriod: { from: plusDays(from, -days), to: plusDays(from, -1), days },
    reservations: {
      total: 24, byStatus: { RESERVED: 4, IN_PROGRESS: 1, COMPLETED: 15, CANCELED: 3, NO_SHOW: 1 },
      byStatusRate: { RESERVED: 0.1667, IN_PROGRESS: 0.0417, COMPLETED: 0.625, CANCELED: 0.125, NO_SHOW: 0.0417 },
      cancelRate: 0.125, noShowRate: 0.0625, pastReservations: 16, previousTotal: 20, previousCanceled: 2, totalChange: 4,
    },
    byDay: Array.from({ length: days }, (_, i) => ({
      date: plusDays(from, i), reservations: [1, 0, 2, 1, 0, 0, 1, 2, 1, 0][i % 10], canceled: i % 9 === 4 ? 1 : 0,
    })),
    byWeekdayHour: [
      { weekday: 'MONDAY', hour: 9, count: 2 }, { weekday: 'MONDAY', hour: 10, count: 3 }, { weekday: 'MONDAY', hour: 14, count: 1 },
      { weekday: 'TUESDAY', hour: 10, count: 1 }, { weekday: 'TUESDAY', hour: 14, count: 2 },
      { weekday: 'WEDNESDAY', hour: 11, count: 2 }, { weekday: 'THURSDAY', hour: 9, count: 1 }, { weekday: 'THURSDAY', hour: 16, count: 2 },
      { weekday: 'FRIDAY', hour: 10, count: 2 }, { weekday: 'FRIDAY', hour: 14, count: 2 }, { weekday: 'SATURDAY', hour: 9, count: 1 },
      { weekday: 'SATURDAY', hour: 11, count: 1 }, { weekday: 'SATURDAY', hour: 16, count: 1 },
    ],
    byWeekday: [
      { weekday: 'MONDAY', count: 6, days: 4, average: 1.5 },
      { weekday: 'TUESDAY', count: 3, days: 4, average: 0.75 },
      { weekday: 'WEDNESDAY', count: 2, days: 4, average: 0.5 },
      { weekday: 'THURSDAY', count: 3, days: 4, average: 0.75 },
      { weekday: 'FRIDAY', count: 4, days: 5, average: 0.8 },
      { weekday: 'SATURDAY', count: 3, days: 5, average: 0.6 },
      { weekday: 'SUNDAY', count: 0, days: 4, average: 0 },
    ],
    byHour: [{ hour: 9, count: 4 }, { hour: 10, count: 6 }, { hour: 11, count: 3 }, { hour: 14, count: 5 }, { hour: 16, count: 3 }],
    visits: { visits: 16, visitedVehicles: 12, visitedCustomers: 10, returningCustomers: 4, returningRate: 0.4 },
    contacts: {
      total: 9, byResult: { RESERVED: 3, ABSENT: 3, ALREADY_DONE: 1, CONTACTED: 2, WRONG_NUMBER: 0, REFUSED: 0 },
      byResultRate: { RESERVED: 0.3333, ABSENT: 0.3333, ALREADY_DONE: 0.1111, CONTACTED: 0.2222, WRONG_NUMBER: 0, REFUSED: 0 },
      contactedCustomers: 7,
      absentFollowUp: { observed: 3, count: 1, rate: 0.3333, pending: 0 },
    },
    canceledNotRebooked: {
      count: 1,
      items: [{ vehicleId: 3, plateNumber: '56다0003', customerId: 3, customerName: '박지성', canceledReservationDate: plusDays(to, -6) }],
    },
    cancellations: {
      // byStatus.CANCELED(3)와 같은 집합: 시각 있는 2 + 기록 전 1
      withTime: 2, withoutTime: 1, rebookedWithin14Days: 1, rebookedWithin14DaysRate: 0.5,
      leadTime: { SAME_DAY: 1, D1_2: 1, D3_7: 0, D8_PLUS: 0 },
      visitedWithin30Days: { observed: 1, count: 0, rate: 0, pending: 1 },
      repeatVehicles: 0,
    },
    byAssignee: [{ staffId: 2, name: '김정비', reservations: 15, completed: 10 }, { staffId: 1, name: '박사장', reservations: 6, completed: 5 }],
    byItem: [
      { itemId: 1, name: '엔진오일', total: 9, byType: { REPLACE: 7, INSPECT: 0, EXTERNAL: 1, DECLINE: 1 } },
      { itemId: 5, name: '타이어 상태 점검', total: 6, byType: { REPLACE: 0, INSPECT: 6, EXTERNAL: 0, DECLINE: 0 } },
    ],
    suggestions: [
      { id: 'R2', message: '취소 뒤 예약·방문이 확인되지 않은 차량 1대가 있습니다. 방문 일정을 확인해 보세요.', evidence: { vehicles: 1 }, link: 'CANCELED_LIST' },
      // R3 수 = 57 CONTACTED_NO_RESERVATION 건수(PM 결정 chagok-docs#315 ③ — 같은 판정). 위 57 Mock의 그 업무 count(1)와 맞춘다
      { id: 'R3', message: '최근 30일 안 마지막 연락이 부재·연락함인데 그 뒤 예약이 확인되지 않은 고객 1명이 있습니다.', evidence: { customers: 1 }, link: 'CONTACTED_LIST' },
      {
        id: 'R6', message: '노쇼 뒤 다시 예약·방문·연락이 없는 차량 1대가 있습니다.',
        evidence: { vehicles: 1, alternatives: ['일정 확인 연락', '다음 점검 시기까지 메모만 남기기'] }, link: 'NO_SHOW_LIST',
      },
    ],
    includesToday: to === todaySeoul(),
    // 위 값과 맞춘 예시 — 문장은 서버 ReportNarrator 틀 그대로(화면은 받은 문장만 보여 준다)
    comparison: [
      { key: 'RESERVATIONS', unit: 'COUNT', current: 24, previous: 20, currentBase: 24, previousBase: 20, change: 4, comparable: true, direction: 'UP' },
      { key: 'CANCEL_RATE', unit: 'RATE', current: 0.125, previous: 0.1, currentBase: 24, previousBase: 20, change: 0.025, comparable: true, direction: 'SAME' },
      { key: 'NO_SHOW_RATE', unit: 'RATE', current: 0.0625, previous: 0, currentBase: 16, previousBase: 18, change: 0.0625, comparable: true, direction: 'UP' },
      { key: 'VISITS', unit: 'COUNT', current: 16, previous: 15, currentBase: 16, previousBase: 15, change: 1, comparable: true, direction: 'SAME' },
      { key: 'RETURNING_RATE', unit: 'RATE', current: 0.4, previous: 0.5, currentBase: 10, previousBase: 4, change: -0.1, comparable: false, direction: null },
      { key: 'CONTACTS', unit: 'COUNT', current: 9, previous: 6, currentBase: 9, previousBase: 6, change: 3, comparable: true, direction: 'UP' },
      { key: 'RESERVED_RESULT_RATE', unit: 'RATE', current: 0.3333, previous: 0.3333, currentBase: 9, previousBase: 6, change: 0, comparable: true, direction: 'SAME' },
    ],
    summaries: [
      { chart: 'TREND', sentences: ['이 기간 예약은 24건이고, 취소를 뺀 예약이 가장 많았던 날은 11월 6일(2건)입니다.', `직전 ${days}일보다 예약이 4건 늘었습니다.`], suggestionIds: [] },
      { chart: 'STATUS', sentences: ['가장 많은 상태는 「방문 완료」 15건(62.5%)입니다.', '아직 결과가 나지 않은 예약 5건이 있어 상태 구성은 기간이 지나면 바뀔 수 있습니다.'], suggestionIds: [] },
      { chart: 'WEEKDAY_HOUR', sentences: ['예약이 가장 많은 시간대는 월요일 10시(3건)입니다.', '요일로는 월요일이 6건으로 가장 많습니다.'], suggestionIds: [] },
      { chart: 'VISITS', sentences: ['방문 고객 10명 중 4명은 이전에도 방문한 고객입니다.', '비교할 기록이 적어 재방문 고객 비율 변화는 판단하지 않습니다.'], suggestionIds: [] },
      { chart: 'CONTACTS', sentences: ['연락 결과 중 가장 많은 것은 「예약함」 3건입니다.', '부재·연락함 뒤 예약이 확인되지 않은 고객이 있어 다시 연락할지 확인해 보세요.'], suggestionIds: ['R3'] },
      { chart: 'CANCELED_NOT_REBOOKED', sentences: ['취소 뒤 예약·방문이 확인되지 않은 차량이 1대 있습니다.', '같은 정비 목적의 재예약인지는 기록만으로 알 수 없어 차량별로 방문 일정을 확인해 보세요.'], suggestionIds: ['R2'] },
      { chart: 'CANCELLATIONS', sentences: ['취소 시각이 기록된 2건 중 예약 당일(또는 지난 뒤) 취소가 1건으로 가장 많습니다.', '시각이 기록된 취소가 2건뿐이라 14일 안 재예약 비율은 참고만 해 주세요.'], suggestionIds: [] },
      { chart: 'ITEMS', sentences: ['기록이 가장 많은 항목은 엔진오일(9건)입니다.', '고객이 거절한 기록이 1건 있어 다음 방문 때 다시 안내할지 확인해 보세요.'], suggestionIds: [] },
      { chart: 'ASSIGNEES', sentences: ['배정이 가장 많은 담당은 김정비(15건, 71.4%)입니다.', '배정 건수는 소요 시간·난이도를 반영하지 않아 업무 평가에는 쓰지 않습니다.'], suggestionIds: [] },
      { chart: 'NO_SHOWS', sentences: ['노쇼 1건 중 첫 방문 예정이던 예약은 0건입니다.', '노쇼 뒤 30일이 지난 건이 아직 없어 방문 회복은 판단하지 않습니다.'], suggestionIds: ['R6'] },
      { chart: 'MAINTENANCE', sentences: ['정비 기록 15건 중 교체가 7건, 거절이 1건입니다.', '180일 안에 같은 항목을 다시 교체한 기록이 1건 있어 차량별 정비 이력을 확인해 보세요.'], suggestionIds: [] },
      { chart: 'VEHICLE_MODELS', sentences: ['방문이 가장 많은 차종은 아반떼(6회)입니다.', '제조사·연료 정보가 차량 기록에 없어 차종은 입력한 모델명 그대로 묶었습니다.'], suggestionIds: [] },
      { chart: 'VEHICLE_BANDS', sentences: ['교체 기록이 가장 많은 연식 구간은 2015~2019년식(5건)입니다.', '정비소에 쌓인 사례일 뿐 제조사 권장 주기나 고장률이 아닙니다.'], suggestionIds: [] },
      // BUSINESS_HOURS는 아래 businessHours로 서버 문장 틀대로 만든다(mockBusinessSummary)
    ],
    // P2-E2 2단계(계약 chagok-docs#335 issuecomment-7373056467) — 위 예약 수와 맞춘 예시
    // 칸 total 합 = reservations.total 24, 취소 합 = 3, 노쇼 합 = 1 (계약 점검)
    byWeekdayHourOutcome: [
      { weekday: 'MONDAY', hour: 9, total: 2, canceled: 0, noShow: 0 }, { weekday: 'MONDAY', hour: 10, total: 4, canceled: 1, noShow: 0 },
      { weekday: 'MONDAY', hour: 14, total: 1, canceled: 0, noShow: 0 }, { weekday: 'TUESDAY', hour: 10, total: 1, canceled: 0, noShow: 0 },
      { weekday: 'TUESDAY', hour: 14, total: 3, canceled: 1, noShow: 0 }, { weekday: 'WEDNESDAY', hour: 11, total: 2, canceled: 0, noShow: 0 },
      { weekday: 'THURSDAY', hour: 9, total: 1, canceled: 0, noShow: 0 }, { weekday: 'THURSDAY', hour: 16, total: 2, canceled: 0, noShow: 1 },
      { weekday: 'FRIDAY', hour: 10, total: 3, canceled: 1, noShow: 0 }, { weekday: 'FRIDAY', hour: 14, total: 2, canceled: 0, noShow: 0 },
      { weekday: 'SATURDAY', hour: 9, total: 1, canceled: 0, noShow: 0 }, { weekday: 'SATURDAY', hour: 11, total: 1, canceled: 0, noShow: 0 },
      { weekday: 'SATURDAY', hour: 16, total: 1, canceled: 0, noShow: 0 },
    ],
    noShows: {
      count: 1, firstVisitPlanned: 0, repeatVehicles: 0,
      contactedWithin7Days: { observed: 1, count: 0, rate: 0, pending: 0 },
      rebookedWithin14Days: { observed: 1, count: 0, rate: 0, pending: 0 },
      visitedWithin30Days: { observed: 0, count: 0, rate: null, pending: 1 }, // 노쇼가 20일 전 → 30일 관찰 중
      slotReused: 0,
      notRecovered: { count: 1, items: [{ vehicleId: 5, plateNumber: '78라0005', customerId: 5, customerName: '최지은', noShowDate: plusDays(to, -20) }] },
    },
    // P2-E3(계약 chagok-docs#335 issuecomment-7381693062) — 위 항목별 기록(엔진오일 9·타이어 6)과 맞춘 예시
    maintenance: {
      byType: { REPLACE: 7, INSPECT: 6, EXTERNAL: 1, DECLINE: 1 },
      previousByType: { REPLACE: 5, INSPECT: 4, EXTERNAL: 0, DECLINE: 2 },
      repeatReplacements: { count: 1, vehicles: 1, items: [{ vehicleId: 1, plateNumber: '12가3456', itemName: '엔진오일', previousDate: plusDays(to, -150), date: plusDays(to, -3) }] },
      declineFollowUp: { observed: 0, count: 0, rate: null, pending: 1 }, // 거절 1건(byType.DECLINE), 90일 관찰 중
    },
    assigneeLoads: [
      { staffId: 2, name: '김정비', reserved: 3, inProgress: 1, completed: 10, noShow: 1, peakDate: plusDays(to, -2), peakCount: 3,
        byWeekday: { MONDAY: 4, TUESDAY: 2, WEDNESDAY: 2, THURSDAY: 3, FRIDAY: 2, SATURDAY: 2, SUNDAY: 0 } },
      { staffId: 1, name: '박사장', reserved: 1, inProgress: 0, completed: 5, noShow: 0, peakDate: plusDays(to, -9), peakCount: 2,
        byWeekday: { MONDAY: 2, TUESDAY: 1, WEDNESDAY: 0, THURSDAY: 0, FRIDAY: 2, SATURDAY: 1, SUNDAY: 0 } },
    ],
    vehicles: {
      byModel: [{ model: '아반떼', vehicles: 4, visits: 6, records: 7 }, { model: '쏘나타', vehicles: 3, visits: 4, records: 5 }, { model: null, vehicles: 2, visits: 2, records: 3 }],
      otherVisits: 0, // 차종 3개(상위 10개 안)
      yearBands: [{ from: 2015, to: 2019, sample: 5, items: [{ itemId: 1, name: '엔진오일', count: 4 }, { itemId: 3, name: '브레이크 패드', count: 1 }] }],
      hiddenYearBands: 1, unknownYear: 0,
      mileageBands: [],
      hiddenMileageBands: 2, unknownMileage: 1,
      top: [{ vehicleId: 1, plateNumber: '12가3456', model: '아반떼', visits: 5, records: 9, lastVisit: plusDays(to, -3) }],
      makerFuel: 'NOT_AVAILABLE',
    },
    // P2-E2 3단계(계약 chagok-docs#335 issuecomment-7401267187): 취소 3건 중 사유 2건, 「예약함」 연락 3건 중 연결 1건(대기)
    cancelReasons: { canceled: 3, recorded: 2, notRecorded: 1,
      byReason: { CUSTOMER_SCHEDULE: 1, DONE_ELSEWHERE: 1, NOT_NEEDED: 0, SHOP_SCHEDULE: 0, OTHER: 0 } },
    contactReservations: { reservedContacts: 3, linked: 1, linkedRate: 0.3333, visited: 0, pending: 1 },
    businessHours: mockBusinessHours(from, to, days, 21),
  }
  data.summaries.push(mockBusinessSummary(data.businessHours))
  return ok(data)
}

const MOCK_WEEKDAYS: Weekday[] = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']

/**
 * E1 연동 Mock (chagok-backend#233): 운영시간은 20일 전에 처음 저장(그 전은 「모름」), 월~금 09~18 휴게 12~13·토 09~14·일 휴무, 6일 전 임시 휴무.
 * 서버처럼 날짜마다 센다. 예약 판정 건수 합 = 응답 최상위 byWeekday count 합(live). 임시 휴무·모르는 날이 기간에 없으면 그 칸은 0.
 */
function mockBusinessHours(from: string, to: string, days: number, live: number): BusinessHours {
  const effectiveFrom = plusDays(to, -20)
  const closure = plusDays(to, -6)
  const openByWeekday: Partial<Record<Weekday, number>> = {}
  let known = 0
  let regular = 0
  let closures = 0
  for (let i = 0; i < days; i += 1) {
    const date = plusDays(from, i)
    if (date < effectiveFrom) continue
    known += 1
    const weekday = MOCK_WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]
    if (date === closure) closures += 1
    else if (weekday === 'SUNDAY') regular += 1
    else openByWeekday[weekday] = (openByWeekday[weekday] ?? 0) + 1
  }
  const counts: Record<Weekday, number> = { MONDAY: 5, TUESDAY: 3, WEDNESDAY: 2, THURSDAY: 3, FRIDAY: 4, SATURDAY: 2, SUNDAY: 0 }
  const order: Weekday[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
  const hoursOf = (w: Weekday) => (w === 'SUNDAY' ? [] : w === 'SATURDAY' ? [9, 10, 11, 12, 13] : [9, 10, 11, 13, 14, 15, 16, 17])
  const openLive = order.reduce((sum, w) => sum + ((openByWeekday[w] ?? 0) === 0 ? 0 : counts[w]), 0)
  const closureSlot = closures > 0 ? 1 : 0
  const unknown = days - known > 0 ? 1 : 0
  const rest = openLive >= 2 ? 1 : 0 // 영업일 예약 중 휴게 1·영업시간 밖 1
  const left = Math.max(0, live - openLive - closureSlot - unknown) // 남은 예약은 정기 휴무일(없으면 모름)에
  const slots = {
    IN_HOURS: openLive - rest * 2, BREAK: rest, OUTSIDE_HOURS: rest,
    CLOSED_DAY: regular > 0 ? left : 0, CLOSURE: closureSlot, UNKNOWN: unknown + (regular > 0 ? 0 : left),
  }
  return {
    configured: true,
    effectiveFrom,
    knownDays: known,
    unknownDays: days - known,
    openDays: known - regular - closures,
    regularClosedDays: regular,
    closureDays: closures,
    reservationsBySlot: slots,
    byWeekday: order.map((weekday) => {
      const openDays = openByWeekday[weekday] ?? 0
      const count = openDays === 0 ? 0 : counts[weekday]
      return { weekday, openDays, count, average: openDays === 0 ? null : Math.round((count / openDays) * 100) / 100 }
    }),
    openHours: order.flatMap((weekday) => ((openByWeekday[weekday] ?? 0) === 0 ? []
      : hoursOf(weekday).map((hour) => ({ weekday, hour, openDays: openByWeekday[weekday] ?? 0 })))),
  }
}

const WEEKDAY_KO: Record<Weekday, string> = {
  MONDAY: '월요일', TUESDAY: '화요일', WEDNESDAY: '수요일', THURSDAY: '목요일', FRIDAY: '금요일', SATURDAY: '토요일', SUNDAY: '일요일',
}

/** 서버 ReportNarrator.businessHours와 같은 문장 틀 (08 8.10 BUSINESS_HOURS) */
function mockBusinessSummary(b: BusinessHours) {
  const one = (sentence: string) => ({ chart: 'BUSINESS_HOURS' as const, sentences: [sentence], suggestionIds: [] })
  const total = Object.values(b.reservationsBySlot).reduce((a, n) => a + n, 0)
  const monthDay = (date: string | null) => (date ? `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일` : '')
  if (total === 0) return one('이 기간 취소를 뺀 예약이 없습니다.')
  if (!b.configured) return one('운영시간이 아직 설정되지 않아 영업일 기준으로 보지 않았습니다.')
  if (b.knownDays === 0) return one(`이 기간은 운영시간을 알 수 없는 날(처음 저장한 ${monthDay(b.effectiveFrom)} 전 등)이라 영업일 기준으로 보지 않았습니다.`)
  const openLive = b.byWeekday.reduce((a, w) => a + w.count, 0)
  let first: string
  if (b.openDays === 0) first = '이 기간 운영시간을 아는 날은 모두 휴무일입니다.'
  else if (openLive === 0) first = `영업일 ${b.openDays}일 동안 취소를 뺀 예약이 없습니다.`
  else if (openLive < 5) first = `영업일 ${b.openDays}일 동안 예약이 ${openLive}건뿐이라 요일 쏠림은 판단하지 않습니다.`
  else {
    const top = b.byWeekday.reduce<BusinessHours['byWeekday'][number] | null>(
      (best, w) => (w.average !== null && (best === null || w.average > (best.average ?? 0) + 1e-9) ? w : best), null)!
    first = `영업일 ${b.openDays}일 기준 하루 평균 예약은 ${WEEKDAY_KO[top.weekday]}이 ${top.average}건으로 가장 많습니다.`
  }
  const s = b.reservationsBySlot
  const closed = s.CLOSED_DAY + s.CLOSURE
  const parts = [s.OUTSIDE_HOURS > 0 && `영업시간 밖 ${s.OUTSIDE_HOURS}건`, s.BREAK > 0 && `휴게 ${s.BREAK}건`, closed > 0 && `휴무일 ${closed}건`].filter(Boolean)
  if (parts.length > 0) {
    return { ...one(first), sentences: [first, `그날 운영시간 밖에 잡힌 예약이 ${s.OUTSIDE_HOURS + s.BREAK + closed}건 있습니다(${parts.join(' · ')}).`] }
  }
  if (b.unknownDays > 0) {
    return { ...one(first), sentences: [first, `운영시간을 알 수 없는 ${b.unknownDays}일(처음 저장한 ${monthDay(b.effectiveFrom)} 전 등)은 영업일 기준에서 뺐습니다.`] }
  }
  return one(first)
}
