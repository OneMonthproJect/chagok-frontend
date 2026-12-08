// S-10 정비소 관리(09 S-10, 04 F-ADM-01·02, 08 31~35, 53·54 chagok-docs#301)의 문구·검사·오류 안내. 화면 없이 테스트하도록 순수 함수로 둔다.
// - 아이디·임시 비밀번호 규칙은 shared/lib/accountRules 한 곳(08 8.1 공통 입력 규칙, S-01·S-09와 같음).
// - 사업자등록번호·정비소 주소 검사·문구는 08 8.1 32·09 S-10 원문 그대로. 정규화(하이픈 제거)는 서버가 한다 — 화면은 입력한 그대로 보낸다.
// - 이름·연락처 규칙과 owner 칸 오류 경로(owner.loginId 등)는 chagok-docs#288(PM 채택)대로. 날짜 표시는 shared/lib/date dateDotText.
// - 상태는 서버 값(31 status) 그대로 보인다. 정지·재개 버튼은 그 값만 보고 정하고, 같은 상태 409는 서버가 판정한다.
// 💡 표시한 문구는 09에 원문이 없어 04·08 내용으로 만든 제안값이다(chagok-frontend#128 PR 본문 목록, PM 확인 요청).

import { NETWORK_ERROR } from '@/shared/api/client'
import type { ApiError, FieldError } from '@/shared/api/client'
import { NEW_PASSWORD_ERROR, NEW_PASSWORD_HINT, isValidNewLoginId, isValidNewPassword } from '@/shared/lib/accountRules'
import { dateDotText } from '@/shared/lib/date'
import { ADDRESS_MAX_ERROR, ADDRESS_SEARCH_TEXT as SHARED_ADDRESS_SEARCH_TEXT, BRN_ERROR, REQUIRED } from '@/shared/lib/shopRules'
import type { BusinessStatusResponse, ShopCreateRequest, ShopInfo, ShopInfoUpdateRequest, ShopStatus } from './types'

// 필수·사업자등록번호(08 8.1 32)·정비소 주소 문구와 59 검색어 검사는 사장 사업장정보(68)와 같은 shared/lib/shopRules 한 곳(CONVENTIONS 11장, #275)
export { ADDRESS_MAX_ERROR, BRN_ERROR, REQUIRED }
export { addressKeywordError } from '@/shared/lib/shopRules'
/** 💡 07 3.2 shop.name·3.3 staff.name VARCHAR(50) */
export const NAME_MAX_ERROR = '50자 이하로 입력해 주세요.'
/** 08 8.1 32 정비소 phone = 06 고객 연락처와 같은 형식(숫자·하이픈 9~20자, chagok-docs#288) — 문구도 06 서버 문구와 같다 */
export const PHONE_PATTERN_ERROR = '숫자와 하이픈만 입력할 수 있습니다.'
export const PHONE_LENGTH_ERROR = '9~20자로 입력해 주세요.'
/** 💡 08 8.1 신규 아이디 규칙을 풀어 쓴 문구 (09에 원문 없음) */
export const LOGIN_ID_HINT = '영문 소문자로 시작, 영문 소문자·숫자·_ 6~20자'
export const LOGIN_ID_ERROR = '영문 소문자로 시작하는 6~20자(영문 소문자·숫자·_)로 입력해 주세요.'
/** 💡 09 S-10 「아이디 중복 409는 아이디 칸 오류」 */
export const LOGIN_ID_TAKEN = '이미 사용 중인 아이디입니다.'
export { NEW_PASSWORD_HINT as TEMP_PASSWORD_HINT }
/** 09 S-10·D-60 A03 「임시 비밀번호는 저장 후 다시 보여 주지 않고 별도 채널 전달을 안내」 💡 문구 */
export const TEMP_PASSWORD_NOTICE = '임시 비밀번호는 저장한 뒤 다시 볼 수 없습니다. 사장에게 별도의 안전한 채널로 직접 전달해 주세요.'

export const SHOP_STATUS_LABEL: Record<ShopStatus, string> = { ACTIVE: '이용 중', SUSPENDED: '정지' }
export const SHOP_COLUMNS = { name: '정비소', status: '상태', createdAt: '생성일', action: '관리' } as const
/** 💡 빈 상태 (09 5장에 S-10 줄이 없음) */
export const NO_SHOPS = '정비소가 없습니다.'
/** 분류·검색에 맞는 정비소가 없을 때 */
export const NO_MATCHING_SHOPS = '조건에 맞는 정비소가 없습니다.'

