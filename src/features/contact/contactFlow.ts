// 문자 초안·연락 결과 기록의 표시 규칙 (04 F-CON-01·02, 05 POL-110~115, 09 S-04 P1). 화면 없이 테스트하도록 순수 함수.

import type { ContactResult } from './types'

/** 04 F-CON-02 순서 그대로 (D-59) */
export const RESULT_OPTIONS: { value: ContactResult; label: string }[] = [
  { value: 'RESERVED', label: '예약함' },
  { value: 'ABSENT', label: '부재' },
  { value: 'ALREADY_DONE', label: '이미 정비함' },
  { value: 'CONTACTED', label: '연락함' },
  { value: 'WRONG_NUMBER', label: '번호 오류' },
  { value: 'REFUSED', label: '연락 거부' },
]

export function resultLabel(result: ContactResult): string {
  return RESULT_OPTIONS.find((o) => o.value === result)?.label ?? result
}

/** 복사·문자 앱 열기 버튼 옆 안내 (D-81, 05 POL-115 — 막지는 않는다) */
export const QUIET_HOURS_NOTICE = '오후 9시~오전 8시에는 보내지 마세요'
export const DRAFT_LOAD_FAILED = '문자 초안을 불러오지 못했습니다.'
/** 28 404: 그사이 동의가 해제됐거나 대상이 아님 */
export const DRAFT_NOT_FOUND = '문자 초안을 만들 수 없는 고객입니다. 안내 수신 동의가 해제됐을 수 있어 목록을 다시 불러옵니다.'
export const COPY_DONE = '복사했습니다. 문자 앱에 붙여 넣어 보내 주세요.'
export const COPY_FAILED = '복사하지 못했습니다. 글을 직접 선택해 복사해 주세요.'
export const SAVE_FAILED = '연락 결과를 저장하지 못했습니다.'

/**
 * 폰·태블릿이면 「문자 앱 열기」, 아니면 「복사」 (05 POL-111). 기준은 userAgent(iPhone·iPad·iPod·Android).
 * iPadOS 13 이상은 Mac처럼 보이므로 Macintosh + 터치 지점 2개 이상도 태블릿으로 본다.
 * ❓ 기기별 실제 동작 확인은 chagok-frontend#114 할 일(기기 확인 전에는 미검증).
 */
export function isMessagingDevice(userAgent: string, maxTouchPoints = 0): boolean {
  if (/iPhone|iPad|iPod|Android/i.test(userAgent)) return true
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1
}

function isApple(userAgent: string, maxTouchPoints = 0): boolean {
  return /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
}

/**
 * 문자 앱 링크. 번호는 숫자만, 본문은 encodeURIComponent.
 * iOS는 `sms:번호&body=`, 그 밖(Android)은 `sms:번호?body=` — ❓ 기기별 확인 전 형식(#114).
 */
export function smsLink(phone: string, text: string, userAgent: string, maxTouchPoints = 0): string {
  const number = phone.replace(/[^0-9+]/g, '')
  const separator = isApple(userAgent, maxTouchPoints) ? '&' : '?'
  return `sms:${number}${separator}body=${encodeURIComponent(text)}`
}

/** 29 저장 성공 뒤 화면 위 짧은 완료 안내 (#110 21절 — 실제 성공 응답 뒤에만) */
export function contactSavedText(customerName: string, result: ContactResult): string {
  return `${customerName} 고객의 연락 결과를 기록했습니다(${resultLabel(result)}).`
}

/** 결과 저장 뒤 화면이 이어서 할 일 (04 F-CON-02, 05 POL-112·113) */
export type NextStep = 'reservation' | 'visit' | 'consent' | 'none'

export function nextStepOf(result: ContactResult): NextStep {
  if (result === 'RESERVED') return 'reservation' // 예약 등록 M-02
  if (result === 'ALREADY_DONE') return 'visit' // 외부 정비 기록 S-08 (F-MNT-02 화면 재사용)
  if (result === 'REFUSED') return 'consent' // 「안내 수신 동의를 해제할까요?」 — 자동 해제 아님
  return 'none'
}
