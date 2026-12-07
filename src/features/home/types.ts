// 08 04 GET /api/home — 홈 요약. 필드 이름·타입은 08 표·JSON 예시와 글자까지 같게 둔다 (features/home 첫 이슈 #28).
// todayReservations[]는 08 15의 항목과 같은 모양이다. 이 feature는 다른 feature(reservation)의 타입을 import하지 않으므로
// 08 15 표의 필드를 여기 다시 적는다(P0-나머지 assignee는 선택).

export interface HomeReservation {
  reservationId: number
  reservedAt: string
  slotCount: number // 소요 칸 1~4 (D-21 개정, 15 항목과 같음 — 08 04 「15의 항목과 같은 모양」). 화면은 reservation/slots로 범위를 그린다
  status: 'RESERVED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELED' | 'NO_SHOW'
  needsAction: boolean
  version: number
  vehicleId: number
  plateNumber: string
  customerId: number
  customerName: string
  phone: string
  purposeSummary: string | null
  assignee?: { staffId: number; name: string; colorIndex: number }
}

// 08 30 GET /api/stats/customers?from=&to= — 신규·재방문 고객 집계 (P1, F-STAT-01, 8.2). 서버 값 그대로 보인다(재방문을 화면에서 세지 않음).
export interface CustomerStatsQuery {
  from: string // YYYY-MM-DD, 포함
  to: string // YYYY-MM-DD, 포함
}

export interface CustomerStats {
  newCustomers: number
  returningCustomers: number
}

export interface HomeSummary {
  date: string // 오늘
  todayReservationCount: number // 오늘 예약 중 취소 제외 (서버 값 그대로)
  todayContactCount: number // 오늘 연락할 고객 수 (04 F-HOME-01)
  todayReservations: HomeReservation[] // 취소 포함, 시각 순 (S-02 목록은 15를 쓰므로 화면에서 쓰지 않음)
}