/**
 * 32가 응답 없이 끝났을 때(만들어졌는지 모름, POL-125) 개설 화면에서 31을 한 번 불러 같은 이름이 있는지 알려 준다.
 * 입력값은 그대로 두고, 다시 개설할지는 사람이 정한다(자동 재전송 없음). 정비소 이름은 겹칠 수 있어 「있을 수 있음」으로만 알린다.
 */
export const CREATE_UNKNOWN_TEXT = {
  title: '정비소가 만들어졌는지 확인하지 못했습니다.',
  checking: '목록에서 확인하는 중입니다…',
  found: (name: string) => `목록에 「${name}」이(가) 있습니다. 이미 만들어졌을 수 있으니 다시 개설하기 전에 목록에서 확인해 주세요.`,
  notFound: (name: string) => `목록에 「${name}」이(가) 없습니다. 입력한 내용은 그대로 있으니 확인한 뒤 [개설]을 다시 눌러 주세요.`,
  listError: '목록도 불러오지 못했습니다. 입력한 내용은 그대로 있으니 [다시 확인]을 눌러 주세요.',
  toList: '목록에서 보기',
  recheck: '다시 확인',
} as const

/** 31 목록에 이 이름(앞뒤 공백 제외, 서버가 저장하는 값)의 정비소가 있는지 */
export function hasShopNamed(shops: readonly { name: string }[], name: string): boolean {
  const target = name.trim()
  return shops.some((shop) => shop.name.trim() === target)
}

// ── 31 목록 분류·검색·정렬 (2026-12-04 사용자 결정, chagok-frontend#187) ──
// 31은 쪽 나누기 없이 전부 주므로(08) 화면에서 나눈다. 상태는 서버 값(status) 그대로 보고 계산하지 않는다.

export type ShopStatusFilter = 'ALL' | ShopStatus
export const SHOP_STATUS_FILTERS: { value: ShopStatusFilter; label: string }[] = [
  { value: 'ALL', label: '전체' },
  { value: 'ACTIVE', label: SHOP_STATUS_LABEL.ACTIVE },
  { value: 'SUSPENDED', label: SHOP_STATUS_LABEL.SUSPENDED },
]

export type ShopSort = 'createdDesc' | 'createdAsc' | 'name'
/** 첫 값이 기본 */
export const SHOP_SORT_OPTIONS: { value: ShopSort; label: string }[] = [
  { value: 'createdDesc', label: '최근 개설순' },
  { value: 'createdAsc', label: '오래된 개설순' },
  { value: 'name', label: '이름순' },
]

export const SHOP_SEARCH_TEXT = { label: '정비소 이름 검색', placeholder: '정비소 이름 검색' } as const

type ShopRow = { shopId: number; name: string; status: ShopStatus; createdAt: string }

/** 분류 버튼 옆 개수 */
export function shopStatusCounts(shops: ShopRow[]): Record<ShopStatusFilter, number> {
  return {
    ALL: shops.length,
    ACTIVE: shops.filter((s) => s.status === 'ACTIVE').length,
    SUSPENDED: shops.filter((s) => s.status === 'SUSPENDED').length,
  }
}

// 검색 비교: 대소문자·띄어쓰기 무시
const searchKey = (text: string) => text.replace(/\s+/g, '').toLowerCase()

/**
 * 분류(상태) → 이름 검색(일부만 입력해도, 대소문자·띄어쓰기 무시) → 정렬.
 * 같은 생성일·이름이면 shopId로 순서를 고정한다(최근 개설순은 큰 id 먼저, 나머지는 작은 id 먼저).
 */
export function filterShops<T extends ShopRow>(shops: T[], { status, query, sort }: { status: ShopStatusFilter; query: string; sort: ShopSort }): T[] {
  const q = searchKey(query)
  const picked = shops.filter((s) => (status === 'ALL' || s.status === status) && (!q || searchKey(s.name).includes(q)))
  const byCreated = (a: T, b: T) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0) || a.shopId - b.shopId
  switch (sort) {
    case 'createdAsc':
      return picked.sort(byCreated)
    case 'name':
      return picked.sort((a, b) => a.name.localeCompare(b.name, 'ko') || a.shopId - b.shopId)
    case 'createdDesc':
    default:
      return picked.sort((a, b) => byCreated(b, a))
  }
}

