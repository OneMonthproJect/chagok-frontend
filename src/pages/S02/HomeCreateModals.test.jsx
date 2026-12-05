// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import HomeCreateModals from './HomeCreateModals.jsx'

// #133 R12: M-02 안 차량 선택기 ↔ M-01 연결(이 파일로 옮긴 조립)만 본다. 각 모달 자체는 feature 테스트가 본다.
// M-02·VehiclePicker·M-01을 가짜로 바꿔 「M-01로 등록한 차량이 M-02 차량 칸에 채워지는지」만 확인한다.
vi.mock('@/features/reservation/components/ReservationFormModal.jsx', () => ({
  default: function FakeReservationFormModal({ initialDate, vehiclePicker }) {
    const [vehicle, setVehicle] = useState(null)
    return (
      <div role="dialog" aria-label="예약 등록">
        <p data-testid="date">{initialDate}</p>
        {vehiclePicker({ value: vehicle, onChange: setVehicle })}
        <p data-testid="vehicle">{vehicle ? `${vehicle.plateNumber} ${vehicle.customerName} #${vehicle.vehicleId} c${vehicle.customerId}` : '없음'}</p>
      </div>
    )
  },
}))
vi.mock('@/features/customer/components/VehiclePicker.jsx', () => ({
  default: ({ onRegister, featured }) => (
    <>
      <button type="button" data-testid="register" onClick={() => onRegister('12가')}>신규 등록</button>
      <p data-testid="featured">{featured ? `${featured.status} ${featured.options.map((o) => o.vehicleId).join(',')}` : '없음'}</p>
    </>
  ),
}))
// 14 재점검 대상(chagok-frontend#252) — 실제 fetch 대신 상태만 바꿔 넣는다
const targetsState = vi.hoisted(() => ({ current: { kind: 'loading' } }))
vi.mock('@/features/target/useTargets', () => ({ useTargets: () => ({ state: targetsState.current, reload: () => {} }) }))
vi.mock('@/features/customer/components/CustomerVehicleFormModal.jsx', () => ({
  default: ({ initialQuery, onCreated, onClose }) => (
    <div role="dialog" aria-label="신규 고객·차량 등록">
      <p data-testid="query">{initialQuery}</p>
      <button type="button" data-testid="m01-save" onClick={() => onCreated({ vehicleId: 9, plateNumber: '12가3456', customerId: 7, name: '홍길동' })}>저장</button>
      <button type="button" data-testid="m01-close" onClick={onClose}>닫기</button>
    </div>
  ),
}))

afterEach(() => {
  cleanup()
  targetsState.current = { kind: 'loading' }
})

const target = (vehicleId, activeReservation = null) => ({
  customerId: vehicleId, customerName: `고객${vehicleId}`, phone: '010-****-0001', vehicleId, plateNumber: `00가${vehicleId}`,
  targetItems: [{ itemId: 1, name: '엔진오일', status: 'DUE', nextDueDate: '2026-11-14', baseDate: '2026-05-14', lastDecline: null, lastCaution: null }],
  activeReservation, contactedAt: null,
})

const $ = (id) => document.querySelector(`[data-testid="${id}"]`)
const m01Open = () => document.querySelector('[aria-label="신규 고객·차량 등록"]') !== null

function renderModals() {
  render(<HomeCreateModals initialDate="2026-12-04" items={[]} login={null} onSaved={vi.fn()} onClose={vi.fn()} onOpenExisting={vi.fn()} />)
}

describe('HomeCreateModals (S-02 M-02 + M-01 조립)', () => {
  it('M-01로 등록한 차량을 M-02 차량 칸에 채우고 M-01을 닫는다', () => {
    renderModals()
    expect($('date').textContent).toBe('2026-12-04')
    expect(m01Open()).toBe(false)

    click($('register'))
    expect(m01Open()).toBe(true)
    expect($('query').textContent).toBe('12가')

    click($('m01-save'))
    expect(m01Open()).toBe(false)
    expect($('vehicle').textContent).toBe('12가3456 홍길동 #9 c7')
  })

  it('M-01을 닫으면 M-02 차량 칸은 그대로다', () => {
    renderModals()
    click($('register'))
    click($('m01-close'))
    expect(m01Open()).toBe(false)
    expect($('vehicle').textContent).toBe('없음')
  })

  it('14 결과로 추천을 골라 차량 선택기에 넘긴다(정렬 앞, 유효 예약 제외), 불러오는 중·실패도 그대로 전한다', () => {
    renderModals()
    expect($('featured').textContent).toBe('loading ')
    cleanup()
    targetsState.current = { kind: 'ok', data: { asOf: '2026-12-06', items: [target(1, { reservationId: 5, reservedAt: '2026-12-08T10:00:00' }), target(2), target(3), target(4)] } }
    renderModals()
    expect($('featured').textContent).toBe('ready 2,3')
    cleanup()
    targetsState.current = { kind: 'error', error: new Error('x') }
    renderModals()
    expect($('featured').textContent).toBe('error ')
  })
})
