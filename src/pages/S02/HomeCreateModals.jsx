import { useRef, useState } from 'react'
import ReservationFormModal from '@/features/reservation/components/ReservationFormModal.jsx'
import VehiclePicker from '@/features/customer/components/VehiclePicker.jsx'
import CustomerVehicleFormModal from '@/features/customer/components/CustomerVehicleFormModal.jsx'

// S-02 예약 등록 M-02 + 그 안에서 여는 신규 고객·차량 M-01 (#25) (#133 R12에서 HomePage.jsx에서 나눔, 동작 그대로).
// 차량은 customer의 VehiclePicker, M-01로 새로 등록하면 M-02의 차량 칸을 채운다 — feature끼리 import하지 않고 여기(pages)서 조립.
// 이 컴포넌트는 M-02가 열렸을 때만 그린다(HomePage의 createOpen). M-01은 M-02 위에 겹쳐 뜬다.
// props: initialDate, items, login, onSaved(saved), onClose, onOpenExisting(id)
export default function HomeCreateModals({ initialDate, items, login, hours = null, onSaved, onClose, onOpenExisting }) {
  const [registerQuery, setRegisterQuery] = useState(null) // M-01을 열 때의 검색어 (null = 닫힘)
  const pickVehicleRef = useRef(null) // M-02 안의 차량 선택 함수 (M-01로 새로 등록한 차량을 채울 때)

  function renderVehiclePicker({ value, onChange }) {
    pickVehicleRef.current = onChange
    return <VehiclePicker value={value} onChange={onChange} onRegister={(query) => setRegisterQuery(query ?? '')} />
  }

  return (
    <>
      <ReservationFormModal
        mode="create"
        initialDate={initialDate}
        items={items}
        login={login}
        hours={hours}
        vehiclePicker={renderVehiclePicker}
        onSaved={onSaved}
        onClose={onClose}
        onOpenExisting={onOpenExisting}
      />

      {registerQuery !== null && (
        <CustomerVehicleFormModal
          initialQuery={registerQuery}
          context="reservation"
          stacked
          onCreated={(created) => {
            pickVehicleRef.current?.({ vehicleId: created.vehicleId, plateNumber: created.plateNumber, customerId: created.customerId, customerName: created.name })
            setRegisterQuery(null)
          }}
          onClose={() => setRegisterQuery(null)}
        />
      )}
    </>
  )
}