/**
 * 상세주소 칸 (화면 전용, 2026-12-04 사용자 결정 — chagok-frontend#187). 08 32·54의 `shopAddress` 한 칸은 그대로 두고,
 * 저장할 때 「주소 + 공백 + 상세주소」로 합쳐 보낸다(joinShopAddress). 서버 fieldErrors에는 없는 키라 오류는 주소 칸에 보인다.
 */
export const ADDRESS_DETAIL_FIELD = 'shopAddressDetail'
export const ADDRESS_DETAIL_TEXT = {
  label: '상세주소',
  placeholder: '예) 3층 302호',
  hint: '동·층·호수 등. 저장할 때 주소 뒤에 붙습니다',
} as const

/** 개설 폼 칸 (08 32 요청 필드 경로 그대로 — 서버 fieldErrors[].field와 같은 키) */
export type ShopFormField = 'name' | 'phone' | 'brn' | 'shopAddress' | 'owner.loginId' | 'owner.name' | 'owner.temporaryPassword'
/** 화면 칸 = 서버 칸 + 상세주소 */
export type ShopFormInput = ShopFormField | typeof ADDRESS_DETAIL_FIELD
export type ShopFormValues = Record<ShopFormField, string> & { shopAddressDetail?: string }

/** 서버 칸만 (32 fieldErrors 키 판정·Mock 검사에 쓴다) */
export const EMPTY_SHOP_FORM: Record<ShopFormField, string> = {
  name: '',
  phone: '',
  brn: '',
  shopAddress: '',
  'owner.loginId': '',
  'owner.name': '',
  'owner.temporaryPassword': '',
}
/** 개설 화면의 처음 값 (서버 칸 + 상세주소) */
export const EMPTY_SHOP_CREATE_FORM: ShopFormValues = { ...EMPTY_SHOP_FORM, shopAddressDetail: '' }

/** 저장할 주소: 주소·상세주소의 앞뒤 공백을 빼고 공백 하나로 잇는다. 상세주소가 비면 주소만 */
export function joinShopAddress(address: string, detail = ''): string {
  return [address.trim(), detail.trim()].filter(Boolean).join(' ')
}

/** 주소 칸 검사: 주소는 필수, 길이(1~200자, 08 8.1 32)는 합친 값으로 본다 */
export function shopAddressError(address: string, detail = ''): string | undefined {
  if (!address.trim()) return REQUIRED
  return joinShopAddress(address, detail).length > 200 ? ADDRESS_MAX_ERROR : undefined
}

/** 상세주소를 바꾸거나 벗어나면 주소 칸 오류를 다시 본다 — 오류를 보일 칸 */
export function errorFieldOf(field: ShopFormInput): ShopFormField {
  return field === ADDRESS_DETAIL_FIELD ? 'shopAddress' : field
}

/** 폼 값 전체로 한 칸 검사 (주소는 상세주소와 합쳐 본다). 통과면 undefined */
export function shopFormFieldError(field: ShopFormField, values: ShopFormValues): string | undefined {
  if (field === 'shopAddress') return shopAddressError(values.shopAddress, values.shopAddressDetail ?? '')
  return shopFieldError(field, values[field])
}

