import { describe, expect, it } from 'vitest'
import { ApiError, NETWORK_ERROR } from '@/shared/api/client'
import {
  ADDRESS_MAX_ERROR,
  BRN_ERROR,
  EMPTY_SHOP_FORM,
  LOGIN_ID_ERROR,
  LOGIN_ID_TAKEN,
  PHONE_LENGTH_ERROR,
  PHONE_PATTERN_ERROR,
  REQUIRED,
  SHOP_SORT_OPTIONS,
  errorFieldOf,
  filterShops,
  hasShopNamed,
  isShopInfoChanged,
  joinShopAddress,
  shopAddressError,
  shopStatusCounts,
  shopActionErrorNotice,
  shopActionLabel,
  shopActions,
  shopCreateBody,
  shopFieldError,
  shopFormErrors,
  shopInfoForm,
  shopSubmitFailure,
  toShopInfoUpdate,
  validateShopInfo,
} from './shopFlow'
import type { ShopInfo } from './types'

// S-10 검사·문구 (09 S-10, 08 8.1 32 공통 입력 규칙·brn·shopAddress, 08 33~35)
const VALID = {
  name: '새길카센터',
  phone: '02-0000-0003',
  brn: '123-45-67890',
  shopAddress: '서울시 새길구 새길로 1',
  shopAddressDetail: '',
  'owner.loginId': 'owner_new01',
  'owner.name': '정사장',
  'owner.temporaryPassword': 'Temp1234!',
}

