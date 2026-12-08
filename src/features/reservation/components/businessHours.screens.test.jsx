// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import MonthCalendar from './MonthCalendar.jsx'
import ReservationFormModal from './ReservationFormModal.jsx'
import WeekCalendar from './WeekCalendar.jsx'

// P2-E1 운영시간을 예약 화면에 표시 (chagok-frontend#220, 계약 chagok-docs#335 issuecomment-7382745373).
// 월 보기: 쉬는 날 「정기 휴무」·「임시 휴무」 글자(색만으로 알리지 않음). 주 보기: 쉬는 칸 음영 + title.
// 화면의 69는 홈을 연 때 값이라 낡을 수 있다 → 주 보기 드롭·M-02 저장은 막지 않고 안내만, 판정은 서버 16·19(dyk816 FE#236 리뷰, 08 8.14 「서버가 최종」).

// 2026-12-04 금요일. 평일 09:00~18:00, 휴게 12:00~13:00 / 토 09:00~13:00 / 일 휴무 / 12-05(토) 임시 휴무
const day = (weekday, openTime, closeTime, breakStart = null, breakEnd = null) => ({ weekday, closed: false, openTime, closeTime, breakStart, breakEnd })
const HOURS = {
  configured: true,
  weekdays: [
    ...['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'].map((w) => day(w, '09:00', '18:00', '12:00', '13:00')),
    day('SATURDAY', '09:00', '13:00'),
    { weekday: 'SUNDAY', closed: true, openTime: null, closeTime: null, breakStart: null, breakEnd: null },
  ],
  closures: [{ date: '2026-12-05', reason: '설비 점검' }],
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('월 보기 쉬는 날 (P2-E1)', () => {
  const show = (hours) => render(
    <MonthCalendar date="2026-12-04" today="2026-12-04" state={{ kind: 'ok', byDate: {} }} onSelectDate={() => {}} onReload={() => {}} hours={hours} />,
  )
  const cell = (date) => document.querySelector(`button[data-date="${date}"]`)

  it('정기 휴무·임시 휴무 날에 글자와 화면 읽기 이름, 영업일은 표시 없음', () => {
    show(HOURS)
    expect(cell('2026-12-06').textContent).toContain('정기 휴무')
    expect(cell('2026-12-06').getAttribute('aria-label')).toContain('정기 휴무')
    expect(cell('2026-12-05').textContent).toContain('임시 휴무') // 임시 휴무가 우선
    expect(cell('2026-12-05').classList.contains('is-off-day')).toBe(true)
    expect(cell('2026-12-04').classList.contains('is-off-day')).toBe(false)
  })

  it('운영시간이 없으면(미설정) 아무것도 표시하지 않는다', () => {
    show({ ...HOURS, configured: false })
    expect(document.querySelectorAll('.is-off-day')).toHaveLength(0)
  })
})

describe('주 보기 쉬는 칸 (P2-E1)', () => {
  const makeItem = (id, reservedAt) => ({
    reservationId: id, reservedAt, status: 'RESERVED', needsAction: false, version: 3, vehicleId: id, plateNumber: `12가000${id}`,
    customerName: `고객${id}`, customerId: id, phone: '010-0000-0000', purposeSummary: null,
  })
  function fire(type, element) {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', { value: { setData: vi.fn(), effectAllowed: '', dropEffect: '' } })
    act(() => { element.dispatchEvent(event) })
  }
  function cellAt(date, slot) {
    // 주 표: 줄 = 시각, 열 = 날짜(develop #242)
    const row = Array.from(document.querySelectorAll('tbody th')).find((th) => th.textContent === slot).closest('tr')
    const index = Array.from(document.querySelectorAll('thead th')).findIndex((th) => th.dataset.date === date)
    return row.children[index]
  }
  const show = (props) => render(
    <WeekCalendar date="2026-12-03" today="2026-12-03" now="2026-12-03T08:10:00" state={{ kind: 'ok', items: [makeItem(1, '2026-12-04T10:00:00')] }}
      onSelectDate={() => {}} onSelectReservation={() => {}} onReload={() => {}} hours={HOURS} {...props} />,
  )

  it('휴게·영업시간 밖 칸은 음영 + title 글자, 영업 칸은 그대로', () => {
    show()
    expect(cellAt('2026-12-04', '12:30').classList.contains('is-off')).toBe(true)
    expect(cellAt('2026-12-04', '12:30').getAttribute('title')).toBe('휴게시간')
    expect(cellAt('2026-12-04', '13:00').classList.contains('is-off')).toBe(false) // 휴게 종료 시각은 영업
    expect(cellAt('2026-12-04', '12:00').getAttribute('title')).toBe('휴게시간') // 휴게 시작 포함
  })

  it('쉬는 칸에도 놓인다(낡은 69로 막지 않음 — 확인창 안내 + 서버 19가 판정), 영업 칸도 놓인다', () => {
    const onMove = vi.fn()
    show({ onMoveReservation: onMove })
    const li = document.querySelector('[data-reservation-id="1"]').closest('li')
    fire('dragstart', li)
    const off = cellAt('2026-12-04', '12:30')
    fire('dragover', off)
    expect(off.classList.contains('is-drop-blocked')).toBe(false)
    expect(off.classList.contains('is-off')).toBe(true) // 음영 표시는 그대로
    fire('drop', off)
    expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ reservationId: 1 }), '2026-12-04T12:30:00')
    fire('dragstart', li)
    const open = cellAt('2026-12-04', '14:00')
    fire('dragover', open)
    fire('drop', open)
    expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ reservationId: 1 }), '2026-12-04T14:00:00')
  })
})