/** 한 칸 검사 — blur 때 보이고, 보인 뒤에는 입력마다 다시 검사한다(09 S-01 오류 표시 규칙). 통과면 undefined */
export function shopFieldError(field: ShopFormField, value: string): string | undefined {
  const trimmed = value.trim()
  switch (field) {
    case 'name':
    case 'owner.name':
      if (!trimmed) return REQUIRED
      return trimmed.length > 50 ? NAME_MAX_ERROR : undefined
    case 'phone':
      if (!trimmed) return REQUIRED
      if (!/^[0-9-]+$/.test(trimmed)) return PHONE_PATTERN_ERROR
      return trimmed.length < 9 || trimmed.length > 20 ? PHONE_LENGTH_ERROR : undefined
    case 'brn': // 08 8.1 32: 앞뒤 공백을 뺀 뒤 숫자·하이픈만, 하이픈을 뺀 숫자 10자리. 체크섬 없음
      if (!trimmed) return REQUIRED
      return /^[0-9-]+$/.test(trimmed) && trimmed.replaceAll('-', '').length === 10 ? undefined : BRN_ERROR
    case 'shopAddress': // 08 8.1 32: 앞뒤 공백을 뺀 뒤 1~200자 (상세주소와 합친 검사는 shopAddressError)
      if (!trimmed) return REQUIRED
      return trimmed.length > 200 ? ADDRESS_MAX_ERROR : undefined
    case 'owner.loginId': // 신규 아이디 규칙(공백을 자르지 않고 검사 — 공백이 있으면 형식 오류)
      if (!value) return REQUIRED
      return isValidNewLoginId(value) ? undefined : LOGIN_ID_ERROR
    case 'owner.temporaryPassword':
      if (!value) return REQUIRED
      return isValidNewPassword(value) ? undefined : NEW_PASSWORD_ERROR
  }
}

/** 모든 칸 검사 결과 (오류 있는 칸만) */
export function shopFormErrors(values: ShopFormValues): Partial<Record<ShopFormField, string>> {
  const errors: Partial<Record<ShopFormField, string>> = {}
  for (const field of Object.keys(EMPTY_SHOP_FORM) as ShopFormField[]) {
    const message = shopFormFieldError(field, values)
    if (message) errors[field] = message
  }
  return errors
}

/** 08 32 요청 본문. 이름·연락처·주소는 앞뒤 공백만 빼고(주소는 상세주소와 합침), 사업자등록번호는 입력한 그대로(정규화는 서버), 아이디·비밀번호는 그대로 */
export function shopCreateBody(values: ShopFormValues): ShopCreateRequest {
  return {
    name: values.name.trim(),
    phone: values.phone.trim(),
    brn: values.brn.trim(),
    shopAddress: joinShopAddress(values.shopAddress, values.shopAddressDetail ?? ''),
    owner: {
      loginId: values['owner.loginId'],
      name: values['owner.name'].trim(),
      temporaryPassword: values['owner.temporaryPassword'],
    },
  }
}

export interface ShopSubmitFailure {
  /** 칸 오류 (400 fieldErrors, 409 CONFLICT → fieldErrors에 brn이 있으면 사업자등록번호 칸(D-104), 없으면 아이디 칸) */
  fieldErrors: Partial<Record<ShopFormField, string>>
  /** 위쪽 공통 안내 — 칸 오류로만 끝나면 null */
  notice: ApiError | null
}

/** 32 실패 → 칸 오류·공통 안내. 입력값은 지우지 않는다(POL-121). 자동으로 다시 보내지 않는다(POL-125) */
export function shopSubmitFailure(error: ApiError): ShopSubmitFailure {
  if (error.code === 'CONFLICT') {
    const brn = brnTakenReason(error)
    return { fieldErrors: brn ? { brn } : { 'owner.loginId': LOGIN_ID_TAKEN }, notice: null }
  }
  if (error.code === 'INVALID_INPUT' && error.fieldErrors.length > 0) {
    const fieldErrors: Partial<Record<ShopFormField, string>> = {}
    for (const { field, reason } of error.fieldErrors as FieldError[]) {
      if (field in EMPTY_SHOP_FORM) fieldErrors[field as ShopFormField] = reason
    }
    // 화면이 모르는 칸의 오류면 공통 안내로도 보인다(사라지지 않게)
    const unknown = (error.fieldErrors as FieldError[]).some(({ field }) => !(field in EMPTY_SHOP_FORM))
    return { fieldErrors, notice: unknown ? error : null }
  }
  return { fieldErrors: {}, notice: error }
}

export type ShopAction = 'suspend' | 'resume' | 'resetOwnerPassword'
/** 관리 열 버튼: 수정(54 모달) + 확인 대화상자를 거치는 33·34·35 */
export type ShopRowAction = 'edit' | ShopAction

/**
 * 31 status로 정하는 버튼 (chagok-docs#301): 수정 → 정지(이용 중)/재개(정지) → 사장 비밀번호 재발급.
 * 수정·재발급은 상태와 관계없이(08 8.1 33·34, 정지 정비소도 54 가능)
 */
