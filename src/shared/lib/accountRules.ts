// 신규 아이디·비밀번호 입력 규칙 (08 8.1 「공통 입력 규칙」, 05 11장). 순수 함수.
// 화면과 서버가 같은 규칙을 쓴다. S-01(비밀번호 변경)·S-09(정비사 발급·재발급)·S-10(정비소 개설·재발급)이 함께 쓰므로
// 화면마다 따로 만들지 않고 여기 한 곳에 둔다(chagok-frontend#128·#115 「먼저 머지되는 쪽이 만들고 다른 쪽이 재사용」).
// 기존 계정 로그인(01·02) 칸에는 적용하지 않는다(시연 `1234`, D-44).

/** 신규 아이디: 6~20자, a-z·0-9·_만, 첫 글자는 영문 소문자 */
export const LOGIN_ID_PATTERN = /^[a-z][a-z0-9_]{5,19}$/

/** 신규 아이디 형식이 맞는지 (중복은 서버 409) */
export function isValidNewLoginId(value: string): boolean {
  return LOGIN_ID_PATTERN.test(value)
}

/**
 * 새 비밀번호·임시 비밀번호: 8~20자, 공백을 뺀 ASCII 출력 문자(0x21~0x7E)만,
 * 영문 1자 이상 + 숫자 1자 이상 + 특수문자(ASCII 문장부호) 1자 이상. 대·소문자를 따로 요구하지 않는다.
 */
export function isValidNewPassword(value: string): boolean {
  if (value.length < 8 || value.length > 20) return false
  if (!/^[\x21-\x7E]+$/.test(value)) return false
  return /[A-Za-z]/.test(value) && /[0-9]/.test(value) && /[!-/:-@[-`{-~]/.test(value)
}

/** 새 비밀번호 칸 아래 중립 도움말 (09 S-01) */
export const NEW_PASSWORD_HINT = '영문·숫자·특수문자를 포함해 8~20자'
/** 새 비밀번호 조합 미충족 (09 S-01) */
export const NEW_PASSWORD_ERROR = '영문·숫자·특수문자를 모두 포함하여 8~20자로 입력해 주세요.'
/** 확인 칸 불일치 (09 S-01) */
export const PASSWORD_CONFIRM_ERROR = '새 비밀번호가 일치하지 않습니다.'
