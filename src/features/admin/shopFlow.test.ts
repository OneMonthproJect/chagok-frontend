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
  shopActionErrorNotice,
  shopActions,
  shopCreateBody,
  shopFieldError,
  shopFormErrors,
  shopSubmitFailure,
} from './shopFlow'

// S-10 검사·문구 (09 S-10, 08 8.1 32 공통 입력 규칙·brn·shopAddress, 08 33~35)
const VALID = {
  name: '새길카센터',
  phone: '02-0000-0003',
  brn: '123-45-67890',
  shopAddress: '서울시 새길구 새길로 1',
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

  it('32 실패: 409 CONFLICT는 아이디 칸, 400 fieldErrors는 그 칸, 그 밖은 공통 안내 (09 S-10)', () => {
    expect(shopSubmitFailure(new ApiError(409, 'CONFLICT', '이미 사용 중인 값입니다.'))).toEqual({
      fieldErrors: { 'owner.loginId': LOGIN_ID_TAKEN },
      notice: null,
    })
    const invalid = new ApiError(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'brn', reason: BRN_ERROR }])
    expect(shopSubmitFailure(invalid)).toEqual({ fieldErrors: { brn: BRN_ERROR }, notice: null })
    const unknown = new ApiError(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'other', reason: 'x' }])
    expect(shopSubmitFailure(unknown).notice).toBe(unknown)
    const server = new ApiError(500, 'INTERNAL_ERROR', '일시적인 오류')
    expect(shopSubmitFailure(server)).toEqual({ fieldErrors: {}, notice: server })
  })

  it('버튼은 31 status만 보고: 이용 중 → 정지, 정지 → 재개, 재발급은 늘', () => {
    expect(shopActions('ACTIVE')).toEqual(['suspend', 'resetOwnerPassword'])
    expect(shopActions('SUSPENDED')).toEqual(['resume', 'resetOwnerPassword'])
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