export function shopActions(status: ShopStatus): ShopRowAction[] {
  return ['edit', status === 'ACTIVE' ? 'suspend' : 'resume', 'resetOwnerPassword']
}

export const SHOP_EDIT_LABEL = '수정'

/** 관리 열 버튼 글자 */
export function shopActionLabel(action: ShopRowAction): string {
  return action === 'edit' ? SHOP_EDIT_LABEL : SHOP_ACTION_TEXT[action].label
}

// ---- 54 정비소 정보 수정 (chagok-docs#301, D-70 예외 chagok-docs#296) ----
// 칸·검사·문구는 개설(32)과 같은 shopFieldError를 쓴다. 요청은 네 칸 모두(필수), 정규화(하이픈 제거)는 서버가 한다.

/** 수정하는 칸 — 54 요청 필드 이름 그대로(서버 fieldErrors[].field와 같은 키) */
export const SHOP_INFO_FIELDS = ['name', 'phone', 'brn', 'shopAddress'] as const
export type ShopInfoField = (typeof SHOP_INFO_FIELDS)[number]
/** 네 칸 + 화면 전용 상세주소(저장할 때 주소에 합침) */
export type ShopInfoValues = Record<ShopInfoField, string> & { shopAddressDetail?: string }

/** 53 응답 → 칸 값. 저장된 주소는 도로명·상세를 나눌 수 없어 전부 주소 칸에 넣고 상세주소 칸은 비운다 */
export function shopInfoForm(info: ShopInfo): ShopInfoValues {
  return { name: info.name, phone: info.phone, brn: info.brn, shopAddress: info.shopAddress, shopAddressDetail: '' }
}

/** 네 칸 검사 (개설과 같은 규칙·문구, 주소는 상세주소와 합쳐 본다). 통과한 칸은 undefined */
export function validateShopInfo(values: ShopInfoValues): Partial<Record<ShopInfoField, string>> {
  return Object.fromEntries(
    SHOP_INFO_FIELDS.map((field) => [
      field,
      field === 'shopAddress' ? shopAddressError(values.shopAddress, values.shopAddressDetail ?? '') : shopFieldError(field, values[field]),
    ]),
  )
}

// 비교용: 사업자등록번호는 하이픈을 빼고 본다(서버가 하이픈을 뺀 숫자로 저장하므로 "123-45-67890"과 "1234567890"은 같은 값),
// 주소는 상세주소와 합친 값으로 본다(보낼 값과 같게)
function comparable(field: ShopInfoField, values: ShopInfoValues): string {
  if (field === 'brn') return values.brn.trim().replaceAll('-', '')
  if (field === 'shopAddress') return joinShopAddress(values.shopAddress, values.shopAddressDetail ?? '')
  return values[field].trim()
}

/** 53에서 읽은 값과 다른 칸이 있는가 — 없으면 [저장]을 잠근다 */
export function isShopInfoChanged(values: ShopInfoValues, info: ShopInfo): boolean {
  const original = shopInfoForm(info)
  return SHOP_INFO_FIELDS.some((field) => comparable(field, values) !== comparable(field, original))
}

/**
 * 54 요청 본문. 바뀐 칸이 없으면 null(보내지 않음). 네 칸 모두 보내고 앞뒤 공백만 뺀다(주소는 상세주소와 합침) — 사업자등록번호는 입력한 그대로(정규화는 서버).
 * version은 53에서 읽은 값(D-104) — 409 뒤 다시 불러온 info가 오면 그 version으로 바뀐다
 */
export function toShopInfoUpdate(values: ShopInfoValues, info: ShopInfo): ShopInfoUpdateRequest | null {
  if (!isShopInfoChanged(values, info)) return null
  return {
    name: values.name.trim(),
    phone: values.phone.trim(),
    brn: values.brn.trim(),
    shopAddress: joinShopAddress(values.shopAddress, values.shopAddressDetail ?? ''),
    version: info.version,
  }
}

/**
 * 409 CONFLICT가 사업자등록번호 중복인가(D-104, 08 0.2 — 32·54·68 모두 fieldErrors brn을 싣는다). 그렇다면 서버 문구, 아니면 null.
 * 32의 사장 아이디 중복 CONFLICT는 fieldErrors가 비어 있어 null이다.
 */
