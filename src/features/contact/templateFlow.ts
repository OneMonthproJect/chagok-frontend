// S-09 「문자 템플릿」 탭의 규칙·문구 (P2-A2, chagok-docs#323 계약, 04 F-CON-01 정비소별 문구 수정, 05 POL-46·115·120·125).
// 화면 없이 시험할 수 있게 순수 함수로 둔다. 입력 규칙은 서버(63·65)가 마지막으로 판정하고, 여기는 저장 전에 같은 기준으로 먼저 알려 줄 뿐이다.
// 💡 탭 이름·안내 문구는 09에 아직 없다(동결 뒤 일괄 문서 PR). 계약 내용으로 만든 제안값이다.

import { NETWORK_ERROR } from '@/shared/api/client'
import type { FieldError } from '@/shared/api/client'
import type { TemplateVariable } from './types'

/** 💡 S-09 탭 이름 */
export const TEMPLATE_TAB_LABEL = '문자 템플릿'
/** 본문 길이 상한(계약 ⑥) — 앞뒤 공백을 뺀 글자 수 */
export const BODY_MAX = 500
/** 본문에 꼭 들어가야 하는 변수(계약 ⑥). 서버가 차량번호·항목·상태·마지막 기록일을 현재 형식 그대로 만들어 끼운다 */
export const REQUIRED_VARIABLE = '{차량목록}'
/** 계약 ⑦: 수신거부 안내 줄은 서버가 항상 맨 끝에 붙이며 고칠 수 없다(D-81, POL-115) */
export const OPT_OUT_NOTICE = '문자 맨 끝에는 수신거부 안내 한 줄이 자동으로 붙으며 고칠 수 없습니다.'
export const TEMPLATE_SAVED = '문자 템플릿을 저장했습니다.'
export const TEMPLATE_RESET_DONE = '기본 문장으로 되돌렸습니다.'

const VARIABLE_PATTERN = /\{[^{}]*\}/g

/** 앞뒤 공백을 뺀 글자 수 — 서버가 세는 기준과 같다 */
export function bodyLength(body: string): number {
  return body.trim().length
}

/** 본문 속 {…} 가운데 쓸 수 없는 것(중복 없이, 등장 순서). 서버 400의 사유와 같은 판정 */
export function unknownVariables(body: string, variables: readonly TemplateVariable[]): string[] {
  const allowed = new Set(variables.map((v) => v.key))
  const found = body.match(VARIABLE_PATTERN) ?? []
  return Array.from(new Set(found.filter((token) => !allowed.has(token))))
}

/**
 * 저장·미리보기 전에 보여 줄 첫 오류 문장. 없으면 null. 서버 63·65의 400과 같은 판정이다(문구는 서버가 정하며, 어긋나면 서버 사유가 칸 아래에 그대로 보인다).
 * 순서: 비었음/너무 김 → 모르는 변수 → {차량목록} 없음 (서버와 같다)
 */
export function validateBody(body: string, variables: readonly TemplateVariable[]): string | null {
  const length = bodyLength(body)
  if (length < 1 || length > BODY_MAX) return `1자 이상 ${BODY_MAX}자 이하로 입력해 주세요.`
  const unknown = unknownVariables(body, variables)
  if (unknown.length > 0) return `사용할 수 없는 변수가 있습니다: ${unknown.join(' ')}`
  if (!body.includes(REQUIRED_VARIABLE)) return `${REQUIRED_VARIABLE}는 꼭 들어가야 합니다.`
  return null
}

/** 서버 400의 fieldErrors에서 본문 칸 사유(없으면 null). 사장이 쓴 본문은 사유에 들어 있지 않다(POL-46) */
export function bodyFieldError(fieldErrors: readonly FieldError[] | undefined): string | null {
  return fieldErrors?.find((f) => f.field === 'body')?.reason ?? null
}

/** 사장이 고친 본문이 저장된 것과 다른지(저장 버튼 활성화·나가기 경고용). 앞뒤 공백은 서버가 빼므로 무시한다 */
export function isDirty(draft: string, saved: string): boolean {
  return draft.trim() !== saved.trim()
}

export interface TemplateErrorNotice {
  /** undefined면 ErrorNotice가 error.message(서버 문구 또는 client 기본 문구)를 제목으로 보인다 */
  title?: string
  tone: 'warn' | 'error'
  /** 최신 내용을 다시 불러오는 [최신 내용 불러오기]를 둔다(누르기 전에는 저장을 막는다). 63은 자동으로 다시 보내지 않는다(POL-125) */
  offerReload: boolean
}

/**
 * 63·64 실패를 안내로 바꾼다. 409는 다른 직원이 먼저 고친 것이라 입력한 본문은 그대로 두고(POL-121) 사람이 최신 내용을 불러온 뒤 다시 저장하게 한다.
 * 응답 없음은 저장 여부를 알 수 없으므로 다시 보내지 않고 안내한다(POL-125). 400은 화면이 칸 아래에 직접 보인다.
 */
export function templateErrorNotice(code: string): TemplateErrorNotice {
  switch (code) {
    case 'CONCURRENT_MODIFICATION':
      return {
        title: '다른 직원이 먼저 수정했습니다. 최신 내용을 불러온 뒤 다시 저장해 주세요. 불러오면 지금 입력한 내용은 사라지니, 필요하면 먼저 복사해 두세요.',
        tone: 'warn',
        offerReload: true,
      }
    case NETWORK_ERROR:
      return { title: '저장하지 못했을 수 있습니다. 불러온 내용을 확인해 주세요.', tone: 'error', offerReload: false }
    case 'FORBIDDEN': // 정비사 등 — 서버 문구 그대로
      return { tone: 'error', offerReload: false }
    default:
      return { title: '저장하지 못했습니다.', tone: 'error', offerReload: false }
  }
}
