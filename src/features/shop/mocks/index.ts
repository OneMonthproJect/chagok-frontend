// 개발용 Mock (CONVENTIONS 7장 「Mock」) — 08 8.14(API 67~73)의 사본이며 계약의 기준은 08이다.
// 서버 없이 저장 흐름을 손으로 확인할 수 있게 개발 서버 메모리에만 값을 둔다(새로 고침하면 처음으로).
// 시작값은 07 시드 A 정비소 모양에 관리자 개설 값만 있고 대표자·운영시간이 비어 있는 「최초 입력 전」 상태다(값을 지어내지 않음).
// 시험용 BRN: 9999999999 = 다른 정비소와 중복(❓1 가안 409), 1111111111 = 폐업(400), 2222222222 = 상태조회 불가(❓2 가안 UNCHECKED).
// LIMIT: Mock은 역할·정비소를 가리지 않는다(정비사에게도 대표자 칸이 가고 68·70·71·72에 403이 없으며 owner_b도 A 정비소 값을 본다).
//   auth Mock의 03 shopProfileRequired는 늘 false이고 403 SHOP_PROFILE_REQUIRED도 없다(S-01 단계 확인은 auth/mocks의 값을 고쳐서).
//   권한별 표시·403·격리·S-01 진입은 실서버로 확인한다.

import type { MockResponse } from '@/shared/api/client'
import { setMockBusinessHours } from '@/shared/lib/mockBusinessHours'
import { WEEKDAYS, hoursErrors, profileFormErrors } from '../shopProfileFlow'
import type {
  BusinessHours, BusinessHoursRequest, ClosureRequest, ClosureResponse, HoursConflict, SavedBusinessHours, SavedShopProfile, ShopProfile,
  ShopProfileRequest, ShopToday, WeekdayHours,
} from '../types'

/** 서버 정규화와 같게 하이픈을 뺀 BRN */
const brnFromInput = (value: string): string => value.trim().replaceAll('-', '')

function todaySeoul(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

function nowSeoul(): string {
  const p = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date())
  return p.replace(' ', 'T')
}

function plusDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

function weekdayOf(date: string): (typeof WEEKDAYS)[number] {
  const [y, m, d] = date.split('-').map(Number)
  return WEEKDAYS[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7]
}

const ok = (data: unknown): MockResponse => ({ status: 200, body: { success: true, data, error: null } })
const fail = (status: number, code: string, message: string, fieldErrors: Array<{ field: string; reason: string }> = []): MockResponse => ({
  status, body: { success: false, data: null, error: { code, message, fieldErrors, details: null } },
})

interface State {
  profile: Omit<ShopProfile, 'profileCompleted' | 'missingFields' | 'today'>
  hours: WeekdayHours[] | null
  hoursVersion: number
  effectiveFrom: string | null
  closures: Array<{ date: string; reason: string | null }>
}

function initial(): State {
  return {
    profile: { shopId: 1, name: '차곡카센터', phone: '02-0000-0001', ownerName: null, ownerPhone: null, brn: '0000000001', shopAddress: '', version: 0 },
    hours: null,
    hoursVersion: 0,
    effectiveFrom: null,
    closures: [],
  }
}

let state: State = initial()

/** reservation Mock(16·19)이 같은 운영시간으로 400 OUTSIDE_BUSINESS_HOURS를 내도록 shared 자리에 값을 옮긴다 */
function syncHours(): void {
  setMockBusinessHours(state.hours ? { configured: true, weekdays: state.hours, closures: state.closures } : null)
}

/** 시험용 — 처음 상태로 */
export function resetShopMock(): void {
  state = initial()
  syncHours()
}

function today(): ShopToday | null {
  if (!state.hours) return null
  const date = todaySeoul()
  const closure = state.closures.find((c) => c.date === date)
  const day = state.hours.find((h) => h.weekday === weekdayOf(date))!
  if (closure) return { date, closed: true, closedType: 'CLOSURE', closedReason: closure.reason, openTime: null, closeTime: null, breakStart: null, breakEnd: null }
  return { date, closed: day.closed, closedType: day.closed ? 'REGULAR' : null, closedReason: null /* 정기 휴무는 null(서버와 같음) */,
    openTime: day.openTime, closeTime: day.closeTime, breakStart: day.breakStart, breakEnd: day.breakEnd }
}

function missing(): ShopProfile['missingFields'] {
  const p = state.profile
  const fields: NonNullable<ShopProfile['missingFields']> = []
  if (!p.ownerName) fields.push('ownerName')
  if (!p.ownerPhone) fields.push('ownerPhone')
  if (!p.brn) fields.push('brn')
  if (!p.shopAddress) fields.push('shopAddress')
  if (!state.hours) fields.push('businessHours')
  return fields
}

