import { beforeEach, describe, expect, it } from 'vitest'
import { parseResponse } from '@/shared/api/client'
import {
  BREAK_ORDER_ERROR, BREAK_RANGE_ERROR, CLOSURE_PAST_ERROR, HALF_HOUR_ERROR, OWNER_NAME_MAX_ERROR, TIME_ORDER_ERROR, blankWeekdays, closureDateError,
  conflictLine, missingText, parseHoursField, profileFieldError, profileFormValues, profileRequest, todayText, weekdayErrors,
} from './shopProfileFlow'
import {
  mockAddClosure, mockDeleteClosure, mockGetBusinessHours, mockGetShopProfile, mockSaveBusinessHours, mockSaveShopProfile, resetShopMock,
} from './mocks'
import type { BusinessHours, HoursConflict, SavedBusinessHours, SavedShopProfile, ShopProfile, WeekdayHours } from './types'

// P2-E1 사업장정보·운영시간 화면 규칙과 Mock (계약 chagok-docs#335 issuecomment-7382745373). Mock 확인일 뿐 실제 연동 완료가 아니다.

const profile = (res: { status: number; body: unknown }) => parseResponse<ShopProfile>(res.status, res.body)
const hours = (res: { status: number; body: unknown }) => parseResponse<BusinessHours>(res.status, res.body)
const savedProfile = (res: { status: number; body: unknown }) => parseResponse<SavedShopProfile>(res.status, res.body)
const savedHours = (res: { status: number; body: unknown }) => parseResponse<SavedBusinessHours>(res.status, res.body)
const errorOf = (res: { status: number; body: unknown }) => (res.body as { error: { code: string; fieldErrors: Array<{ field: string; reason: string }> } }).error
const open = (weekday: WeekdayHours['weekday'], o = '09:00', c = '18:00', bs: string | null = '12:00', be: string | null = '13:00'): WeekdayHours =>
  ({ weekday, closed: false, openTime: o, closeTime: c, breakStart: bs, breakEnd: be })
const week = (): WeekdayHours[] => blankWeekdays().map((d) => (d.weekday === 'SUNDAY' ? { ...d, closed: true } : open(d.weekday)))

beforeEach(() => resetShopMock())

describe('칸 규칙(관리자 32와 같음 + 대표자)', () => {
  it('대표자 성명 1~30자, 전화는 숫자·하이픈 9~20자, BRN 10자리, 빈 칸은 필수', () => {
    expect(profileFieldError('ownerName', '')).toBe('필수 입력입니다.')
    expect(profileFieldError('ownerName', '가'.repeat(31))).toBe(OWNER_NAME_MAX_ERROR)
    expect(profileFieldError('ownerName', '가'.repeat(30))).toBeUndefined()
    expect(profileFieldError('ownerPhone', '010-1234')).toBe('숫자와 하이픈만 9~20자로 입력해 주세요.')
    expect(profileFieldError('ownerPhone', '010-1234-5678')).toBeUndefined()
    expect(profileFieldError('brn', '123-45-6789')).toBe('사업자등록번호는 숫자 10자리로 입력해 주세요.')
    expect(profileFieldError('brn', '123-45-67890')).toBeUndefined()
  })

  it('관리자가 넣은 값은 그대로, 없는 값은 빈 칸(지어내지 않음), 요청은 앞뒤 공백만 빼고 version을 싣는다', () => {
    const values = profileFormValues(profile(mockGetShopProfile()))
    expect(values).toEqual({ name: '차곡카센터', phone: '02-0000-0001', ownerName: '', ownerPhone: '', brn: '0000000001', shopAddress: '' })
    expect(profileRequest({ ...values, ownerName: ' 박사장 ' }, 3)).toMatchObject({ ownerName: '박사장', brn: '0000000001', version: 3 })
  })

  it('누락 안내는 서버 missingFields 그대로', () => {
    expect(missingText(['ownerName', 'businessHours'])).toBe('아직 입력하지 않은 필수 정보가 있습니다: 대표자 성명, 운영시간')
    expect(missingText([])).toBeNull()
    expect(missingText(null)).toBeNull()
  })
})

