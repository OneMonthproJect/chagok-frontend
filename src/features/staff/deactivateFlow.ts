// S-09 정비사 비활성화(08 50)의 실패 안내 (09 S-09, chagok-frontend#134 34-5-c). 화면 없이 테스트할 수 있게 순수 함수로 둔다.
// 09에 문구가 없어 제안값이다 💡(#134 「착수 전 ❓ — 확인 대화상자·409 안내 문구」). 서버 판정을 화면이 다시 계산하지 않는다.

/** 확인 대화상자 본문 💡 — 효과는 08 8.1 50 「효과」 그대로(로그인 불가·담당 후보 제외·과거 기록 이름 유지, 재활성화 없음) */
export const DEACTIVATE_CONFIRM_TEXT =
  '비활성화하면 이 계정으로 로그인할 수 없고 담당 정비사 후보에서 빠집니다. 지난 예약·정비 기록의 담당 이름은 그대로 남습니다. 다시 활성화하는 기능은 없습니다.'

export const DEACTIVATE_HAS_RESERVATION_MESSAGE =
  '이 정비사가 담당한 유효한 예약이 있어 비활성화할 수 없습니다. 예약의 담당을 다른 사람으로 바꾼 뒤 다시 시도해 주세요.'
export const DEACTIVATE_ALREADY_MESSAGE = '이미 비활성화된 계정입니다. 목록을 다시 불러왔습니다.'
export const DEACTIVATE_NOT_FOUND_MESSAGE = '계정을 찾을 수 없습니다. 목록을 다시 불러왔습니다.'

export interface DeactivateFailure {
  /** 화면이 정한 안내. null이면 서버·client 문구(ErrorNotice error)를 그대로 보인다 */
  message: string | null
  /** 409 HAS_ACTIVE_RESERVATION이면 열어 볼 예약 id (08 0.2 details) */
  reservationId: number | null
  /** 목록(25)을 다시 읽을지 — 이미 비활성(409)·없음(404)이면 지금 목록이 낡았다(08 8.1 50 「화면은 409를 받으면 25를 다시 읽는다」) */
  reload: boolean
}

export function deactivateFailure(error: unknown): DeactivateFailure {
  const e = error as { code?: unknown; details?: { reservationId?: unknown } | null } | null
  if (e?.code === 'HAS_ACTIVE_RESERVATION') {
    const id = e.details?.reservationId
    return {
      message: DEACTIVATE_HAS_RESERVATION_MESSAGE,
      reservationId: typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null,
      reload: false,
    }
  }
  if (e?.code === 'INVALID_STATUS_TRANSITION') return { message: DEACTIVATE_ALREADY_MESSAGE, reservationId: null, reload: true }
  if (e?.code === 'NOT_FOUND') return { message: DEACTIVATE_NOT_FOUND_MESSAGE, reservationId: null, reload: true }
  return { message: null, reservationId: null, reload: false }
}
