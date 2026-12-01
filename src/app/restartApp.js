// 페이지를 새로 불러 앱을 처음부터 다시 시작한다 — 메모리의 화면 상태·작성 중 입력을 모두 버린다 (D-90).
// 따로 둔 이유: 테스트(jsdom)는 window.location.assign을 바꿀 수 없어 이 모듈을 대신 바꿔 확인한다.
export function restartAppAt(path) {
  window.location.assign(path)
}
