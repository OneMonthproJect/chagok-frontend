// 개발용 Mock (CONVENTIONS 7장 「Mock」). 08 31~35·53·54·59·60의 사본이며 계약의 기준은 08(31·33·34는 chagok-docs#288, 53·54는 chagok-docs#301,
// 59·60은 chagok-docs#317 02-2)이다. 59·60은 외부 공공데이터를 흉내 내지 않고 차곡 서버 응답 모양만 낸다.
// 값은 07 7.1 시드 정비소(A 차곡카센터·B 바른카센터)와 08 예시의 가상 정비소 3(정지). 실제 사업자등록번호·주소·비밀번호 없음.
// 응답 함수는 상태를 쌓지 않는다: 개설해도 목록에 더하지 않고, 정지·재개해도 다시 조회하면 시드 상태로 돌아온다.
// 오류 문구는 서버 ErrorCode와 같다(chagok-backend global/error/ErrorCode). api.ts만 동적 import()로 부른다.

import type { FieldError, MockResponse } from '@/shared/api/client'
import { NEW_PASSWORD_ERROR } from '@/shared/lib/accountRules'
import { EMPTY_SHOP_FORM, SHOP_INFO_FIELDS, shopFieldError } from '../shopFlow'
import type { ShopFormField, ShopInfoValues } from '../shopFlow'
import type { OwnerPasswordResetRequest, ShopCreateRequest, ShopInfo, ShopInfoUpdateRequest, ShopSummary } from '../types'

/** 08 31 예시 (chagok-docs#288) — shopId 오름차순 */
const SHOPS: ShopSummary[] = [
  { shopId: 1, name: '차곡카센터', status: 'ACTIVE', createdAt: '2026-11-01T09:00:00' },
  { shopId: 2, name: '바른카센터', status: 'ACTIVE', createdAt: '2026-11-01T09:00:00' },
  { shopId: 3, name: '새길카센터', status: 'SUSPENDED', createdAt: '2026-11-24T10:00:00' },
]

/** 07 7.1 시드 계정 아이디 — 32 사장 아이디 중복(409 CONFLICT). 비교는 대소문자를 구분하지 않는다(08 0.1 D-72) */
const TAKEN_LOGIN_IDS = ['owner_a', 'mech_a', 'owner_b']
const NEXT_SHOP = { shopId: 4, ownerStaffId: 5 }

function ok(data: unknown): MockResponse {
  return { status: 200, body: { success: true, data, error: null } }
}

function error(status: number, code: string, message: string, fieldErrors: FieldError[] = []): MockResponse {
  return { status, body: { success: false, data: null, error: { code, message, fieldErrors, details: null } } }
}