function profileView(): ShopProfile {
  const m = missing()
  return { ...state.profile, profileCompleted: m!.length === 0, missingFields: m, today: today() }
}

export function mockGetShopProfile(): MockResponse {
  return ok(profileView())
}

export function mockSaveShopProfile(body: ShopProfileRequest): MockResponse {
  const errors = profileFormErrors({
    name: body.name ?? '', phone: body.phone ?? '', ownerName: body.ownerName ?? '', ownerPhone: body.ownerPhone ?? '',
    brn: body.brn ?? '', shopAddress: body.shopAddress ?? '',
  })
  const fieldErrors = Object.entries(errors).map(([field, reason]) => ({ field, reason: reason as string }))
  if (fieldErrors.length > 0) return fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)
  if (body.version !== state.profile.version) return fail(409, 'CONCURRENT_MODIFICATION', '다른 직원이 먼저 수정했습니다. 최신 내용을 다시 불러와 주세요.')
  const brn = brnFromInput(body.brn)
  let brnCheck: SavedShopProfile['brnCheck'] = null
  if (brn !== state.profile.brn) {
    if (brn === '9999999999') return fail(409, 'CONFLICT', '이미 사용 중인 값입니다.')
    if (brn === '1111111111') {
      return fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'brn', reason: '휴업·폐업했거나 등록되지 않은 사업자입니다.' }])
    }
    brnCheck = brn === '2222222222' ? { status: 'UNCHECKED', checkedAt: null } : { status: 'ACTIVE', checkedAt: `${todaySeoul()}T10:00:00` }
  }
  state.profile = {
    ...state.profile, name: body.name.trim(), phone: body.phone.trim(), ownerName: body.ownerName.trim(), ownerPhone: body.ownerPhone.trim(),
    brn, shopAddress: body.shopAddress.trim(), version: state.profile.version + 1,
  }
  const saved: SavedShopProfile = { ...profileView(), brnCheck }
  return ok(saved)
}

/** 69 응답 */
function hoursView(): BusinessHours {
  const from = todaySeoul()
  return {
    configured: state.hours !== null,
    weekdays: state.hours ?? [],
    closures: state.closures.filter((c) => c.date >= from).sort((a, b) => a.date.localeCompare(b.date)),
    version: state.hoursVersion,
    effectiveFrom: state.effectiveFrom,
  }
}

/** 70 응답 — 69 + 걸린 예약(앞 50건, 전체 수는 conflictCount) */
function savedHoursView(conflicts: HoursConflict[]): SavedBusinessHours {
  return { ...hoursView(), conflicts: conflicts.slice(0, 50), conflictCount: conflicts.length }
}

/** 오늘 이후 「예약」 상태 예시 예약 — 새 운영시간에 걸리면 충돌로 돌려준다(자동 취소 없음) */
/** 충돌 확인용 예약 — 07 시드 A 정비소 고객·차량·직원 값(reservation Mock seed.json과 같은 값, feature 간 import 없이 사본) */
function sampleReservations(): Array<{ id: number; at: string; vehicleId: number; plate: string; customer: string; assignee: string }> {
  const t = todaySeoul()
  return [
    { id: 101, at: `${plusDays(t, 1)}T08:30:00`, vehicleId: 1, plate: '12가0001', customer: '김민수', assignee: '김정비' },
    { id: 102, at: `${plusDays(t, 2)}T12:00:00`, vehicleId: 2, plate: '34나0002', customer: '이영희', assignee: '박사장' },
    { id: 103, at: `${plusDays(t, 3)}T17:30:00`, vehicleId: 3, plate: '56다0003', customer: '박철수', assignee: '김정비' },
  ]
}

function conflictsFor(hours: WeekdayHours[], closures: Array<{ date: string }>): HoursConflict[] {
  const result: HoursConflict[] = []
  const now = nowSeoul()
  for (const r of sampleReservations()) {
    if (r.at < now) continue // 충돌은 지금 시각부터(BE#249 a8f7917) — 이미 지난 예약은 세지 않는다
    const date = r.at.slice(0, 10)
    const time = r.at.slice(11, 16)
    const day = hours.find((h) => h.weekday === weekdayOf(date))!
    let reason: HoursConflict['reason'] | null = null
    if (closures.some((c) => c.date === date)) reason = 'CLOSURE'
    else if (day.closed) reason = 'CLOSED_DAY'
    else if (day.openTime && day.closeTime && (time < day.openTime || time >= day.closeTime)) reason = 'OUTSIDE_HOURS'
    else if (day.breakStart && day.breakEnd && time >= day.breakStart && time < day.breakEnd) reason = 'BREAK'
    if (reason) {
      result.push({ reservationId: r.id, reservedAt: r.at, vehicleId: r.vehicleId, plateNumber: r.plate, customerName: r.customer, assigneeName: r.assignee, reason })
    }
  }
  return result
}