describe('운영시간 규칙(30분 단위, 자정 넘김 없음, 휴게는 영업시간 안)', () => {
  it('시작 ≥ 종료, 휴게 순서·범위, 30분 단위가 아니면 그 칸 오류 / 휴무·휴게 없음은 통과', () => {
    expect(weekdayErrors(open('MONDAY', '18:00', '09:00'))).toEqual({ closeTime: TIME_ORDER_ERROR })
    expect(weekdayErrors(open('MONDAY', '09:00', '18:00', '13:00', '12:00'))).toEqual({ breakEnd: BREAK_ORDER_ERROR })
    expect(weekdayErrors(open('MONDAY', '09:00', '18:00', '08:00', '09:00'))).toEqual({ breakStart: BREAK_RANGE_ERROR })
    expect(weekdayErrors(open('MONDAY', '09:15', '18:00'))).toEqual({ openTime: '30분 단위로 골라 주세요.' })
    expect(weekdayErrors({ ...open('MONDAY'), closed: true, openTime: null, closeTime: null })).toEqual({})
    expect(weekdayErrors(open('MONDAY', '09:00', '18:00', null, null))).toEqual({})
    expect(weekdayErrors(open('MONDAY', '09:00', '24:00', null, null))).toEqual({ closeTime: HALF_HOUR_ERROR }) // 24:00 없음(서버 00:00~23:30)
    expect(weekdayErrors(open('MONDAY', '09:00', '23:30', null, null))).toEqual({})
  })

  it('서버 fieldErrors 이름 weekdays[i].칸 → 요일·칸', () => {
    expect(parseHoursField('weekdays[0].closeTime')).toEqual(['MONDAY', 'closeTime'])
    expect(parseHoursField('weekdays[6].breakStart')).toEqual(['SUNDAY', 'breakStart'])
    expect(parseHoursField('name')).toBeNull()
  })

  it('오늘 글자는 서버 today 판정만 — 휴무(사유)·휴게 있음·미설정이면 null', () => {
    const base = { date: '2026-12-04', closedType: null, closedReason: null, breakStart: null, breakEnd: null }
    expect(todayText({ ...base, closed: false, openTime: '09:00', closeTime: '18:00', breakStart: '12:00', breakEnd: '13:00' }))
      .toBe('오늘 09:00~18:00 · 휴게 12:00~13:00')
    // closedType(BE#249): 임시 휴무는 사유 있으면 괄호, 정기 휴무는 사유 없음
    expect(todayText({ ...base, closed: true, closedType: 'CLOSURE', closedReason: '설 연휴', openTime: null, closeTime: null })).toBe('오늘 임시 휴무(설 연휴)')
    expect(todayText({ ...base, closed: true, closedType: 'CLOSURE', openTime: null, closeTime: null })).toBe('오늘 임시 휴무')
    expect(todayText({ ...base, closed: true, closedType: 'REGULAR', openTime: null, closeTime: null })).toBe('오늘 정기 휴무')
    expect(todayText(null)).toBeNull()
  })

  it('걸린 예약 한 줄 — 차량·고객이 null이면 빼고, 담당이 null이면 「담당 없음」(08 8.14)', () => {
    const c: HoursConflict = { reservationId: 1, reservedAt: '2026-12-05T08:30:00', vehicleId: 1, plateNumber: '12가3456', customerName: '김민수',
      assigneeName: '김정비', reason: 'OUTSIDE_HOURS' }
    expect(conflictLine(c)).toEqual({ when: '2026.12.05 08:30 · 12가3456 · 김민수', detail: '영업시간 밖 · 담당 김정비' })
    expect(conflictLine({ ...c, plateNumber: null, customerName: null, assigneeName: null, reason: 'CLOSURE' }))
      .toEqual({ when: '2026.12.05 08:30', detail: '임시 휴무 · 담당 없음' })
    expect(conflictLine({ ...c, customerName: null }).when).toBe('2026.12.05 08:30 · 12가3456')
  })

  it('임시 휴무는 오늘 포함 이후만', () => {
    expect(closureDateError('2026-12-03', '2026-12-04')).toBe(CLOSURE_PAST_ERROR)
    expect(closureDateError('2026-12-04', '2026-12-04')).toBeUndefined()
    expect(closureDateError('', '2026-12-04')).toBe('필수 입력입니다.')
  })
})

