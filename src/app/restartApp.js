// 페이지를 새로 불러 앱을 처음부터 다시 시작한다 — 메모리의 화면 상태·작성 중 입력을 모두 버린다 (D-90).
// replace: 앞 계정 화면을 방문 기록에 남기지 않는다(뒤로 가기로 앞 계정 주소에 돌아가 404가 나지 않게, #156 리뷰).
// 따로 둔 이유: 테스트(jsdom)는 window.location을 바꿀 수 없어 이 모듈을 대신 바꿔 확인한다.
export function restartAppAt(path) {
  window.location.replace(path)
}