const invalid = (fieldErrors: FieldError[]) => error(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', fieldErrors)
const notFound = () => error(404, 'NOT_FOUND', '찾을 수 없습니다.')
const transition = () => error(409, 'INVALID_STATUS_TRANSITION', '지금 상태에서는 할 수 없는 변경입니다.')
/** D-104 — 다른 정비소에 같은 사업자등록번호(08 0.2: 409 CONFLICT + fieldErrors brn) */
const brnTaken = () => error(409, 'CONFLICT', '이미 사용 중인 값입니다.', [{ field: 'brn', reason: '다른 정비소에 등록된 사업자등록번호입니다.' }])
const digits = (brn: string) => brn.trim().replaceAll('-', '')
/** 빈 값은 중복이 아니고(V2 이전 정비소), 자기 정비소(exceptShopId)는 빼고 본다 */
const brnUsedByOther = (brn: string, exceptShopId?: number) =>
  digits(brn) !== '' && SHOP_INFOS.some((shop) => shop.shopId !== exceptShopId && shop.brn === digits(brn))
const findShop = (shopId: number) => SHOPS.find((shop) => shop.shopId === shopId)

/** 08 31 */
export function mockListShops(): MockResponse {
  return ok(SHOPS)
}

/** 08 32 — 형식(400, 칸 오류를 모아서) → 사업자등록번호 중복(409 fieldErrors brn, D-104) → 아이디 중복(409, 정비소도 만들지 않음) → 성공 */
export function mockCreateShop(body: ShopCreateRequest): MockResponse {
  const values: Record<ShopFormField, string> = {
    name: body.name ?? '',
    phone: body.phone ?? '',
    brn: body.brn ?? '',
    shopAddress: body.shopAddress ?? '',
    'owner.loginId': body.owner?.loginId ?? '',
    'owner.name': body.owner?.name ?? '',
    'owner.temporaryPassword': body.owner?.temporaryPassword ?? '',
  }
  const fieldErrors: FieldError[] = []
  for (const field of Object.keys(EMPTY_SHOP_FORM) as ShopFormField[]) {
    const reason = shopFieldError(field, values[field])
    // 비밀번호 규칙 위반은 빈 값 포함 문구 하나(08 8.1, chagok-docs#288 PM 결정 — 서버 @PasswordRule)
    if (reason) fieldErrors.push({ field, reason: field === 'owner.temporaryPassword' ? NEW_PASSWORD_ERROR : reason })
  }
  if (fieldErrors.length > 0) return invalid(fieldErrors)
  // 정비소 3은 08 32 예시로 「만들어진」 정비소(53 예시)라 개설 비교에서 뺀다 — 상태를 쌓지 않는 Mock이 예시 개설을 막지 않게
  if (brnUsedByOther(values.brn, 3)) return brnTaken()
  if (TAKEN_LOGIN_IDS.includes(values['owner.loginId'].toLowerCase())) return error(409, 'CONFLICT', '이미 사용 중인 값입니다.')
  return ok(NEXT_SHOP)
}

/**
 * 53 정비소 정보 (chagok-docs#301). 1·2는 07 7.1 시드의 시연용 가짜 값, 3은 계약 예시(정지 정비소).
 * 수정(54)해도 쌓지 않으므로 다시 조회하면 이 값으로 돌아온다.
 */
const SHOP_INFOS: ShopInfo[] = [
  { shopId: 1, name: '차곡카센터', phone: '02-0000-0001', brn: '0000000001', shopAddress: '서울특별시 시연구 차곡로 1 (시연용)', version: 0 },
  { shopId: 2, name: '바른카센터', phone: '02-0000-0002', brn: '0000000002', shopAddress: '서울특별시 시연구 바른로 2 (시연용)', version: 0 },
  { shopId: 3, name: '새길카센터', phone: '02-0000-0003', brn: '1234567890', shopAddress: '서울시 새길구 새길로 1', version: 0 },
]

/** 53 — 없는 정비소 404 */
export function mockGetShopInfo(shopId: number): MockResponse {
  const info = SHOP_INFOS.find((shop) => shop.shopId === shopId)
  return info ? ok(info) : notFound()
}

/**
 * 54 — 형식(400, 칸 오류를 모아서, version 포함) → 없는 정비소(404) → version 다름(409 CONCURRENT_MODIFICATION) → 다른 정비소 사업자등록번호
 * (409 CONFLICT fieldErrors brn, 자기 번호 유지는 통과) → 바뀐 뒤 값(사업자등록번호는 하이픈을 뺀 숫자, 공백은 뺀 값, version +1). D-104
 */
export function mockUpdateShopInfo(shopId: number, body: ShopInfoUpdateRequest): MockResponse {
  const values: ShopInfoValues = { name: body.name ?? '', phone: body.phone ?? '', brn: body.brn ?? '', shopAddress: body.shopAddress ?? '' }
  const fieldErrors: FieldError[] = []
  for (const field of SHOP_INFO_FIELDS) {
    const reason = shopFieldError(field, values[field])
    if (reason) fieldErrors.push({ field, reason })
  }
  // 빠졌으면 칸 오류, 숫자가 아닌 값은 본문을 읽을 수 없는 400(fieldErrors 빈 배열, 08 0.2)
  if (body.version === undefined || body.version === null) fieldErrors.push({ field: 'version', reason: '필수 입력입니다.' })
  else if (typeof body.version !== 'number') return invalid([])
  if (fieldErrors.length > 0) return invalid(fieldErrors)
  const info = SHOP_INFOS.find((shop) => shop.shopId === shopId)
  if (!info) return notFound()
  if (body.version !== info.version) return error(409, 'CONCURRENT_MODIFICATION', '다른 직원이 먼저 수정했습니다. 최신 내용을 다시 불러와 주세요.')
  if (digits(values.brn) !== info.brn && brnUsedByOther(values.brn, shopId)) return brnTaken()
  const next = { shopId, name: values.name.trim(), phone: values.phone.trim(), brn: digits(values.brn), shopAddress: values.shopAddress.trim() }
  const changed = next.name !== info.name || next.phone !== info.phone || next.brn !== info.brn || next.shopAddress !== info.shopAddress
  return ok({ ...next, version: changed ? info.version + 1 : info.version })
}

/** 08 33 — 이미 정지면 409 */
export function mockSuspendShop(shopId: number): MockResponse {
  const shop = findShop(shopId)
  if (!shop) return notFound()
  return shop.status === 'ACTIVE' ? ok({ shopId, status: 'SUSPENDED' }) : transition()
}

/** 08 34 — 이미 이용 중이면 409 */
export function mockResumeShop(shopId: number): MockResponse {
  const shop = findShop(shopId)
  if (!shop) return notFound()
  return shop.status === 'SUSPENDED' ? ok({ shopId, status: 'ACTIVE' }) : transition()
}

/**
 * 59 주소 검색 (chagok-docs#317 02-2 D) — 가짜 주소(「시연구」, 실제 주소 아님) 23건을 10건씩.
 * 화면 확인용 검색어: 「점검」이 들어가면 UNAVAILABLE(외부 장애·키 없음), 「%」가 들어가면 외부가 검색어를 거부한 400, 「없음」이면 0건.
 */
const MOCK_ADDRESSES = Array.from({ length: 23 }, (_, i) => ({
  roadAddress: `서울특별시 시연구 차곡로 ${i + 1}`,
  jibunAddress: `서울특별시 시연구 차곡동 ${100 + i}`,
  zipCode: String(10000 + i).padStart(5, '0'),
}))

export function mockSearchAddress(keyword: string, page: number): MockResponse {
  const trimmed = keyword.trim()
  if (trimmed.length < 2) return invalid([{ field: 'keyword', reason: '2자 이상 입력해 주세요.' }])
  if (trimmed.length > 80) return invalid([{ field: 'keyword', reason: '80자 이하로 입력해 주세요.' }])
  if (page < 0) return invalid([{ field: 'page', reason: '0 이상이어야 합니다.' }])
  if (trimmed.includes('%')) return invalid([{ field: 'keyword', reason: '검색어를 바꿔 입력해 주세요.' }])
  const size = 10
  if (trimmed.includes('점검')) return ok({ status: 'UNAVAILABLE', items: [], page, size, totalElements: 0, totalPages: 0 })
  const all = trimmed.includes('없음') ? [] : MOCK_ADDRESSES
  return ok({
    status: 'OK',
    items: all.slice(page * size, page * size + size),
    page,
    size,
    totalElements: all.length,
    totalPages: Math.ceil(all.length / size),
  })
}

/**
 * 60 사업자 상태조회 (chagok-docs#317 02-2 E) — 6종을 모두 볼 수 있게 가짜 번호마다 정한다(실제 사업자 번호 아님).
 * 0000000001·0000000002 = 07 7.1 시드(서버는 demo 프로필에서만 시연용 예외), 그 밖의 번호는 키 없음과 같은 UNAVAILABLE.
 */
const MOCK_BUSINESS_STATUS: Record<string, { status: string; closedDate: string | null }> = {
  '0000000001': { status: 'DEMO_EXCEPTION', closedDate: null },
  '0000000002': { status: 'DEMO_EXCEPTION', closedDate: null },
  '1234567890': { status: 'ACTIVE', closedDate: null },
  '1111111111': { status: 'SUSPENDED', closedDate: null },
  '2222222222': { status: 'CLOSED', closedDate: '2025-01-31' },
  '3333333333': { status: 'NOT_REGISTERED', closedDate: null },
}

export function mockCheckBusinessStatus(body: { brn: string }): MockResponse {
  const value = body.brn ?? ''
  const reason = shopFieldError('brn', value)
  if (reason) return invalid([{ field: 'brn', reason }])
  const brn = value.trim().replaceAll('-', '')
  const found = MOCK_BUSINESS_STATUS[brn] ?? { status: 'UNAVAILABLE', closedDate: null }
  return ok({ brn, ...found, checkedAt: '2026-12-03T10:15:00' })
}

/** 08 35 — 비밀번호 규칙(400) → 없는 정비소(404) → data null. 정비소 상태와 관계없다 */
export function mockResetOwnerPassword(shopId: number, body: OwnerPasswordResetRequest): MockResponse {
  // 서버(@PasswordRule)는 빈 문자열도 규칙 위반 한 가지로 답한다 — 문구는 09 S-01과 같은 하나(chagok-docs#288 PM 결정)
  const password = body.temporaryPassword ?? ''
  if (shopFieldError('owner.temporaryPassword', password)) return invalid([{ field: 'temporaryPassword', reason: NEW_PASSWORD_ERROR }])
  return findShop(shopId) ? ok(null) : notFound()
}
