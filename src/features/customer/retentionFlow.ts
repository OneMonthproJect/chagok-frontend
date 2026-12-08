// S-09 「보관 기간 경과 고객」 탭과 익명화 확인 대화상자의 문구·판단 (09 S-09·5장, 04 F-CUS-11, 05 POL-43·120·125, 08 49).
// 화면 없이 테스트할 수 있게 순수 함수로 둔다. 서버 값만 보여 주고 5년 경과·유효 예약은 화면이 다시 계산하지 않는다(서버 409로 판정).
// 💡 확인 대화상자·409 안내 문구·탭 이름은 09에 없다(chagok-frontend#134 「착수 전 ❓」). 04 F-CUS-11·05 POL-43 내용으로 만든 제안값이고,
//    09 보완 문서 PR에서 확정되면 이 파일만 고친다.

import { NETWORK_ERROR } from '@/shared/api/client'
import { dateDotText } from '@/shared/lib/date'

/** 💡 S-09 탭 이름 (09 「탭 💡」) */
export const RETENTION_TAB_LABEL = '보관 기간 경과 고객'
/** 09 5장 빈 상태 문구 (원문 그대로) */
export const RETENTION_EMPTY = '보관 기간이 지난 고객이 없습니다.'
/** 목록 머리글 — 09 S-09 「이름 · 마지막 방문일 · 기준일 · [익명화]」 */
export const RETENTION_COLUMNS = { name: '이름', lastVisitDate: '마지막 방문일', baseDate: '기준일', action: '익명화' } as const
/** (P2-E5) 검색 결과가 없을 때 — 경과 고객은 있는데 검색어와 맞지 않음(데이터 없음 RETENTION_EMPTY와 구분, 09 5장 S-05 문구와 같다) */
export const RETENTION_NO_RESULTS = '검색 결과가 없습니다.'

/** (P2-E5) 48 정렬 선택지 — 08 48 sort 값 그대로(chagok-docs#335 규약 3장). 첫 값이 서버 기본(기준일이 오래된 순) */
export const RETENTION_SORT_OPTIONS = [
  { value: 'baseDate,asc', label: '오래 지난 순' },
  { value: 'lastVisitDate,desc', label: '최근 방문순' },
  { value: 'createdAt,desc', label: '최근 등록순' },
  { value: 'name,asc', label: '이름순' },
] as const

/** 48 criteria.basis → 기준일 설명. 모르는 값이면 설명하지 않는다(지어내지 않음) */
const BASIS_TEXT: Record<string, string> = {
  LAST_VISIT_OR_REGISTERED: '마지막 방문일(방문이 없으면 등록일)',
}

/**
 * (P2-E5) 목록 위 선정 기준 설명 — 서버 criteria 값 그대로(날짜를 화면에서 다시 계산하지 않는다). 익명화 조건·되돌릴 수 없음은
 * 확인 대화상자(ANONYMIZE_CONFIRM)·49 409와 같은 내용이다(04 F-CUS-11, 05 POL-42·43). criteria가 없으면(응답 전 data 없음) null
 */
export function retentionCriteriaLines(criteria: { retentionYears: number; basis: string } | undefined): string[] | null {
  if (!criteria) return null
  const basis = BASIS_TEXT[criteria.basis]
  if (!basis) return null
  return [
    `기준일 = ${basis}. 기준일부터 ${criteria.retentionYears}년이 지난 고객이 여기에 보입니다.`,
    '유효한 예약이 남아 있으면 익명화할 수 없습니다. 익명화는 되돌릴 수 없습니다.',
  ]
}

/** (P2-E5) 목록 건수 — 검색 중이면 「전체 N명 중 검색 결과 M명」(48은 totalAll을 항상 준다. 없으면 응답 전이라 검색 건수만) */
export function retentionCountText(query: string, totalElements: number, totalAll?: number): string {
  if (query.trim() && totalAll !== undefined) return `전체 ${totalAll}명 중 검색 결과 ${totalElements}명`
  return `보관 기간이 지난 고객 ${totalElements}명`
}

/** 마지막 방문이 없는 고객(기준일 = 등록일, 04 F-CUS-11) */
export const NO_VISIT = '방문 없음'
export const ANONYMIZE_LABEL = '익명화'