describe('shopFlow', () => {
  it('사업자등록번호: 빈 값은 필수 문구 하나, 하이픈을 뺀 숫자 10자리만 통과, 그 밖은 08 8.1 32 문구 (체크섬 없음)', () => {
    expect(shopFieldError('brn', '   ')).toBe(REQUIRED)
    expect(shopFieldError('brn', '123-45-67890')).toBeUndefined()
    expect(shopFieldError('brn', ' 1234567890 ')).toBeUndefined()
    expect(shopFieldError('brn', '123456789')).toBe(BRN_ERROR)
    expect(shopFieldError('brn', '12345678901')).toBe(BRN_ERROR)
    expect(shopFieldError('brn', '123 45 67890')).toBe(BRN_ERROR)
    expect(shopFieldError('brn', '123-45-6789a')).toBe(BRN_ERROR)
  })

  it('정비소 주소: 앞뒤 공백을 뺀 1~200자', () => {
    expect(shopFieldError('shopAddress', ' ')).toBe(REQUIRED)
    expect(shopFieldError('shopAddress', ` ${'가'.repeat(200)} `)).toBeUndefined()
    expect(shopFieldError('shopAddress', '가'.repeat(201))).toBe(ADDRESS_MAX_ERROR)
  })

  it('사장 아이디·임시 비밀번호는 08 8.1 공통 입력 규칙(shared/lib/accountRules)', () => {
    expect(shopFieldError('owner.loginId', 'owner_new01')).toBeUndefined()
    for (const bad of ['Owner_new', '1owner', 'own', 'owner-new', ' owner_new01']) expect(shopFieldError('owner.loginId', bad)).toBe(LOGIN_ID_ERROR)
    expect(shopFieldError('owner.temporaryPassword', 'Temp1234!')).toBeUndefined()
    expect(shopFieldError('owner.temporaryPassword', 'temp1234')).not.toBeUndefined()
  })

  it('빈 폼은 일곱 칸 모두 필수 문구, 맞는 값이면 오류 없음', () => {
    expect(Object.values(shopFormErrors(EMPTY_SHOP_FORM))).toEqual(Array(7).fill(REQUIRED))
    expect(shopFormErrors(VALID)).toEqual({})
  })

  it('32 요청: 08 8.1 모양, 사업자등록번호는 입력 그대로(정규화는 서버), 아이디·비밀번호는 자르지 않음', () => {
    expect(shopCreateBody({ ...VALID, name: ' 새길카센터 ' })).toEqual({
      name: '새길카센터',
      phone: '02-0000-0003',
      brn: '123-45-67890',
      shopAddress: '서울시 새길구 새길로 1',
      owner: { loginId: 'owner_new01', name: '정사장', temporaryPassword: 'Temp1234!' },
    })
  })

  it('32 실패: 409 CONFLICT는 fieldErrors brn이면 사업자등록번호 칸(D-104), 아니면 아이디 칸, 400 fieldErrors는 그 칸, 그 밖은 공통 안내 (09 S-10)', () => {
    expect(shopSubmitFailure(new ApiError(409, 'CONFLICT', '이미 사용 중인 값입니다.'))).toEqual({
      fieldErrors: { 'owner.loginId': LOGIN_ID_TAKEN },
      notice: null,
    })
    const brnTaken = new ApiError(409, 'CONFLICT', '이미 사용 중인 값입니다.', [{ field: 'brn', reason: '다른 정비소에 등록된 사업자등록번호입니다.' }])
    expect(shopSubmitFailure(brnTaken)).toEqual({ fieldErrors: { brn: '다른 정비소에 등록된 사업자등록번호입니다.' }, notice: null })
    const invalid = new ApiError(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'brn', reason: BRN_ERROR }])
    expect(shopSubmitFailure(invalid)).toEqual({ fieldErrors: { brn: BRN_ERROR }, notice: null })
    const unknown = new ApiError(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'other', reason: 'x' }])
    expect(shopSubmitFailure(unknown).notice).toBe(unknown)
    const server = new ApiError(500, 'INTERNAL_ERROR', '일시적인 오류')
    expect(shopSubmitFailure(server)).toEqual({ fieldErrors: {}, notice: server })
  })

  it('버튼은 31 status만 보고 수정 → 정지(이용 중)/재개(정지) → 재발급 순서, 수정·재발급은 늘 (chagok-docs#301)', () => {
    expect(shopActions('ACTIVE')).toEqual(['edit', 'suspend', 'resetOwnerPassword'])
    expect(shopActions('SUSPENDED')).toEqual(['edit', 'resume', 'resetOwnerPassword'])
    expect(shopActions('ACTIVE').map(shopActionLabel)).toEqual(['수정', '정지', '사장 비밀번호 재발급'])
  })

  describe('54 정보 수정 (chagok-docs#301)', () => {
    const INFO: ShopInfo = { shopId: 3, name: '새길카센터', phone: '02-0000-0003', brn: '1234567890', shopAddress: '서울시 새길구 새길로 1', version: 2 }

    it('53 값으로 칸을 채우고, 검사·문구는 개설과 같다', () => {
      const form = shopInfoForm(INFO)
      expect(form).toEqual({ name: '새길카센터', phone: '02-0000-0003', brn: '1234567890', shopAddress: '서울시 새길구 새길로 1', shopAddressDetail: '' })
      expect(Object.values(validateShopInfo(form)).filter(Boolean)).toEqual([])
      expect(validateShopInfo({ ...form, brn: '123', shopAddress: ' ', name: '' })).toEqual({
        name: REQUIRED,
        phone: undefined,
        brn: BRN_ERROR,
        shopAddress: REQUIRED,
      })
      expect(validateShopInfo({ ...form, phone: '02-abc' }).phone).toBe(shopFieldError('phone', '02-abc'))
    })

    it('바뀐 칸이 없으면 null(보내지 않음) — 앞뒤 공백·사업자등록번호 하이픈만 다른 것은 바뀐 것이 아니다', () => {
      const form = shopInfoForm(INFO)
      expect(isShopInfoChanged(form, INFO)).toBe(false)
      expect(toShopInfoUpdate(form, INFO)).toBeNull()
      expect(toShopInfoUpdate({ ...form, name: ' 새길카센터 ', brn: '123-45-67890' }, INFO)).toBeNull()
    })

    it('54 본문에 53의 version을 그대로 싣는다 (D-104)', () => {
      expect(toShopInfoUpdate({ ...shopInfoForm(INFO), name: '새길모터스' }, INFO)).toEqual({
        name: '새길모터스', phone: '02-0000-0003', brn: '1234567890', shopAddress: '서울시 새길구 새길로 1', version: 2,
      })
    })

    it('하나라도 바뀌면 네 칸 모두 보낸다(앞뒤 공백만 빼고 사업자등록번호는 입력 그대로)', () => {
      const form = { ...shopInfoForm(INFO), phone: ' 02-0000-0033 ', brn: '123-45-67890' }
      expect(isShopInfoChanged(form, INFO)).toBe(true)
      expect(toShopInfoUpdate(form, INFO)).toEqual({
        name: '새길카센터',
        phone: '02-0000-0033',
        brn: '123-45-67890',
        shopAddress: '서울시 새길구 새길로 1',
        version: 2,
      })
    })

    it('V2 이전 정비소(빈 brn·주소): 불러온 그대로는 바뀐 것이 없고, 채우면 보낼 수 있다', () => {
      const legacy: ShopInfo = { ...INFO, brn: '', shopAddress: '' }
      const form = shopInfoForm(legacy)
      expect(isShopInfoChanged(form, legacy)).toBe(false)
      expect(validateShopInfo(form).brn).toBe(REQUIRED)
      const filled = { ...form, brn: '1234567890', shopAddress: '서울시 새길구 새길로 1' }
      expect(Object.values(validateShopInfo(filled)).filter(Boolean)).toEqual([])
      expect(toShopInfoUpdate(filled, legacy)).not.toBeNull()
    })
  })

  describe('상세주소 (화면 전용, #187 2026-12-04) — 저장은 shopAddress 한 칸', () => {
    it('합치기: 앞뒤 공백을 빼고 공백 하나로 잇고, 상세주소가 비면 주소만', () => {
      expect(joinShopAddress(' 서울특별시 강남구 테헤란로 428 ', ' 3층 302호 ')).toBe('서울특별시 강남구 테헤란로 428 3층 302호')
      expect(joinShopAddress('서울특별시 강남구 테헤란로 428', '  ')).toBe('서울특별시 강남구 테헤란로 428')
      expect(joinShopAddress(' ', '')).toBe('')
    })

    it('검사: 주소는 필수(상세주소만 있어도 필수 문구), 200자는 합친 값 기준', () => {
      expect(shopAddressError(' ', '3층')).toBe(REQUIRED)
      expect(shopAddressError('가'.repeat(100), '나'.repeat(99))).toBeUndefined() // 100 + 공백 + 99 = 200
      expect(shopAddressError('가'.repeat(100), '나'.repeat(100))).toBe(ADDRESS_MAX_ERROR)
      expect(shopFormErrors({ ...VALID, shopAddress: '가'.repeat(150), shopAddressDetail: '나'.repeat(60) })).toEqual({ shopAddress: ADDRESS_MAX_ERROR })
      expect(errorFieldOf('shopAddressDetail')).toBe('shopAddress')
      expect(errorFieldOf('brn')).toBe('brn')
    })

    it('32 요청: 주소 + 상세주소를 합쳐 shopAddress 하나로 보내고 shopAddressDetail은 보내지 않는다', () => {
      const body = shopCreateBody({ ...VALID, shopAddress: '서울특별시 강남구 테헤란로 428', shopAddressDetail: ' 3층 ' })
      expect(body.shopAddress).toBe('서울특별시 강남구 테헤란로 428 3층')
      expect(body).not.toHaveProperty('shopAddressDetail')
    })

    it('54: 상세주소만 채워도 바뀐 것이고 합쳐 보낸다, 합친 값이 원래 주소와 같으면 바뀐 것이 아니다', () => {
      const INFO: ShopInfo = { shopId: 3, name: '새길카센터', phone: '02-0000-0003', brn: '1234567890', shopAddress: '서울시 새길구 새길로 1', version: 0 }
      const form = shopInfoForm(INFO)
      expect(toShopInfoUpdate({ ...form, shopAddressDetail: '2층' }, INFO)?.shopAddress).toBe('서울시 새길구 새길로 1 2층')
      expect(isShopInfoChanged({ ...form, shopAddress: '서울시 새길구', shopAddressDetail: '새길로 1' }, INFO)).toBe(false)
      expect(validateShopInfo({ ...form, shopAddressDetail: '가'.repeat(200) }).shopAddress).toBe(ADDRESS_MAX_ERROR)
    })
  })

  describe('31 목록 분류·검색·정렬 (#187 2026-12-04)', () => {
    const LIST = [
      { shopId: 1, name: '차곡카센터', status: 'ACTIVE' as const, createdAt: '2026-11-01T09:00:00' },
      { shopId: 2, name: '바른카센터', status: 'ACTIVE' as const, createdAt: '2026-11-01T09:00:00' },
      { shopId: 3, name: '새길 카센터', status: 'SUSPENDED' as const, createdAt: '2026-11-24T10:00:00' },
      { shopId: 4, name: 'ABC모터스', status: 'ACTIVE' as const, createdAt: '2026-11-20T10:00:00' },
    ]
    const ids = (rows: { shopId: number }[]) => rows.map((r) => r.shopId)

    it('개수는 상태 값 그대로 센다', () => {
      expect(shopStatusCounts(LIST)).toEqual({ ALL: 4, ACTIVE: 3, SUSPENDED: 1 })
    })

    it('정렬: 최근 개설순(기본, 같은 시각은 큰 id 먼저) · 오래된 개설순(같은 시각은 작은 id 먼저) · 이름순(한국어 순서)', () => {
      expect(SHOP_SORT_OPTIONS[0].value).toBe('createdDesc')
      expect(ids(filterShops(LIST, { status: 'ALL', query: '', sort: 'createdDesc' }))).toEqual([3, 4, 2, 1])
      expect(ids(filterShops(LIST, { status: 'ALL', query: '', sort: 'createdAsc' }))).toEqual([1, 2, 4, 3])
      expect(ids(filterShops(LIST, { status: 'ALL', query: '', sort: 'name' }))).toEqual([2, 3, 1, 4]) // 한국어 순서: 한글(가나다) 다음 영문
    })

    it('분류·검색: 상태로 고르고, 이름 일부(대소문자·띄어쓰기 무시)로 찾는다. 원래 배열은 바꾸지 않는다', () => {
      const before = ids(LIST)
      expect(ids(filterShops(LIST, { status: 'SUSPENDED', query: '', sort: 'createdDesc' }))).toEqual([3])
      expect(ids(filterShops(LIST, { status: 'ALL', query: '새길카', sort: 'createdDesc' }))).toEqual([3])
      expect(ids(filterShops(LIST, { status: 'ALL', query: ' abc ', sort: 'createdDesc' }))).toEqual([4])
      expect(ids(filterShops(LIST, { status: 'SUSPENDED', query: '차곡', sort: 'createdDesc' }))).toEqual([])
      expect(ids(LIST)).toEqual(before)
    })
  })

  it('33~35 실패: 409·404는 목록 다시 불러오기, 응답 없음은 다시 부르지 않음 (POL-125)', () => {
    expect(shopActionErrorNotice('INVALID_STATUS_TRANSITION').reload).toBe(true)
    expect(shopActionErrorNotice('NOT_FOUND').reload).toBe(true)
    expect(shopActionErrorNotice(NETWORK_ERROR)).toMatchObject({ reload: false, tone: 'error' })
  })

  it('정비소 연락처: 06 고객 연락처와 같은 형식·문구 (chagok-docs#288 ⑤)', () => {
    expect(shopFieldError('phone', '02-0000-0003')).toBeUndefined()
    expect(shopFieldError('phone', '02)0000')).toBe(PHONE_PATTERN_ERROR)
    expect(shopFieldError('phone', '02-000')).toBe(PHONE_LENGTH_ERROR)
    expect(shopFieldError('owner.name', '가'.repeat(51))).not.toBeUndefined()
  })
})

describe('32 응답 없음 뒤 31로 같은 이름 확인 (#187, POL-125)', () => {
  const shops = [{ name: '차곡카센터' }, { name: '새길카센터' }]
  it('앞뒤 공백을 뺀 이름이 같으면 있음, 중간 공백·다른 이름은 없음', () => {
    expect(hasShopNamed(shops, ' 새길카센터 ')).toBe(true)
    expect(hasShopNamed(shops, '새길 카센터')).toBe(false)
    expect(hasShopNamed([], '새길카센터')).toBe(false)
  })
})
