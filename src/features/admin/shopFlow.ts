// S-10 정비소 관리(09 S-10, 04 F-ADM-01·02, 08 31~35, 53·54 chagok-docs#301)의 문구·검사·오류 안내. 화면 없이 테스트하도록 순수 함수로 둔다.
// - 아이디·임시 비밀번호 규칙은 shared/lib/accountRules 한 곳(08 8.1 공통 입력 규칙, S-01·S-09와 같음).
// - 사업자등록번호·정비소 주소 검사·문구는 08 8.1 32·09 S-10 원문 그대로. 정규화(하이픈 제거)는 서버가 한다 — 화면은 입력한 그대로 보낸다.
// - 이름·연락처 규칙과 owner 칸 오류 경로(owner.loginId 등)는 chagok-docs#288(PM 채택)대로. 날짜 표시는 shared/lib/date dateDotText.
// - 상태는 서버 값(31 status) 그대로 보인다. 정지·재개 버튼은 그 값만 보고 정하고, 같은 상태 409는 서버가 판정한다.
// 💡 표시한 문구는 09에 원문이 없어 04·08 내용으로 만든 제안값이다(chagok-frontend#128 PR 본문 목록, PM 확인 요청).

import { NETWORK_ERROR } from '@/shared/api/client'
import type { ApiError, FieldError } from '@/shared/api/client'
import { NEW_PASSWORD_ERROR, NEW_PASSWORD_HINT, isValidNewLoginId, isValidNewPassword } from '@/shared/lib/accountRules'
import type { ShopCreateRequest, ShopInfo, ShopInfoUpdateRequest, ShopStatus } from './types'

export const REQUIRED = '필수 입력입니다.'
/** 08 8.1 32 brn 문구 (09 S-10 원문) */
export const BRN_ERROR = '사업자등록번호는 숫자 10자리로 입력해 주세요.'
/** 08 8.1 32 shopAddress 문구 (09 S-10 원문) */
export const ADDRESS_MAX_ERROR = '200자 이하로 입력해 주세요.'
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

/** 개설 폼 칸 (08 32 요청 필드 경로 그대로 — 서버 fieldErrors[].field와 같은 키) */
export type ShopFormField = 'name' | 'phone' | 'brn' | 'shopAddress' | 'owner.loginId' | 'owner.name' | 'owner.temporaryPassword'
export type ShopFormValues = Record<ShopFormField, string>

export const EMPTY_SHOP_FORM: ShopFormValues = {
  name: '',
  phone: '',
  brn: '',
  shopAddress: '',
  'owner.loginId': '',
  'owner.name': '',
  'owner.temporaryPassword': '',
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
    case 'shopAddress': // 08 8.1 32: 앞뒤 공백을 뺀 뒤 1~200자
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
  for (const field of Object.keys(values) as ShopFormField[]) {
    const message = shopFieldError(field, values[field])
    if (message) errors[field] = message
  }
  return errors
}

/** 08 32 요청 본문. 이름·연락처·주소는 앞뒤 공백만 빼고, 사업자등록번호는 입력한 그대로(정규화는 서버), 아이디·비밀번호는 그대로 */
export function shopCreateBody(values: ShopFormValues): ShopCreateRequest {
  return {
    name: values.name.trim(),
    phone: values.phone.trim(),
    brn: values.brn.trim(),
    shopAddress: values.shopAddress.trim(),
    owner: {
      loginId: values['owner.loginId'],
      name: values['owner.name'].trim(),
      temporaryPassword: values['owner.temporaryPassword'],
    },
  }
}

export interface ShopSubmitFailure {
  /** 칸 오류 (400 fieldErrors, 409 CONFLICT → 아이디 칸) */
  fieldErrors: Partial<Record<ShopFormField, string>>
  /** 위쪽 공통 안내 — 칸 오류로만 끝나면 null */
  notice: ApiError | null
}

/** 32 실패 → 칸 오류·공통 안내. 입력값은 지우지 않는다(POL-121). 자동으로 다시 보내지 않는다(POL-125) */
export function shopSubmitFailure(error: ApiError): ShopSubmitFailure {
  if (error.code === 'CONFLICT') return { fieldErrors: { 'owner.loginId': LOGIN_ID_TAKEN }, notice: null }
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
export type ShopInfoValues = Record<ShopInfoField, string>

/** 53 응답 → 칸 값 */
export function shopInfoForm(info: ShopInfo): ShopInfoValues {
  return { name: info.name, phone: info.phone, brn: info.brn, shopAddress: info.shopAddress }
}

/** 네 칸 검사 (개설과 같은 규칙·문구). 통과한 칸은 undefined */
export function validateShopInfo(values: ShopInfoValues): Partial<Record<ShopInfoField, string>> {
  return Object.fromEntries(SHOP_INFO_FIELDS.map((field) => [field, shopFieldError(field, values[field])]))
}

// 비교용: 사업자등록번호는 하이픈을 빼고 본다(서버가 하이픈을 뺀 숫자로 저장하므로 "123-45-67890"과 "1234567890"은 같은 값)
const comparable = (field: ShopInfoField, value: string) => (field === 'brn' ? value.trim().replaceAll('-', '') : value.trim())

/** 53에서 읽은 값과 다른 칸이 있는가 — 없으면 [저장]을 잠근다 */
export function isShopInfoChanged(values: ShopInfoValues, info: ShopInfo): boolean {
  const original = shopInfoForm(info)
  return SHOP_INFO_FIELDS.some((field) => comparable(field, values[field]) !== comparable(field, original[field]))
}

/** 54 요청 본문. 바뀐 칸이 없으면 null(보내지 않음). 네 칸 모두 보내고 앞뒤 공백만 뺀다 — 사업자등록번호는 입력한 그대로(정규화는 서버) */
export function toShopInfoUpdate(values: ShopInfoValues, info: ShopInfo): ShopInfoUpdateRequest | null {
  if (!isShopInfoChanged(values, info)) return null
  return { name: values.name.trim(), phone: values.phone.trim(), brn: values.brn.trim(), shopAddress: values.shopAddress.trim() }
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
} as const

/** 💡 확인 대화상자·버튼 문구 (09 S-10에 확인 대화상자 여부가 없음 — S-09 재발급과 같게 확인을 둔다, #128 ❓) */
export const SHOP_ACTION_TEXT: Record<ShopAction, { label: string; title: string; description: string; confirmLabel: string; done: string }> = {
  suspend: {
    label: '정지',
    title: '이 정비소의 이용을 정지할까요?',
    description: '사장·정비사 계정의 새 로그인이 막힙니다. 데이터는 그대로 남고, 이미 로그인한 화면은 바로 끊기지 않습니다. 언제든 재개할 수 있습니다.',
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
