import type { ConsentSource } from './types'

// (P2-B5) S-06 「동의 이력」 문구와 표시 규칙. 값은 서버(API 66)가 정하고 화면은 계산하지 않는다.
export const CONSENT_HISTORY_TEXT = {
  OPEN: '동의 이력',
  TITLE: '동의 이력',
  EMPTY: '기록된 동의 변경이 없습니다.',
  NOTE: '기록 시작 전의 변경은 알 수 없습니다.',
  LOAD_FAILED: '불러오지 못했습니다.',
  NOT_FOUND: '찾을 수 없습니다.',
  RETRY: '다시 불러오기',
} as const

/** 변경 내용: 바뀐 뒤의 값이 동의면 「동의」, 아니면 「철회」. 글자로 구분한다(색만으로 구분하지 않음, 09 0장) */
export function consentChangeText(consent: boolean): string {
  return consent ? '동의' : '철회'
}

const SOURCE_TEXT: Record<ConsentSource, string> = {
  REGISTER: '고객 등록',
  UPDATE: '정보 수정',
  ANONYMIZE: '익명화',
}

/** 경로(source). 모르는 값은 「—」 */
export function consentSourceText(source: string): string {
  return SOURCE_TEXT[source as ConsentSource] ?? '—'
}

/** "2026-11-20T15:20:00" → "2026.11.20 15:20" (서버가 준 정비소 시각 그대로, 시간대 변환 없음) */
export function changedAtText(changedAt: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(changedAt)
  return m ? `${m[1]}.${m[2]}.${m[3]} ${m[4]}:${m[5]}` : changedAt
}
