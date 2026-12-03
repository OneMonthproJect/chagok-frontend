// 최근 12개월 노쇼 횟수 표시 문구 (P2-B2a, 08 07·17 noShowCount). S-02 예약 상세 패널·S-06 고객 정보 카드가 함께 쓴다.
// 사실만 적는다: 평가·경고·강조 문구를 붙이지 않고, 예약을 막거나 확인창을 띄우지 않는다. 횟수는 서버 값 그대로(화면이 세지 않는다).

/**
 * 1회 이상일 때만 문구를 돌려준다. 0이거나 값이 없으면(이전 서버 응답) null — 화면이 그 줄을 그리지 않는다.
 */
export function noShowText(count: number | null | undefined): string | null {
  return typeof count === 'number' && count > 0 ? `최근 12개월 노쇼 ${count}회` : null
}
