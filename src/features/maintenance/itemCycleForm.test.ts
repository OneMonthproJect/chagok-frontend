import { describe, expect, it } from 'vitest'
import { CYCLE_TOO_LARGE, CYCLE_VALUE_ERROR, cycleFieldError, draftOf, itemUpdateBody, parseCycle } from './itemCycleForm'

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