export function mockGetBusinessHours(): MockResponse {
  return ok(hoursView())
}

export function mockSaveBusinessHours(body: BusinessHoursRequest): MockResponse {
  const days = body.weekdays ?? []
  if (days.length !== 7 || WEEKDAYS.some((w, i) => days[i]?.weekday !== w)) {
    return fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'weekdays', reason: '7개 요일을 모두 정해 주세요.' }])
  }
  const errors = hoursErrors(days)
  const fieldErrors = Object.entries(errors).flatMap(([weekday, e]) => Object.entries(e ?? {}).map(([key, reason]) => ({
    field: `weekdays[${WEEKDAYS.indexOf(weekday as (typeof WEEKDAYS)[number])}].${key}`, reason: reason as string,
  })))
  if (fieldErrors.length > 0) return fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)
  if (body.version !== state.hoursVersion) return fail(409, 'CONCURRENT_MODIFICATION', '다른 직원이 먼저 수정했습니다. 최신 내용을 다시 불러와 주세요.')
  state.hours = days.map((d) => (d.closed ? { ...d, openTime: null, closeTime: null, breakStart: null, breakEnd: null } : d))
  syncHours()
  state.hoursVersion += 1
  state.effectiveFrom = state.effectiveFrom ?? todaySeoul()
  return ok(savedHoursView(conflictsFor(state.hours, state.closures)))
}

export function mockAddClosure(body: ClosureRequest): MockResponse {
  const t = todaySeoul()
  // 서버와 같게 칸 오류를 한 번에 모은다(날짜 없음 = 필수, 지난 날짜, 사유 50자 초과)
  const fieldErrors: Array<{ field: string; reason: string }> = []
  if (!body.date) fieldErrors.push({ field: 'date', reason: '필수 입력입니다.' })
  else if (body.date < t) fieldErrors.push({ field: 'date', reason: '오늘 이후 날짜를 골라 주세요.' })
  else if (body.date >= '9999-12-31') fieldErrors.push({ field: 'date', reason: '날짜를 확인해 주세요.' }) // 08 8.14 71(그날 끝이 DATETIME 범위 밖)
  if ((body.reason ?? '').trim().length > 50) fieldErrors.push({ field: 'reason', reason: '50자 이하로 입력해 주세요.' })
  if (fieldErrors.length > 0) return fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)
  if (state.closures.some((c) => c.date === body.date)) return fail(409, 'CONFLICT', '이미 사용 중인 값입니다.')
  const closure = { date: body.date, reason: body.reason?.trim() || null }
  state.closures = [...state.closures, closure]
  syncHours()
  const conflicts = state.hours ? conflictsFor(state.hours, [closure]) : []
  const added: ClosureResponse = { ...closure, conflicts: conflicts.slice(0, 50), conflictCount: conflicts.length }
  return ok(added)
}

export function mockDeleteClosure(date: string): MockResponse {
  // 지난 날짜는 지울 수 없다(서버 72: 오늘 이후만, 지난 날짜는 404)
  if (date < todaySeoul() || !state.closures.some((c) => c.date === date)) return fail(404, 'NOT_FOUND', '찾을 수 없습니다.')
  state.closures = state.closures.filter((c) => c.date !== date)
  syncHours()
  return ok({ date })
}

export function mockSearchShopAddress(keyword: string, page: number): MockResponse {
  const trimmed = keyword.trim()
  if (trimmed.length < 2 || trimmed.length > 80) {
    return fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'keyword', reason: trimmed.length < 2 ? '2자 이상 입력해 주세요.' : '80자 이하로 입력해 주세요.' }])
  }
  if (trimmed.includes('장애')) return ok({ status: 'UNAVAILABLE', items: [], page, size: 10, totalElements: 0, totalPages: 0 })
  const items = [
    { roadAddress: '서울특별시 중구 세종대로 110', jibunAddress: '서울특별시 중구 태평로1가 31', zipCode: '04524' },
    { roadAddress: '서울특별시 강남구 테헤란로 152', jibunAddress: '', zipCode: '06236' },
  ]
  return ok({ status: 'OK', items, page, size: 10, totalElements: items.length, totalPages: 1 })
}
