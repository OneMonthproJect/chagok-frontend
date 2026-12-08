import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setMockBusinessHours } from '@/shared/lib/mockBusinessHours'
import { addDays, todaySeoul } from '../dates'
import { mockCreateReservation, mockGetPanel, mockGetReservations, mockUpdate, resetReservationMocks } from './index'

// Mock 16·19 소요 칸 (계약 확정 chagok-docs#315 issuecomment-7469227091, 08은 chagok-docs#359): 같은 담당끼리 시간이 겹치면 409, 칸마다 운영시간, 400 slotCount.
// 시드의 유효 예약 차량(2·4·5·7)은 쓰지 않는다 — 같은 차량 유효 예약 409가 먼저 나기 때문이다.

beforeEach(() => resetReservationMocks())
afterEach(() => setMockBusinessHours(null))

const day = () => addDays(todaySeoul(), 5)
const at = (time: string) => `${day()}T${time}:00`
type Body = { data: { reservationId: number; version: number; slotCount?: number } | null; error: { code: string; fieldErrors: { field: string }[]; details: { reason?: string; reservationId?: number } | null } | null }
const bodyOf = (res: { body: unknown }) => res.body as Body

describe('Mock 16 소요 칸', () => {
  it('3칸 예약을 저장하고 15·17이 같은 칸 수를 돌려준다', () => {
    const res = mockCreateReservation({ vehicleId: 1, reservedAt: at('10:00'), assigneeId: 1, slotCount: 3 })
    expect(res.status).toBe(200)
    const id = bodyOf(res).data!.reservationId
    expect(bodyOf(res).data!.slotCount).toBe(3)
    const list = mockGetReservations({ from: day(), to: day() }).body as { data: { items: { reservationId: number; slotCount: number }[] } }
    expect(list.data.items.find((i) => i.reservationId === id)!.slotCount).toBe(3)
    expect((mockGetPanel(id).body as { data: { reservation: { slotCount: number } } }).data.reservation.slotCount).toBe(3)
  })

  it('같은 담당끼리 겹치면 409, 끝과 맞닿거나 다른 담당이면 저장', () => {
    const first = bodyOf(mockCreateReservation({ vehicleId: 1, reservedAt: at('10:00'), assigneeId: 1, slotCount: 3 })).data!
    const overlap = mockCreateReservation({ vehicleId: 3, reservedAt: at('11:00'), assigneeId: 1 })
    expect(overlap.status).toBe(409)
    expect(bodyOf(overlap).error!.code).toBe('MECHANIC_SLOT_CONFLICT')
    expect(bodyOf(overlap).error!.details!.reservationId).toBe(first.reservationId)
    expect(mockCreateReservation({ vehicleId: 3, reservedAt: at('11:30'), assigneeId: 1 }).status).toBe(200)
    expect(mockCreateReservation({ vehicleId: 6, reservedAt: at('10:30'), assigneeId: 2 }).status).toBe(200)
  })

  it('겹친 예약이 여럿이면 409 reservationId는 시작 순 첫 번째(서버 reservedAt → id 순과 같게)', () => {
    const later = bodyOf(mockCreateReservation({ vehicleId: 1, reservedAt: at('11:00'), assigneeId: 1 })).data!
    const earlier = bodyOf(mockCreateReservation({ vehicleId: 3, reservedAt: at('10:00'), assigneeId: 1 })).data!
    expect(earlier.reservationId).toBeGreaterThan(later.reservationId) // 먼저 만든(배열 앞) 쪽이 늦은 시각
    const wide = mockCreateReservation({ vehicleId: 6, reservedAt: at('10:00'), assigneeId: 1, slotCount: 4 })
    expect(wide.status).toBe(409)
    expect(bodyOf(wide).error!.details!.reservationId).toBe(earlier.reservationId)
  })

  it('소수·문자열 칸 수는 본문을 읽을 수 없는 400 — fieldErrors 빈 배열(08 0.2)', () => {
    for (const slotCount of [1.5, '3']) {
      const res = mockCreateReservation({ vehicleId: 1, reservedAt: at('10:00'), assigneeId: 1, slotCount } as never)
      expect(res.status).toBe(400)
      expect(bodyOf(res).error!.code).toBe('INVALID_INPUT')
      expect(bodyOf(res).error!.fieldErrors).toEqual([])
    }
  })

  it('칸 수가 범위 밖이거나 24:00을 넘기면 400 slotCount', () => {
    for (const [time, slotCount] of [['10:00', 5], ['10:00', 0], ['23:30', 2]] as const) {
      const res = mockCreateReservation({ vehicleId: 1, reservedAt: at(time), assigneeId: 1, slotCount })
      expect(res.status).toBe(400)
      expect(bodyOf(res).error!.fieldErrors.map((f) => f.field)).toEqual(['slotCount'])
    }
  })

  it('운영시간은 차지하는 칸마다 본다', () => {
    const weekdays = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
      .map((weekday) => ({ weekday, closed: false, openTime: '09:00', closeTime: '18:00', breakStart: null, breakEnd: null }))
    setMockBusinessHours({ configured: true, weekdays, closures: [] })
    const late = mockCreateReservation({ vehicleId: 1, reservedAt: at('17:00'), assigneeId: 1, slotCount: 3 })
    expect(bodyOf(late).error!.code).toBe('OUTSIDE_BUSINESS_HOURS')
    expect(bodyOf(late).error!.details!.reason).toBe('OUTSIDE_HOURS')
    expect(mockCreateReservation({ vehicleId: 1, reservedAt: at('17:00'), assigneeId: 1, slotCount: 2 }).status).toBe(200)
  })
})

