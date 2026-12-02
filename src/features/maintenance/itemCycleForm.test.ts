import { describe, expect, it } from 'vitest'
import {
  CYCLE_TOO_LARGE, CYCLE_VALUE_ERROR, EMPTY_NEW_ITEM, cycleFieldError, draftOf, itemCreateBody, itemUpdateBody, newItemFieldError, parseCycle,
} from './itemCycleForm'

// S-09 항목 기준표 (04 F-ITEM-01, 08 27, 07 3.6 「0보다 큼」, chagok-frontend#115)
const OIL = { itemId: 1, code: 'ENGINE_OIL' as const, name: '엔진오일', cycleMonths: 6, cycleKm: 10000, active: true, sortOrder: 1 }

describe('parseCycle', () => {
  it.each([
    ['6', 6],
    [' 12 ', 12],
    ['10,000', 10000],
  ])('%s → %s', (input, expected) => {
    expect(parseCycle(input)).toBe(expected)
  })

  it.each(['', '0', '-1', '1.5', 'abc', '６'])('%s → null (0보다 큰 정수만)', (input) => {
    expect(parseCycle(input)).toBeNull()
  })
})

describe('itemUpdateBody', () => {
  it('바뀐 필드만 보낸다', () => {
    expect(itemUpdateBody(OIL, { ...draftOf(OIL), cycleMonths: '12' })).toEqual({ cycleMonths: 12 })
    expect(itemUpdateBody(OIL, { ...draftOf(OIL), active: false })).toEqual({ active: false })
    expect(itemUpdateBody(OIL, { active: false, cycleMonths: '3', cycleKm: '5,000' })).toEqual({ active: false, cycleMonths: 3, cycleKm: 5000 })
  })

  it('바뀐 것이 없거나(쉼표만 다른 값 포함) 칸이 틀리면 null', () => {
    expect(itemUpdateBody(OIL, draftOf(OIL))).toBeNull()
    expect(itemUpdateBody(OIL, { ...draftOf(OIL), cycleKm: '10,000' })).toBeNull()
    expect(itemUpdateBody(OIL, { ...draftOf(OIL), cycleMonths: '0' })).toBeNull()
    expect(itemUpdateBody(OIL, { ...draftOf(OIL), cycleKm: '' })).toBeNull()
  })
})

describe('cycleFieldError', () => {
  it('0·빈 칸·소수는 문구, 맞으면 없음', () => {
    expect(cycleFieldError('cycleMonths', { ...draftOf(OIL), cycleMonths: '0' })).toBe(CYCLE_VALUE_ERROR)
    expect(cycleFieldError('cycleKm', { ...draftOf(OIL), cycleKm: '' })).toBe(CYCLE_VALUE_ERROR)
    expect(cycleFieldError('cycleKm', draftOf(OIL))).toBeUndefined()
  })
})

describe('상한 (백엔드 27: 개월 SMALLINT 32767, km INT)', () => {
  it('개월 32767까지, 넘으면 문구와 저장 불가', () => {
    expect(cycleFieldError('cycleMonths', { ...draftOf(OIL), cycleMonths: '32767' })).toBeUndefined()
    expect(cycleFieldError('cycleMonths', { ...draftOf(OIL), cycleMonths: '32768' })).toBe(CYCLE_TOO_LARGE(32767))
    expect(itemUpdateBody(OIL, { ...draftOf(OIL), cycleMonths: '32768' })).toBeNull()
  })

  it('km 2147483647까지', () => {
    expect(itemUpdateBody(OIL, { ...draftOf(OIL), cycleKm: '2147483647' })).toEqual({ cycleKm: 2147483647 })
    expect(cycleFieldError('cycleKm', { ...draftOf(OIL), cycleKm: '2147483648' })).toBe(CYCLE_TOO_LARGE(2147483647))
  })
})

describe('56 새 항목 추가 (P1-보완 03-4)', () => {
  it('이름은 앞뒤 공백을 지운 뒤 1~30자, 개월·km 문구는 56 서버 문구와 같다(계약 #317, contract-checker 지적)', () => {
    expect(newItemFieldError('name', { ...EMPTY_NEW_ITEM, name: '   ' })).toBe('필수 입력입니다.')
    expect(newItemFieldError('name', { ...EMPTY_NEW_ITEM, name: ` ${'가'.repeat(30)} ` })).toBeUndefined()
    expect(newItemFieldError('name', { ...EMPTY_NEW_ITEM, name: '가'.repeat(31) })).toBe('30자 이하로 입력해 주세요.')
    expect(newItemFieldError('cycleMonths', { ...EMPTY_NEW_ITEM, cycleMonths: '32768' })).toBe('32767 이하여야 합니다.')
    expect(newItemFieldError('cycleMonths', { ...EMPTY_NEW_ITEM, cycleMonths: '0' })).toBe('1 이상이어야 합니다.')
    expect(newItemFieldError('cycleKm', EMPTY_NEW_ITEM)).toBe('필수 입력입니다.')
    expect(newItemFieldError('cycleKm', { ...EMPTY_NEW_ITEM, cycleKm: '1.5' })).toBe(CYCLE_VALUE_ERROR)
    expect(newItemFieldError('cycleKm', { ...EMPTY_NEW_ITEM, cycleKm: '2147483648' })).toBe(CYCLE_TOO_LARGE(2147483647))
    expect(newItemFieldError('cycleKm', { ...EMPTY_NEW_ITEM, cycleKm: '40,000' })).toBeUndefined()
  })

  it('본문은 칸이 모두 맞을 때만, 이름은 다듬고 수는 정수로', () => {
    expect(itemCreateBody({ name: ' 냉각수 ', cycleMonths: '24', cycleKm: '40,000' })).toEqual({ name: '냉각수', cycleMonths: 24, cycleKm: 40000 })
    expect(itemCreateBody({ name: '냉각수', cycleMonths: '0', cycleKm: '40000' })).toBeNull()
    expect(itemCreateBody(EMPTY_NEW_ITEM)).toBeNull()
  })
})
