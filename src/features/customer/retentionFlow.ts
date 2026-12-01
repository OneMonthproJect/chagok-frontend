// S-09 「보관 기간 경과 고객」 탭과 익명화 확인 대화상자의 문구·판단 (09 S-09·5장, 04 F-CUS-11, 05 POL-43·120·125, 08 49).
// 화면 없이 테스트할 수 있게 순수 함수로 둔다. 서버 값만 보여 주고 5년 경과·유효 예약은 화면이 다시 계산하지 않는다(서버 409로 판정).
// 💡 확인 대화상자·409 안내 문구·탭 이름은 09에 없다(chagok-frontend#134 「착수 전 ❓」). 04 F-CUS-11·05 POL-43 내용으로 만든 제안값이고,
//    09 보완 문서 PR에서 확정되면 이 파일만 고친다.

import { NETWORK_ERROR } from '@/shared/api/client'

/** 💡 S-09 탭 이름 (09 「탭 💡」) */
export const RETENTION_TAB_LABEL = '보관 기간 경과 고객'
/** 09 5장 빈 상태 문구 (원문 그대로) */
export const RETENTION_EMPTY = '보관 기간이 지난 고객이 없습니다.'
/** 목록 머리글 — 09 S-09 「이름 · 마지막 방문일 · 기준일 · [익명화]」 */
export const RETENTION_COLUMNS = { name: '이름', lastVisitDate: '마지막 방문일', baseDate: '기준일', action: '익명화' } as const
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
  return date ? date.replaceAll('-', '.') : NO_VISIT
}

export interface AnonymizeErrorNotice {
  title: string
  /** undefined면 ErrorNotice가 error.message(서버 문구 또는 client 기본 문구)를 아래 줄에 보인다 */
  body?: string
  tone: 'warn' | 'error'
  /** 목록(48)을 다시 불러와 최신 상태를 보일지. 요청(49)은 자동으로 다시 보내지 않는다(POL-125) */
  reloadList: boolean
}

/**
 * 49 실패를 안내로 바꾼다. 409 두 가지는 서버가 판정한 상태를 그대로 알리고 목록을 다시 불러오게 한다.
 * 응답 없음(NETWORK_ERROR)은 저장 여부를 알 수 없으므로 다시 보내지 않고, 사람이 목록에서 확인하게 한다(POL-125).
 */
export function anonymizeErrorNotice(code: string): AnonymizeErrorNotice {
  switch (code) {
    case 'RETENTION_NOT_REACHED': // 08 0.3 「보관 5년이 지나지 않음」
      return { title: '아직 보관 기간(5년)이 지나지 않은 고객입니다.', body: '목록을 다시 불러옵니다.', tone: 'warn', reloadList: true }
    case 'HAS_ACTIVE_RESERVATION': // 08 0.3 「유효 예약이 있어 … 익명화 … 불가」
      return { title: '유효한 예약이 있어 익명화할 수 없습니다.', body: '예약을 정리한 뒤 다시 시도해 주세요.', tone: 'warn', reloadList: true }
    case 'INVALID_STATUS_TRANSITION': // 08 8.4 49 「이미 익명화」 — 다른 탭·다른 사람이 먼저 처리
      return { title: '이미 익명화된 고객입니다.', body: '목록을 다시 불러옵니다.', tone: 'warn', reloadList: true }
    case 'CONCURRENT_MODIFICATION': // 08 8.4 49 「화면은 48 목록을 다시 읽는다」
      return { title: '다른 곳에서 이 고객 정보가 바뀌었습니다.', body: '목록을 다시 불러옵니다.', tone: 'warn', reloadList: true }
    case 'NOT_FOUND': // 찾을 수 없는 고객 (POL-128)
      return { title: '익명화하지 못했습니다.', tone: 'error', reloadList: true }
    case NETWORK_ERROR:
      return { title: '익명화하지 못했을 수 있습니다.', tone: 'error', reloadList: false }
    default:
      return { title: '익명화하지 못했습니다.', tone: 'error', reloadList: false }
  }
}
