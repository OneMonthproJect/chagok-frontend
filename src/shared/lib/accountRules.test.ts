import { describe, expect, it } from 'vitest'
import { isValidNewLoginId, isValidNewPassword } from './accountRules'

// 08 8.1 공통 입력 규칙 (05 11장). 예시 값은 시험용 가상 값이다.

describe('isValidNewLoginId', () => {
  it.each([
    ['mech_kim01', true],
    ['abcdef', true], // 6자
    ['a1234567890123456789', true], // 20자
    ['abcde', false], // 5자
    ['a12345678901234567890', false], // 21자
    ['1abcdef', false], // 첫 글자 숫자
    ['_abcdef', false],
    ['Mechkim', false], // 대문자
    ['mech-kim', false],
    ['mech kim', false],
  ])('%s → %s', (value, expected) => {
    expect(isValidNewLoginId(value)).toBe(expected)
  })
})

describe('isValidNewPassword', () => {
  it.each([
    ['abc123!@', true], // 8자, 영문·숫자·특수
    ['ABC123!@', true], // 대문자만이어도 됨
    ['a1!a1!a1!a1!a1!a1!abc', false], // 21자
    ['a1!a1!a1!a1!a1!a1!a1', true], // 20자
    ['abc12!', false], // 7자
    ['abcdefg1', false], // 특수문자 없음
    ['abcdefg!', false], // 숫자 없음
    ['1234567!', false], // 영문 없음
    ['abc 123!', false], // 공백
    ['abc123!가', false], // ASCII 밖
    ['a1~`{|}\\', true], // 문장부호 경계(~ ` { | } \)
    ['a1[]^_@:', true],
  ])('%s → %s', (value, expected) => {
    expect(isValidNewPassword(value)).toBe(expected)
  })
})