describe('Mock 67~72 — 서버와 같은 확인 순서(400 → 409 version → 저장)', () => {
  it('최초: 대표자·주소·운영시간이 비어 profileCompleted false, 저장 두 번이면 완료·오늘 운영시간이 생긴다', () => {
    const first = profile(mockGetShopProfile())
    expect(first.profileCompleted).toBe(false)
    expect(first.missingFields).toEqual(['ownerName', 'ownerPhone', 'shopAddress', 'businessHours'])
    expect(first.today).toBeNull()
    const saved = profile(mockSaveShopProfile({ ...profileRequest(profileFormValues(first), 0), ownerName: '박사장', ownerPhone: '010-1111-2222', shopAddress: '서울특별시 중구 세종대로 110' }))
    expect(saved.missingFields).toEqual(['businessHours'])
    expect(hours(mockSaveBusinessHours({ weekdays: week(), version: 0 })).configured).toBe(true)
    const done = profile(mockGetShopProfile())
    expect(done.profileCompleted).toBe(true)
    expect(done.today).not.toBeNull()
  })

  it('400 칸 오류, 409 version, BRN 바꿀 때만 상태조회(폐업 400·중복 409 ❓1·조회 불가는 저장 + UNCHECKED ❓2)', () => {
    const p = profile(mockGetShopProfile())
    const body = { ...profileRequest(profileFormValues(p), p.version), ownerName: '박사장', ownerPhone: '010-1111-2222', shopAddress: '주소' }
    expect(errorOf(mockSaveShopProfile({ ...body, ownerName: '' })).fieldErrors[0].field).toBe('ownerName')
    expect(errorOf(mockSaveShopProfile({ ...body, version: 9 })).code).toBe('CONCURRENT_MODIFICATION')
    expect(errorOf(mockSaveShopProfile({ ...body, brn: '111-11-11111' })).fieldErrors[0]).toEqual({ field: 'brn', reason: '휴업·폐업했거나 등록되지 않은 사업자입니다.' })
    expect(errorOf(mockSaveShopProfile({ ...body, brn: '9999999999' })).code).toBe('CONFLICT')
    const unchecked = savedProfile(mockSaveShopProfile({ ...body, brn: '222-22-22222' }))
    expect(unchecked.brnCheck).toEqual({ status: 'UNCHECKED', checkedAt: null })
    expect(unchecked.brn).toBe('2222222222') // 하이픈 제거 저장(서버 정규화)
  })

  it('운영시간 저장 뒤 충돌 예약만 돌려주고 예약은 그대로(자동 취소 없음), 7개 요일이 아니면 400, 409 version', () => {
    expect(errorOf(mockSaveBusinessHours({ weekdays: week().slice(0, 6), version: 0 })).code).toBe('INVALID_INPUT')
    const bad = week().map((d, i) => (i === 0 ? { ...d, closeTime: '08:00' } : d))
    expect(errorOf(mockSaveBusinessHours({ weekdays: bad, version: 0 })).fieldErrors[0].field).toBe('weekdays[0].closeTime')
    const narrow = week().map((d) => (d.closed ? d : { ...d, openTime: '10:00', closeTime: '17:00' }))
    const saved = savedHours(mockSaveBusinessHours({ weekdays: narrow, version: 0 }))
    expect(saved.conflictCount).toBe(saved.conflicts.length)
    expect(saved.conflicts.map((c) => c.reason)).toEqual(expect.arrayContaining(['OUTSIDE_HOURS']))
    expect(errorOf(mockSaveBusinessHours({ weekdays: narrow, version: 0 })).code).toBe('CONCURRENT_MODIFICATION')
  })

  it('임시 휴무: 지난 날짜 400, 같은 날짜 409, 없는 날짜 삭제 404, 목록은 오늘 이후만', () => {
    const today = profile(mockGetShopProfile()).shopId && new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date())
    expect(errorOf(mockAddClosure({ date: '2000-01-01' })).fieldErrors[0].field).toBe('date')
    expect(mockAddClosure({ date: today as string, reason: '내부 공사' }).status).toBe(200)
    expect(errorOf(mockAddClosure({ date: today as string })).code).toBe('CONFLICT')
    expect(hours(mockGetBusinessHours()).closures).toEqual([{ date: today, reason: '내부 공사' }])
    expect(mockDeleteClosure(today as string).status).toBe(200)
    expect(errorOf(mockDeleteClosure(today as string)).code).toBe('NOT_FOUND')
  })
})

describe('Mock 71·72 — 서버와 같은 칸 오류·지난 날짜 (chagok-backend#249 계약 점검)', () => {
  beforeEach(() => resetShopMock())
  it('71: 날짜 없음은 「필수 입력입니다.」, 날짜·사유 오류를 한 번에 돌려준다', () => {
    const res = mockAddClosure({ date: '', reason: 'x'.repeat(51) })
    const errors = (res.body as { error: { fieldErrors: { field: string; reason: string }[] } }).error.fieldErrors
    expect(errors).toEqual([{ field: 'date', reason: '필수 입력입니다.' }, { field: 'reason', reason: '50자 이하로 입력해 주세요.' }])
  })
  it('71: 9999-12-31은 「날짜를 확인해 주세요.」(08 8.14)', () => {
    expect(errorOf(mockAddClosure({ date: '9999-12-31' })).fieldErrors).toEqual([{ field: 'date', reason: '날짜를 확인해 주세요.' }])
  })
  it('72: 지난 날짜는 404', () => {
    expect(mockDeleteClosure('2000-01-01').status).toBe(404)
  })
})

describe('Mock 16·19 운영시간 밖 (chagok-backend#252) — shop Mock 운영시간을 shared 자리로 나눈다', () => {
  beforeEach(() => resetShopMock())
  it('운영시간을 저장하면 reservation Mock이 같은 기준으로 판정할 값이 생기고, 초기화하면 지워진다(미설정 = 제한 없음)', async () => {
    const { getMockBusinessHours } = await import('@/shared/lib/mockBusinessHours')
    expect(getMockBusinessHours()).toBeNull()
    const weekdays = blankWeekdays().map((d) => ({ ...d, closed: true }))
    mockSaveBusinessHours({ weekdays, version: 0 })
    expect(getMockBusinessHours()?.configured).toBe(true)
    resetShopMock()
    expect(getMockBusinessHours()).toBeNull()
  })
})