export function brnTakenReason(error: ApiError): string | null {
  if (error.status !== 409 || error.code !== 'CONFLICT') return null
  return error.fieldErrors.find((f) => f.field === 'brn')?.reason ?? null
}

/** 💡 수정 모달 문구 (09 S-10에 원문 없음 — chagok-docs#301 「09 S-10 한 줄」로 P1 종료 뒤 반영) */
export const SHOP_EDIT_TEXT = {
  title: '정비소 정보 수정',
  subtitle: '정비소 이름·연락처·사업자등록번호·주소를 고칩니다. 정비소 상태와 계정은 바뀌지 않습니다.',
  loadError: '정비소 정보를 불러오지 못했습니다.',
  /** V2 이전 정비소(brn·shopAddress가 "") — 네 칸 모두 필수라 함께 채워야 저장된다(chagok-frontend#175 PM 리뷰) */
  legacyNotice: '사업자등록번호·정비소 주소가 비어 있는 정비소입니다. 두 칸을 함께 입력해야 저장할 수 있습니다.',
  save: '저장',
  cancel: '취소',
  done: '정비소 정보를 수정했습니다.',
  discardTitle: '수정한 내용을 저장하지 않고 닫을까요?',
  discardBody: '입력한 내용은 저장되지 않습니다.',
  discardConfirm: '저장하지 않고 닫기',
  discardBack: '계속 수정',
  /** 54 409 CONCURRENT_MODIFICATION(D-104, 09 S-10) — 최신 값을 다시 불러오고 고친 칸은 그대로 둔다 */
  conflictTitle: '다른 곳에서 정비소 정보가 먼저 바뀌었습니다.',
  conflictBody: '최신 정보를 다시 불러왔습니다. 확인한 뒤 다시 저장해 주세요. 입력한 내용은 그대로 있습니다.',
  /** 53을 다시 부르는 중 */
  conflictLoading: '최신 정보를 다시 불러오는 중입니다.',
  /** 53 다시 부르기 실패(404 말고) — 최신 version이 없어 [저장]은 잠기고, 사람이 누르는 [다시 불러오기]만 */
  conflictReloadFailed: '최신 정보를 불러오지 못했습니다. [다시 불러오기]를 눌러 주세요. 입력한 내용은 그대로 있습니다.',
  conflictRetry: '다시 불러오기',
} as const

/** 💡 확인 대화상자·버튼 문구 (09 S-10에 확인 대화상자 여부가 없음 — S-09 재발급과 같게 확인을 둔다, #128 ❓) */
export const SHOP_ACTION_TEXT: Record<ShopAction, { label: string; title: string; description: string; confirmLabel: string; done: string }> = {
  suspend: {
    label: '정지',
    title: '이 정비소의 이용을 정지할까요?',
    // FE1-5: 05 POL-15·08 0.6 1b — 정지는 새 로그인과 이미 발급된 토큰(다음 요청부터 403 SHOP_SUSPENDED → 로그인 화면) 모두 막는다
    description: '사장·정비사 계정의 새 로그인과, 이미 로그인한 화면의 다음 요청이 모두 막힙니다(로그인 화면으로 이동). 데이터는 그대로 남고, 언제든 재개할 수 있습니다.',
    confirmLabel: '정지',
    done: '정비소 이용을 정지했습니다.',
  },
  resume: {
    label: '재개',
    title: '이 정비소의 이용을 재개할까요?',
    description: '사장·정비사 계정이 다시 로그인할 수 있습니다.',
    confirmLabel: '재개',
    done: '정비소 이용을 재개했습니다.',
  },
  resetOwnerPassword: {
    label: '사장 비밀번호 재발급',
    title: '사장 임시 비밀번호를 재발급할까요?',
    description: '기존 비밀번호는 볼 수 없고 새 임시 비밀번호로 바뀝니다. 사장은 다음 요청부터 비밀번호를 다시 바꿔야 합니다. 정비소 데이터는 그대로입니다.',
    confirmLabel: '재발급',
    done: '사장 임시 비밀번호를 재발급했습니다. 사장에게 별도의 안전한 채널로 전달해 주세요.',
  },
}

export interface ShopActionNotice {
  title: string
  /** undefined면 ErrorNotice가 서버 문구를 아래 줄에 보인다 */
  body?: string
  tone: 'warn' | 'error'
  /** 31 목록을 다시 불러올지 */
  reload: boolean
}

