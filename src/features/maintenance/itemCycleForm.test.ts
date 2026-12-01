import { describe, expect, it } from 'vitest'
import { CYCLE_VALUE_ERROR, cycleFieldError, draftOf, itemUpdateBody, parseCycle } from './itemCycleForm'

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
