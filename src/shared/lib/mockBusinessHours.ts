// 개발용 Mock끼리 운영시간을 나누는 자리 (P2-E1). shop Mock(69·70·71·72)이 저장한 운영시간을 reservation Mock(16·19)이
// 400 OUTSIDE_BUSINESS_HOURS 판정에 쓴다 — feature끼리 import하지 않으려고 shared에 값만 둔다(CONVENTIONS 7장).
// 운영 코드(화면)는 이 값을 쓰지 않는다. 서버에서는 같은 정비소 DB 값이 이 역할을 한다.

export interface MockBusinessDay {
  weekday: string
  closed: boolean
  openTime: string | null
  closeTime: string | null
  breakStart: string | null
  breakEnd: string | null
}

export interface MockBusinessHours {
  configured: boolean
  weekdays: MockBusinessDay[]
  closures: Array<{ date: string; reason: string | null }>
}

let current: MockBusinessHours | null = null

export function setMockBusinessHours(hours: MockBusinessHours | null): void {
  current = hours
}

export function getMockBusinessHours(): MockBusinessHours | null {
  return current
}
