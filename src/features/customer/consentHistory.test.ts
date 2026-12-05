import { describe, expect, it } from 'vitest'
import { changedAtText, consentChangeText, consentSourceText } from './consentHistoryFlow'
import { mockGetConsentHistory } from './mocks'

// (P2-B5) API 66 — 표시 규칙과 Mock 계약(chagok-docs#323)

describe('동의 이력 표시 규칙', () => {
  it('바뀐 뒤의 값이 동의면 「동의」, 아니면 「철회」', () => {
    expect(consentChangeText(true)).toBe('동의')
    expect(consentChangeText(false)).toBe('철회')
  })

  it('경로(source) 세 값을 글자로, 모르는 값은 「—」', () => {
    expect(consentSourceText('REGISTER')).toBe('고객 등록')
    expect(consentSourceText('UPDATE')).toBe('정보 수정')
    expect(consentSourceText('ANONYMIZE')).toBe('익명화')
    expect(consentSourceText('OTHER')).toBe('—')
  })

  it('시각은 서버 값 그대로 "YYYY.MM.DD HH:mm" (시간대 변환 없음), 모양이 다르면 원문', () => {
    expect(changedAtText('2026-11-20T15:20:00')).toBe('2026.11.20 15:20')
    expect(changedAtText('이상한 값')).toBe('이상한 값')
  })
})

describe('Mock 66', () => {
  it('고객 1: 최신순 3건, 필드는 계약 그대로', () => {
    const res = mockGetConsentHistory(1)
    expect(res.status).toBe(200)
    const data = (res.body as { data: Array<Record<string, unknown>> }).data
    expect(data.map((e) => e.changedAt)).toEqual([...data.map((e) => e.changedAt as string)].sort().reverse())
    expect(Object.keys(data[0]).sort()).toEqual(['changedAt', 'changedByName', 'changedByStaffId', 'consent', 'source'])
  })

  it('고객 2: 기록 시작 전이라 빈 배열, 없는 고객(남의 정비소 포함)은 404 NOT_FOUND', () => {
    expect((mockGetConsentHistory(2).body as { data: unknown[] }).data).toEqual([])
    const missing = mockGetConsentHistory(999)
    expect(missing.status).toBe(404)
    expect((missing.body as { error: { code: string } }).error.code).toBe('NOT_FOUND')
  })
})
