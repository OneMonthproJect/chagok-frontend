// 정비소 정보 칸 규칙과 주소 검색 문구 — 관리자 개설·수정(08 8.1 32·54, S-10)과 사장 사업장정보(P2-E1 68, S-09)가 같은 규칙을 쓴다
// (chagok-docs#335 issuecomment-7382745373 2장 「32와 같음」). feature끼리 import하지 않도록 여기 한 곳에 둔다.
// 정규화(사업자등록번호 하이픈 제거)는 서버가 한다 — 화면은 입력한 그대로 보낸다.

export const REQUIRED = '필수 입력입니다.'
/** 08 8.1 32 brn 문구 (09 S-10 원문) */
export const BRN_ERROR = '사업자등록번호는 숫자 10자리로 입력해 주세요.'
/** 08 8.1 32 shopAddress 문구 (09 S-10 원문) */
export const ADDRESS_MAX_ERROR = '200자 이하로 입력해 주세요.'
/** 💡 07 3.2 shop.name·3.3 staff.name VARCHAR(50) */
export const NAME_MAX_ERROR = '50자 이하로 입력해 주세요.'
/** 08 8.1 32 정비소 phone = 06 고객 연락처와 같은 형식(숫자·하이픈 9~20자, chagok-docs#288) — 문구도 06 서버 문구와 같다 */
export const PHONE_PATTERN_ERROR = '숫자와 하이픈만 입력할 수 있습니다.'
export const PHONE_LENGTH_ERROR = '9~20자로 입력해 주세요.'

/** 정비소 이름(1~50자). 통과면 undefined */
export function shopNameError(value: string): string | undefined {
  const trimmed = value.trim()
  if (!trimmed) return REQUIRED
  return trimmed.length > 50 ? NAME_MAX_ERROR : undefined
}

/** 연락처(숫자·하이픈 9~20자) — 정비소 전화·대표자 전화 */
export function shopPhoneError(value: string): string | undefined {
  const trimmed = value.trim()
  if (!trimmed) return REQUIRED
  if (!/^[0-9-]+$/.test(trimmed)) return PHONE_PATTERN_ERROR
  return trimmed.length < 9 || trimmed.length > 20 ? PHONE_LENGTH_ERROR : undefined
}

/** 08 8.1 32: 앞뒤 공백을 뺀 뒤 숫자·하이픈만, 하이픈을 뺀 숫자 10자리. 체크섬 없음 */
export function brnError(value: string): string | undefined {
  const trimmed = value.trim()
  if (!trimmed) return REQUIRED
  return /^[0-9-]+$/.test(trimmed) && trimmed.replaceAll('-', '').length === 10 ? undefined : BRN_ERROR
}

/** 08 8.1 32: 앞뒤 공백을 뺀 뒤 1~200자 */
export function shopAddressError(value: string): string | undefined {
  const trimmed = value.trim()
  if (!trimmed) return REQUIRED
  return trimmed.length > 200 ? ADDRESS_MAX_ERROR : undefined
}

/** 59·73 주소 검색어 검사 (서버와 같은 규칙: 앞뒤 공백을 뺀 뒤 2~80자). 통과면 undefined */
export function addressKeywordError(keyword: string): string | undefined {
  const trimmed = keyword.trim()
  if (trimmed.length < 2) return '2자 이상 입력해 주세요.'
  return trimmed.length > 80 ? '80자 이하로 입력해 주세요.' : undefined
}

export const ADDRESS_SEARCH_TEXT = {
  open: '주소 검색',
  title: '주소 검색',
  subtitle: '도로명주소를 고르면 정비소 주소 칸에 들어갑니다. 상세주소는 칸에 이어서 입력해 주세요.',
  keyword: '검색어',
  keywordHint: '도로명·건물명·지번 (예: 세종대로 110)',
  search: '검색',
  pick: '선택',
  close: '닫기',
  unavailable: '지금은 주소 검색을 쓸 수 없습니다. 직접 입력해 주세요.',
  empty: '검색 결과가 없습니다. 검색어를 바꾸거나 직접 입력해 주세요.',
  searchError: '주소를 검색하지 못했습니다.',
  listLabel: '주소 검색 결과',
} as const

/** 결과 한 줄 [선택] 버튼의 접근 이름 — 같은 글자 버튼이 여러 개라 주소를 붙인다 */
export function addressPickLabel(roadAddress: string): string {
  return `${roadAddress} 선택`
}