describe('M-02 운영시간 사전 확인 (P2-E1)', () => {
  let fetchMock
  const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const ok = (data) => jsonResponse(200, { success: true, data, error: null })
  const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text)
  const settle = () => act(async () => {})
  const calls = (method) => fetchMock.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method)
  const ITEMS = [{ itemId: 1, name: '엔진오일' }]
  const VEHICLE = { vehicleId: 4, plateNumber: '78라0004', customerId: 4, customerName: '최지은', phone: '010-0000-0004' }
  const fakePicker = ({ onChange }) => <button type="button" onClick={() => onChange(VEHICLE)}>차량 고르기</button>
  const OWNER = { staffId: 1, role: 'OWNER' }

  beforeEach(() => {
    // 서울 2026-12-03 09:10 고정 → 12-04(금)는 앞날
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T00:10:00Z'))
    fetchMock = vi.fn((url) => (url === '/api/staff/assignees'
      ? Promise.resolve(ok({ items: [{ staffId: 1, name: '박사장', role: 'OWNER', colorIndex: 0 }] }))
      : Promise.resolve(ok({ reservationId: 9, status: 'RESERVED', reservedAt: '2026-12-04T14:00:00', vehicleId: 4, version: 0 }))))
    vi.stubGlobal('fetch', fetchMock)
  })

  it('휴게 시각을 고르면 안내(role=status)만 보이고 저장은 서버로 보낸다 — 화면 69가 낡았고 서버가 받으면 그대로 등록', async () => {
    const onSaved = vi.fn()
    render(<ReservationFormModal mode="create" initialDate="2026-12-04" items={ITEMS} login={OWNER} vehiclePicker={fakePicker}
      onSaved={onSaved} onClose={vi.fn()} onOpenExisting={vi.fn()} hours={HOURS} />)
    await settle()
    click(button('차량 고르기'))
    click(button('12:30'))
    const hint = document.querySelector('.rsv-form__hint[role="status"]').textContent
    expect(hint).toContain('휴게시간입니다. 예약할 때 운영시간을 다시 확인합니다.')
    expect(hint).not.toContain('예약할 수 없습니다') // 사전 안내는 단정하지 않음(#275)
    click(button('등록'))
    await settle()
    expect(calls('POST')).toHaveLength(1)
    expect(onSaved).toHaveBeenCalledTimes(1)
  })

  it('서버가 400 OUTSIDE_BUSINESS_HOURS면 시각 칸 오류(입력 유지, 다시 보내지 않음), 정비사에게는 설정 안내 없음', async () => {
    fetchMock.mockImplementation((url) => (url === '/api/staff/assignees'
      ? Promise.resolve(ok({ items: [{ staffId: 2, name: '김정비', role: 'MECHANIC', colorIndex: 1 }] }))
      : Promise.resolve(jsonResponse(400, { success: false, data: null, error: { code: 'OUTSIDE_BUSINESS_HOURS', message: '서버 문구', fieldErrors: [], details: { reason: 'BREAK' } } }))))
    render(<ReservationFormModal mode="create" initialDate="2026-12-04" items={ITEMS} login={{ staffId: 2, role: 'MECHANIC' }} vehiclePicker={fakePicker}
      onSaved={vi.fn()} onClose={vi.fn()} onOpenExisting={vi.fn()} hours={HOURS} />)
    await settle()
    click(button('차량 고르기'))
    click(button('12:30'))
    click(button('등록'))
    await settle()
    expect(calls('POST')).toHaveLength(1)
    expect(document.body.textContent).toContain('휴게시간이라 예약할 수 없습니다.')
    expect(document.body.textContent).not.toContain('「사업장정보」에서 바꿀 수 있습니다')
    expect(document.querySelector('button[aria-pressed="true"]')?.textContent.trim()).toBe('12:30')
  })

  it('변경: 원래 일시가 지금 쉬는 칸이어도(운영시간을 나중에 바꿈) 담당만 바꾸는 저장은 막지 않는다', async () => {
    const onSaved = vi.fn()
    const target = {
      reservationId: 3, version: 2, reservedAt: '2026-12-04T12:30:00',
      purpose: { items: [{ itemId: 1, name: '엔진오일' }], other: false, memo: null },
      vehicle: { vehicleId: 2, plateNumber: '34나0002', customerName: '이영희' },
      assignee: { staffId: 1, name: '박사장', colorIndex: 0 },
    }
    fetchMock.mockImplementation((url) => (url === '/api/staff/assignees'
      ? Promise.resolve(ok({ items: [{ staffId: 1, name: '박사장', role: 'OWNER', colorIndex: 0 }, { staffId: 2, name: '김정비', role: 'MECHANIC', colorIndex: 1 }] }))
      : Promise.resolve(ok({ reservationId: 3, status: 'RESERVED', reservedAt: '2026-12-04T12:30:00', vehicleId: 2, version: 3 }))))
    render(<ReservationFormModal mode="edit" target={target} items={ITEMS} login={OWNER} onSaved={onSaved} onClose={vi.fn()} onOpenExisting={vi.fn()} hours={HOURS} />)
    await settle()
    expect(document.body.textContent).not.toContain('휴게시간이라 예약할 수 없습니다.')
    expect(document.body.textContent).not.toContain('휴게시간입니다.')
    const select = document.querySelector('select[id$="-assignee"]')
    act(() => { select.value = '2'; select.dispatchEvent(new Event('change', { bubbles: true })) })
    click(button('저장'))
    await settle()
    expect(calls('PATCH')).toHaveLength(1)
  })
})
