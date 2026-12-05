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
  default: ({ onRegister }) => <button type="button" data-testid="register" onClick={() => onRegister('12가')}>신규 등록</button>,
}))
vi.mock('@/features/customer/components/CustomerVehicleFormModal.jsx', () => ({
  default: ({ initialQuery, onCreated, onClose }) => (
    <div role="dialog" aria-label="신규 고객·차량 등록">
      <p data-testid="query">{initialQuery}</p>
      <button type="button" data-testid="m01-save" onClick={() => onCreated({ vehicleId: 9, plateNumber: '12가3456', customerId: 7, name: '홍길동' })}>저장</button>
      <button type="button" data-testid="m01-close" onClick={onClose}>닫기</button>
    </div>
  ),
}))

afterEach(cleanup)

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
})