/** 💡 확인 대화상자 (09 S-09 「확인 대화상자」, 되돌릴 수 없음 안내 — #134 주의). 처음 초점은 [돌아가기] */
export const ANONYMIZE_CONFIRM = {
  title: '이 고객 정보를 익명화할까요?',
  // 05 POL-43·04 F-CUS-11: 바뀌는 것과 남는 것
  changes: [
    '이름은 「(삭제된 고객)」, 연락처는 빈 값으로 바뀌고 안내 수신 동의가 해제됩니다.',
    '이 고객의 차량 번호도 알아볼 수 없게 가려집니다.',
    '이 고객의 연락 기록 메모도 지워집니다(결과·연락일은 남음).', // chagok-docs#291 (08 8.4 49 메모 처리)
  ],
  keeps: '차량(차종·연식·주행거리)과 정비 이력·예약은 그대로 남습니다.',
  irreversible: '익명화는 되돌릴 수 없습니다.',
  backLabel: '돌아가기',
  confirmLabel: '익명화',
  pendingText: '처리 중…',
} as const

/** 날짜 칸: 서버 값(08 0.1 "YYYY-MM-DD")의 글자만 바꾼다. 날짜 계산은 하지 않는다 */
export function retentionDateText(date: string | null | undefined): string {
  return date ? dateDotText(date) : NO_VISIT
}

/** 49 성공 안내 — 익명화 전 이름을 남기지 않는다(05 POL-43, #166 PM 리뷰) */
export const ANONYMIZE_DONE = '고객 정보를 익명화했습니다.'
/** 409·404 뒤 목록(48)을 다시 읽는다는 별도 줄 — 대화상자가 열린 채 재조회가 진행되므로 진행형(#165·#166 PM 리뷰) */
export const RELOADED_NOTE = '목록을 다시 불러옵니다.'
/** 409 공통 짧은 제목 — 본문은 서버 문구 그대로(09 S-09, FE#161·#162 규칙) */
export const ANONYMIZE_BLOCKED_TITLE = '익명화할 수 없습니다.'

export interface AnonymizeErrorNotice {
  /** undefined면 ErrorNotice가 error.message(서버 문구 또는 client 기본 문구)를 제목으로 보인다 */
  title?: string
  tone: 'warn' | 'error'
  /** 목록(48)을 다시 불러와 최신 상태를 보일지. 요청(49)은 자동으로 다시 보내지 않는다(POL-125) */
  reloadList: boolean
  /**
   * 확인 대화상자에서 [익명화]를 빼고 [돌아가기]만 둔다(409·404, #166 PM 리뷰). 대부분은 같은 요청이 다시 성공할 수 없고,
   * 동시 수정(409 CONCURRENT_MODIFICATION)은 다시 보내면 될 수 있지만 08 8.4 49대로 48 목록을 먼저 다시 읽고 목록에서 다시 누르게 한다
   */
  final: boolean
}

/**
 * 49 실패를 안내로 바꾼다(#166 PM 리뷰). 409는 짧은 제목 + 서버 문구(본문), 404는 서버 문구만 — 둘 다 목록을 다시 읽고 [익명화]를 뺀다.
 * 응답 없음(NETWORK_ERROR)은 저장 여부를 알 수 없으므로 다시 보내지 않고(POL-125) 대화상자를 닫지 않은 채 안내한다.
 */
export function anonymizeErrorNotice(code: string): AnonymizeErrorNotice {
  switch (code) {
    case 'RETENTION_NOT_REACHED': // 08 8.4 49 확인 순서의 409들
    case 'HAS_ACTIVE_RESERVATION':
    case 'INVALID_STATUS_TRANSITION':
    case 'CONCURRENT_MODIFICATION':
      return { title: ANONYMIZE_BLOCKED_TITLE, tone: 'warn', reloadList: true, final: true }
    case 'NOT_FOUND': // 찾을 수 없는 고객 (POL-128) — 서버 문구만
      return { tone: 'error', reloadList: true, final: true }
    case NETWORK_ERROR:
      return { title: '익명화하지 못했을 수 있습니다.', tone: 'error', reloadList: false, final: false }
    default:
      return { title: '익명화하지 못했습니다.', tone: 'error', reloadList: false, final: false }
  }
}