/** 33·34·35 실패 → 안내. 409·404는 목록을 다시 불러오고, 응답 없음은 처리 여부를 모르므로 다시 부르지 않는다 */
export function shopActionErrorNotice(code: string): ShopActionNotice {
  switch (code) {
    case 'INVALID_STATUS_TRANSITION':
      return { title: '정비소 상태가 이미 바뀌었습니다.', tone: 'warn', reload: true }
    case 'NOT_FOUND':
      return { title: '찾을 수 없는 정비소입니다.', tone: 'error', reload: true }
    case NETWORK_ERROR:
      return { title: '처리됐는지 확인하지 못했습니다.', body: '목록을 다시 불러와 상태를 확인한 뒤 필요하면 다시 시도해 주세요.', tone: 'error', reload: false }
    default:
      return { title: '처리하지 못했습니다.', tone: 'error', reload: false }
  }
}

// ── 59·60 외부 공공데이터 조회 (P1-보완 02-2, chagok-docs#317 issuecomment-7362567263) ──
// 참고 조회만 한다: 고른 주소는 칸 값이 될 뿐이고, 상태 조회 결과는 저장하지 않으며 개설(32)·수정(54)을 막지 않는다.
// 확인하지 못한 것(UNAVAILABLE)을 확인된 것처럼 보이지 않는다(#277 안전장치 7). 문구는 계약 댓글의 화면 표시 그대로.

/** 59 주소 검색 문구는 shared와 같고, S-10은 상세주소 칸이 따로 있어(FE#239) 안내 한 줄만 다르다 */
export const ADDRESS_SEARCH_TEXT = {
  ...SHARED_ADDRESS_SEARCH_TEXT,
  subtitle: '도로명주소를 고르면 정비소 주소 칸에 들어갑니다. 동·층·호수는 상세주소 칸에 입력해 주세요.',
} as const

export const BUSINESS_STATUS_TEXT = {
  check: '국세청 상태 확인',
  checking: '확인 중…',
  hint: '참고용입니다. 결과와 관계없이 저장할 수 있고, 결과는 저장하지 않습니다.',
  checkError: '상태를 확인하지 못했습니다.',
  stale: '번호를 바꿨습니다. 다시 확인해 주세요.',
} as const

/** 60 결과 줄의 성격 — ok(확인됨)·warn(휴업·폐업·미등록)·unknown(확인 못 함)·demo(시연용 예외) */
export type BusinessStatusTone = 'ok' | 'warn' | 'unknown' | 'demo'

/** "2026-12-03T10:15:00" → "2026.12.03 10:15" (시간대 변환 없이 글자만) */
function checkedAtText(checkedAt: string): string {
  const [date, time = ''] = checkedAt.split('T')
  return `${dateDotText(date)} ${time.slice(0, 5)}`.trim()
}

/** 60 응답 → 화면 한 줄. UNAVAILABLE은 ok가 아니다 */
export function businessStatusView(result: BusinessStatusResponse): { tone: BusinessStatusTone; text: string } {
  switch (result.status) {
    case 'ACTIVE':
      return { tone: 'ok', text: `영업 중(계속사업자) — 국세청 조회 ${checkedAtText(result.checkedAt)}` }
    case 'SUSPENDED':
      return { tone: 'warn', text: '휴업 상태입니다.' }
    case 'CLOSED':
      return { tone: 'warn', text: result.closedDate ? `폐업 상태입니다(폐업일 ${dateDotText(result.closedDate)}).` : '폐업 상태입니다.' }
    case 'NOT_REGISTERED':
      return { tone: 'warn', text: '국세청에 등록되지 않은 번호입니다.' }
    case 'DEMO_EXCEPTION':
      return { tone: 'demo', text: '국세청에 조회하지 않은 시연용 번호입니다.' }
    case 'UNAVAILABLE':
    default:
      return { tone: 'unknown', text: '확인하지 못했습니다. 직접 확인해 주세요.' }
  }
}

/** 확인한 번호와 지금 칸의 번호가 같은가(하이픈·앞뒤 공백 무시) — 다르면 결과를 지금 번호의 것으로 보이지 않는다 */
export function isSameBrn(input: string, checkedBrn: string): boolean {
  return input.trim().replaceAll('-', '') === checkedBrn
}
