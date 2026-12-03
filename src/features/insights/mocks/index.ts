// 개발용 Mock (CONVENTIONS 7장 「Mock」) — 57·58의 사본이며 계약의 기준은 chagok-docs#317 issuecomment-7344348004다.
// 값은 07 7.2 A 정비소 시드 모양(차량·고객 이름)을 쓴 고정 예시이고 Mock은 계산하지 않는다(산식은 서버 몫). 날짜만 오늘(서울) 기준.
// 상태를 쌓지 않는다. api.ts만 동적 import()로 부른다.

import type { MockResponse } from '@/shared/api/client'
import { isValidDate } from '@/shared/lib/date'
import type { BriefingResponse, ReportQuery, ReportResponse } from '../types'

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

/** 57 */
export function mockGetBriefing(): MockResponse {
  const today = todaySeoul()
  const days = Array.from({ length: 7 }, (_, i) => ({ date: plusDays(today, i + 1), count: [3, 1, 0, 2, 0, 4, 1][i] }))
  const data: BriefingResponse = {
    date: today,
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
      { key: 'TODAY_RESERVATIONS', count: 3, targetCount: 0, unit: 'RESERVATION', reason: '오늘 예약(취소 제외)', items: [] },
    ],
    distinctCustomerCount: 4,
    slots: {
      days,
      lowest: days.filter((d) => d.count === 0).map((d) => d.date),
      hint: '등록 예약이 적은 날에 재점검 방문을 제안해 볼 수 있습니다. 예약 가능 여부는 정비소 일정으로 확인하세요.',
    },
  }
  return ok(data)
}

/** 58 DB 날짜 범위 — 백엔드 QueryDateRange(1000-01-01 ~ 9999-12-30, 2차 통합 안정화 D5)와 같다. 문자열 비교로 충분하다(YYYY-MM-DD) */
const QUERY_DATE_MIN = '1000-01-01'
const QUERY_DATE_MAX = '9999-12-30'
const outOfQueryRange = (date?: string) => date !== undefined && (date < QUERY_DATE_MIN || date > QUERY_DATE_MAX)

/** 58 — 서버와 같은 순서: 형식(400 그 쿼리) → DB 날짜 범위 밖(400 그 쿼리) → from > to(400 from) → 92일 초과(400 from). 값은 고정 예시 */
export function mockGetReport(query: ReportQuery = {}): MockResponse {
  if (query.from && !isValidDate(query.from)) return invalid('from', '형식이 올바르지 않습니다.')
  if (query.to && !isValidDate(query.to)) return invalid('to', '형식이 올바르지 않습니다.')
  if (outOfQueryRange(query.from)) return invalid('from', '날짜를 확인해 주세요.')
  if (outOfQueryRange(query.to)) return invalid('to', '날짜를 확인해 주세요.')
  const to = query.to ?? todaySeoul()
  const from = query.from ?? plusDays(to, -29)
  if (from > to) return invalid('from', '시작일은 종료일보다 늦을 수 없습니다.')
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1
  if (days > 92) return invalid('from', '기간은 92일 이내로 골라 주세요.')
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
    },
    canceledNotRebooked: {
      count: 1,
      items: [{ vehicleId: 3, plateNumber: '56다0003', customerId: 3, customerName: '박지성', canceledReservationDate: plusDays(to, -6) }],
    },
    cancellations: {
      // byStatus.CANCELED(3)와 같은 집합: 시각 있는 2 + 기록 전 1
      withTime: 2, withoutTime: 1, rebookedWithin14Days: 1, rebookedWithin14DaysRate: 0.5,
      leadTime: { SAME_DAY: 1, D1_2: 1, D3_7: 0, D8_PLUS: 0 },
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
    ],
  }
  return ok(data)
}
