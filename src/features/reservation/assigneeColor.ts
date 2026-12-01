// 담당 정비사 색 규칙 (04 F-RSV-05 「담당 색」, 08 15·17·36 colorIndex). AssigneeLabel(이름 박스)과 주 캘린더 카드 색 띠(#36)가 함께 쓴다.
// 색 규칙은 이 파일과 components/AssigneeLabel.css 한 곳. 컴포넌트 파일에서 떼어 낸 이유: 컴포넌트 파일이 함수도 내보내면
// 개발 서버의 빠른 새로 고침(react-refresh)이 그 파일을 다시 그리지 못한다(lint 경고 react-refresh/only-export-components, #133 02-10).

const COLOR_COUNT = 8

/** 담당 색 클래스 "assignee-color--c0"~"c7" (--assignee-bg·--assignee-fg·--assignee-color를 정한다). assignee가 없으면 null.
 *  서버가 0~7을 주지만, 범위 밖 값이 와도 색이 사라지지 않게 8로 나눈 나머지로 고른다 */
export function assigneeColorClass(assignee: { colorIndex: number } | null | undefined): string | null {
  if (!assignee) return null
  const color = ((assignee.colorIndex % COLOR_COUNT) + COLOR_COUNT) % COLOR_COUNT
  return `assignee-color--c${color}`
}
