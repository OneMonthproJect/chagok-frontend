// P2-E1 사업장정보·운영시간 화면 규칙 (chagok-docs#335 issuecomment-7382745373). 화면 없이 시험하도록 순수 함수로 둔다.
// - 칸 규칙은 서버와 같은 기준으로 먼저 보여 줄 뿐, 막는 것은 서버다(400 fieldErrors가 오면 그 칸에 붙인다).
// - 정비소 이름·전화·BRN·주소는 관리자 개설(32)과 같은 규칙 — shared/lib/shopRules 한 곳.
// - 「오늘」 운영시간·휴무 판정은 서버(67 today) 값만 글자로 바꾼다. 화면이 요일·휴무를 다시 계산하지 않는다.

import { dateDotText } from '@/shared/lib/date'
import { REQUIRED, brnError, shopAddressError, shopNameError, shopPhoneError } from '@/shared/lib/shopRules'
import type {
  ConflictReason, HoursConflict, ProfileField, ShopProfile, ShopProfileRequest, ShopToday, Weekday, WeekdayHours,
} from './types'

export const WEEKDAYS: Weekday[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
export const WEEKDAY_LABEL: Record<Weekday, string> = {
  MONDAY: '월', TUESDAY: '화', WEDNESDAY: '수', THURSDAY: '목', FRIDAY: '금', SATURDAY: '토', SUNDAY: '일',
}

export const PROFILE_TEXT = {
  profileTitle: '사업장 기본 정보',
  hoursTitle: '운영시간',
  closuresTitle: '임시 휴무',
  save: '저장',
  saved: '저장했습니다.',
  conflictReload: '다른 곳에서 먼저 바뀌었습니다. 다시 불러와 확인해 주세요.',
  reload: '다시 불러오기',
  // FE1-1: 배경 재조회에서 서버 version이 폼이 받은 version보다 크면 — 덮어쓰지 않고 알린다(저장하면 서버가 409로 막음)
  profileChangedElsewhere: '다른 곳에서 정비소 정보가 바뀌었습니다. 이대로 저장하면 막힙니다. 「다시 불러오기」로 최신 값을 받은 뒤 고쳐 주세요(지금 입력한 값은 바뀝니다).',
  hoursChangedElsewhere: '다른 곳에서 운영시간이 바뀌었습니다. 이대로 저장하면 막힙니다. 「다시 불러오기」로 최신 값을 받은 뒤 고쳐 주세요(지금 고른 값은 바뀝니다).',
  // FE1-3: 저장 뒤 배경 재조회 실패 — 폼은 그대로, 사람이 누를 때만 다시 확인(자동 재전송 없음)
  profileRefreshFailed: '최신 사업장정보를 확인하지 못했습니다. 입력한 값은 그대로 있습니다.',
  hoursRefreshFailed: '최신 운영시간·임시 휴무를 확인하지 못했습니다. 고른 값은 그대로 있습니다.',
  refreshAgain: '다시 확인',
  // ❓2 가안(가) — 상태조회를 못 해도 저장하고 UNCHECKED로 남긴다(chagok-docs#335 issuecomment-7382745373, 미정)
  brnUnchecked: '국세청 사업자 상태를 확인하지 못했습니다. 저장은 되었습니다.',
  /** 409 CONFLICT 사업자등록번호 중복(D-104) — 종사업장 예외 없음, 서비스 관리자에게 문의(chagok-docs#349 PM 결정 ❓A) */
  brnTakenHelp: '같은 사업자등록번호로 여러 사업장을 운영한다면(종사업장·사업자단위과세) 서비스 관리자에게 문의해 주세요.',
  missing: '아직 입력하지 않은 필수 정보가 있습니다',
  adminValueNote: '서비스 관리자가 개설 때 입력한 값이 기본으로 들어 있습니다. 비어 있는 칸만 새로 입력하면 됩니다.',
  conflictsTitle: '새 운영시간에 걸리는 예약',
  conflictsNote: '예약은 자동으로 취소·변경되지 않습니다. 고객과 일정을 확인한 뒤 예약 현황에서 직접 바꿔 주세요.',
  closed: '휴무',
  noBreak: '휴게 없음',
  addClosure: '임시 휴무 추가',
  noClosures: '예정된 임시 휴무가 없습니다.',
  deleteClosure: '삭제',
  onboardingTitle: '사업장정보 확인',
  onboardingLead: '서비스를 쓰기 전에 사업장 기본 정보와 요일별 운영시간을 확인해 주세요. 두 가지를 모두 저장하면 시작할 수 있습니다.',
  onboardingNext: '시작하기',
} as const

export const PROFILE_FIELD_LABEL: Record<ProfileField, string> = {
  ownerName: '대표자 성명', ownerPhone: '대표자 전화번호', brn: '사업자등록번호', shopAddress: '정비소 주소', businessHours: '운영시간',
}

export const CONFLICT_REASON_LABEL: Record<ConflictReason, string> = {
  OUTSIDE_HOURS: '영업시간 밖', CLOSED_DAY: '정기 휴무', BREAK: '휴게시간', CLOSURE: '임시 휴무',
}

export const NO_ASSIGNEE = '담당 없음'

/**
 * 걸린 예약(70·71 conflicts[]) 한 줄 — 「2026.12.05 08:30 · 12가3456 · 김민수」 / 「영업시간 밖 · 담당 김정비」.
 * 차량·고객을 찾지 못한 값(null)은 빼고, 담당이 없으면(null) 「담당 없음」(08 8.14).
 */
export function conflictLine(conflict: HoursConflict): { when: string; detail: string } {
  const when = [`${dateDotText(conflict.reservedAt.slice(0, 10))} ${conflict.reservedAt.slice(11, 16)}`, conflict.plateNumber, conflict.customerName]
    .filter(Boolean).join(' · ')
  const assignee = conflict.assigneeName ? `담당 ${conflict.assigneeName}` : NO_ASSIGNEE
  return { when, detail: `${CONFLICT_REASON_LABEL[conflict.reason]} · ${assignee}` }
}

export const OWNER_NAME_MAX_ERROR = '대표자 성명은 30자 이하로 입력해 주세요.'
export const TIME_ORDER_ERROR = '종료 시각은 시작 시각보다 늦어야 합니다.'
export const BREAK_RANGE_ERROR = '휴게시간은 영업시간 안에 있어야 합니다.'
export const BREAK_ORDER_ERROR = '휴게 종료는 휴게 시작보다 늦어야 합니다.'
export const HALF_HOUR_ERROR = '30분 단위로 골라 주세요.'
export const CLOSURE_PAST_ERROR = '오늘 이후 날짜를 골라 주세요.'
export const CLOSURE_REASON_MAX_ERROR = '50자 이하로 입력해 주세요.'

export type ProfileFormField = 'name' | 'phone' | 'ownerName' | 'ownerPhone' | 'brn' | 'shopAddress'
export const PROFILE_FORM_FIELDS: ProfileFormField[] = ['name', 'phone', 'ownerName', 'ownerPhone', 'brn', 'shopAddress']
export type ProfileFormValues = Record<ProfileFormField, string>

/** 67 응답 → 입력 칸. 관리자가 넣은 값은 그대로, 없는 값은 빈 칸(지어내지 않음) */
export function profileFormValues(profile: ShopProfile): ProfileFormValues {
  return {
    name: profile.name ?? '', phone: profile.phone ?? '', ownerName: profile.ownerName ?? '', ownerPhone: profile.ownerPhone ?? '',
    brn: profile.brn ?? '', shopAddress: profile.shopAddress ?? '',
  }
}

export function profileFieldError(field: ProfileFormField, value: string): string | undefined {
  switch (field) {
    case 'name':
      return shopNameError(value)
    case 'phone':
    case 'ownerPhone':
      return shopPhoneError(value)
    case 'ownerName': {
      const trimmed = value.trim()
      if (!trimmed) return REQUIRED
      return trimmed.length > 30 ? OWNER_NAME_MAX_ERROR : undefined
    }
    case 'brn':
      return brnError(value)
    case 'shopAddress':
      return shopAddressError(value)
  }
}

export function profileFormErrors(values: ProfileFormValues): Partial<Record<ProfileFormField, string>> {
  const errors: Partial<Record<ProfileFormField, string>> = {}
  for (const field of PROFILE_FORM_FIELDS) {
    const message = profileFieldError(field, values[field])
    if (message) errors[field] = message
  }
  return errors
}

/** 68 요청 — 이름·전화·주소는 앞뒤 공백만 빼고, BRN은 입력한 그대로(정규화는 서버) */
export function profileRequest(values: ProfileFormValues, version: number): ShopProfileRequest {
  return {
    name: values.name.trim(), phone: values.phone.trim(), ownerName: values.ownerName.trim(), ownerPhone: values.ownerPhone.trim(),
    brn: values.brn.trim(), shopAddress: values.shopAddress.trim(), version,
  }
}

/** 30분 단위 시각 목록 00:00 ~ 23:30 (24:00·자정 넘김 없음 — 서버 69·70과 같음, chagok-backend#249) */
export const HALF_HOURS: string[] = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

function minutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export type HoursFieldError = Partial<Record<'closeTime' | 'breakEnd' | 'breakStart' | 'openTime', string>>

/** 요일 하나 검사(서버와 같은 기준) */
export function weekdayErrors(day: WeekdayHours): HoursFieldError {
  if (day.closed) return {}
  const errors: HoursFieldError = {}
  for (const key of ['openTime', 'closeTime', 'breakStart', 'breakEnd'] as const) {
    const value = day[key]
    if (value && !/^([01]\d|2[0-3]):(00|30)$/.test(value)) errors[key] = HALF_HOUR_ERROR // 00:00~23:30만(24:00 없음, 서버와 같음)
  }
  if (!day.openTime) errors.openTime = REQUIRED
  if (!day.closeTime) errors.closeTime = REQUIRED
  if (day.openTime && day.closeTime && !errors.openTime && !errors.closeTime && minutes(day.openTime) >= minutes(day.closeTime)) {
    errors.closeTime = TIME_ORDER_ERROR
  }
  const hasBreak = day.breakStart !== null || day.breakEnd !== null
  if (hasBreak) {
    if (!day.breakStart) errors.breakStart = REQUIRED
    if (!day.breakEnd) errors.breakEnd = REQUIRED
    if (day.breakStart && day.breakEnd && !errors.breakStart && !errors.breakEnd) {
      if (minutes(day.breakStart) >= minutes(day.breakEnd)) errors.breakEnd = BREAK_ORDER_ERROR
      // 영업시간 자체가 틀렸으면(종료 오류) 휴게 범위는 판정하지 않는다 — 한 칸에 오류 하나
      else if (day.openTime && day.closeTime && !errors.openTime && !errors.closeTime
        && (minutes(day.breakStart) < minutes(day.openTime) || minutes(day.breakEnd) > minutes(day.closeTime))) errors.breakStart = BREAK_RANGE_ERROR
    }
  }
  return errors
}

export function hoursErrors(days: WeekdayHours[]): Partial<Record<Weekday, HoursFieldError>> {
  const result: Partial<Record<Weekday, HoursFieldError>> = {}
  for (const day of days) {
    const e = weekdayErrors(day)
    if (Object.keys(e).length > 0) result[day.weekday] = e
  }
  return result
}

/** 운영시간이 아직 없을 때 편집기 시작값 — 저장 전에는 서버에 아무것도 없다(값을 지어 저장하지 않음, 사장이 고친 뒤 저장) */
export function blankWeekdays(): WeekdayHours[] {
  return WEEKDAYS.map((weekday) => ({ weekday, closed: false, openTime: null, closeTime: null, breakStart: null, breakEnd: null }))
}

/** 서버 fieldErrors 이름 `weekdays[0].closeTime` → [요일, 칸] */
export function parseHoursField(field: string): [Weekday, keyof HoursFieldError] | null {
  const match = /^weekdays\[(\d)\]\.(openTime|closeTime|breakStart|breakEnd)$/.exec(field)
  if (!match) return null
  return [WEEKDAYS[Number(match[1])], match[2] as keyof HoursFieldError]
}

/** 67 today → 「오늘 09:00~18:00 · 휴게 12:00~13:00」, 「오늘 휴무(사유)」. 운영시간 미설정이면 null(표시 안 함) */
export function todayText(today: ShopToday | null | undefined): string | null {
  if (!today) return null
  if (today.closed) {
    // closedType(BE#249): 정기 휴무·임시 휴무를 글자로 나눈다(사유는 임시 휴무만)
    const kind = today.closedType === 'REGULAR' ? '정기 휴무' : today.closedType === 'CLOSURE' ? '임시 휴무' : '휴무'
    return `오늘 ${kind}${today.closedReason ? `(${today.closedReason})` : ''}`
  }
  const base = `오늘 ${today.openTime}~${today.closeTime}`
  return today.breakStart && today.breakEnd ? `${base} · 휴게 ${today.breakStart}~${today.breakEnd}` : base
}

/** 누락 안내 한 줄 — 서버 missingFields 그대로 */
export function missingText(fields: ProfileField[] | null | undefined): string | null {
  if (!fields || fields.length === 0) return null
  return `${PROFILE_TEXT.missing}: ${fields.map((f) => PROFILE_FIELD_LABEL[f]).join(', ')}`
}

/** 임시 휴무 날짜 검사 — 오늘(서울) 포함 그 뒤만(계약 「오늘 이후」, 갑작스러운 오늘 휴무도 넣을 수 있게) */
export function closureDateError(date: string, today: string): string | undefined {
  if (!date) return REQUIRED
  return date < today ? CLOSURE_PAST_ERROR : undefined
}