describe('Mock 19 소요 칸', () => {
  it('칸 수만 바꿀 수 있고, 늘려서 같은 담당 예약과 겹치면 409(아무것도 바뀌지 않음)', () => {
    const a = bodyOf(mockCreateReservation({ vehicleId: 1, reservedAt: at('10:00'), assigneeId: 1 })).data!
    mockCreateReservation({ vehicleId: 3, reservedAt: at('11:00'), assigneeId: 1 })
    const grow = mockUpdate(a.reservationId, { version: a.version, slotCount: 2 })
    expect(grow.status).toBe(200)
    expect(bodyOf(grow).data!.slotCount).toBe(2)
    const tooLong = mockUpdate(a.reservationId, { version: a.version + 1, slotCount: 3 })
    expect(tooLong.status).toBe(409)
    expect(bodyOf(tooLong).error!.code).toBe('MECHANIC_SLOT_CONFLICT')
    expect((mockGetPanel(a.reservationId).body as { data: { reservation: { slotCount: number; version: number } } }).data.reservation)
      .toMatchObject({ slotCount: 2, version: a.version + 1 })
  })

  it('일시만 옮기면 칸 수를 유지하고, 옮긴 자리가 같은 담당과 겹치면 409(드래그 경로)', () => {
    const a = bodyOf(mockCreateReservation({ vehicleId: 1, reservedAt: at('09:00'), assigneeId: 1, slotCount: 2 })).data!
    mockCreateReservation({ vehicleId: 3, reservedAt: at('11:00'), assigneeId: 1 })
    const moved = mockUpdate(a.reservationId, { version: a.version, reservedAt: at('13:00') })
    expect(bodyOf(moved).data!.slotCount).toBe(2)
    const into = mockUpdate(a.reservationId, { version: a.version + 1, reservedAt: at('10:30') }) // 10:30~11:30 ↔ 11:00
    expect(bodyOf(into).error!.code).toBe('MECHANIC_SLOT_CONFLICT')
    expect(mockUpdate(a.reservationId, { version: a.version + 1, reservedAt: at('10:00') }).status).toBe(200) // 끝 11:00 = 시작
  })

  it('null은 그대로, 같은 칸 수만 보내면 400 slotCount(R14), 일시만 바꿔도 지금 칸 수로 24:00 확인', () => {
    const a = bodyOf(mockCreateReservation({ vehicleId: 1, reservedAt: at('10:00'), assigneeId: 1, slotCount: 3 })).data!
    expect(bodyOf(mockUpdate(a.reservationId, { version: a.version, slotCount: null } as never)).error!.fieldErrors.map((f) => f.field)).toEqual(['reservedAt'])
    expect(bodyOf(mockUpdate(a.reservationId, { version: a.version, slotCount: 3 })).error!.fieldErrors.map((f) => f.field)).toEqual(['slotCount'])
    const late = mockUpdate(a.reservationId, { version: a.version, reservedAt: at('23:00') })
    expect(late.status).toBe(400)
    expect(bodyOf(late).error!.fieldErrors.map((f) => f.field)).toEqual(['slotCount'])
  })

  it('소수·문자열 칸 수는 version·소유 확인보다 먼저 400 fieldErrors 빈 배열, 예약은 그대로', () => {
    const a = bodyOf(mockCreateReservation({ vehicleId: 1, reservedAt: at('10:00'), assigneeId: 1 })).data!
    for (const slotCount of [2.5, '2']) {
      const res = mockUpdate(a.reservationId, { version: a.version, slotCount } as never)
      expect(res.status).toBe(400)
      expect(bodyOf(res).error!.fieldErrors).toEqual([])
    }
    expect(mockUpdate(999999, { version: 0, slotCount: 1.5 } as never).status).toBe(400) // 없는 예약도 404 전에 400
    expect((mockGetPanel(a.reservationId).body as { data: { reservation: { slotCount: number; version: number } } }).data.reservation)
      .toMatchObject({ slotCount: 1, version: a.version })
  })
})

