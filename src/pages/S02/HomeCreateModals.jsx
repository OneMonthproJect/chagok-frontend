import { useRef, useState } from 'react'
import ReservationFormModal from '@/features/reservation/components/ReservationFormModal.jsx'
import VehiclePicker from '@/features/customer/components/VehiclePicker.jsx'
import CustomerVehicleFormModal from '@/features/customer/components/CustomerVehicleFormModal.jsx'
import { recommendedVehicles } from '@/features/target/targetFlow'
import { useTargets } from '@/features/target/useTargets'

// S-02 예약 등록 M-02 + 그 안에서 여는 신규 고객·차량 M-01 (#25) (#133 R12에서 HomePage.jsx에서 나눔, 동작 그대로).
// 차량은 customer의 VehiclePicker, M-01로 새로 등록하면 M-02의 차량 칸을 채운다 — feature끼리 import하지 않고 여기(pages)서 조립.
// 이 컴포넌트는 M-02가 열렸을 때만 그린다(HomePage의 createOpen). M-01은 M-02 위에 겹쳐 뜬다.
// 빈 검색의 「재점검 추천 차량」(chagok-frontend#252): M-02가 열릴 때(이 컴포넌트가 그려질 때) 14를 한 번 부르고, 열린 동안은 같은 결과를 쓴다.
// 닫았다 다시 열면 다시 부른다. 고르는 규칙은 target의 recommendedVehicles(14 정렬 앞, 유효 예약 제외). 실패해도 검색·등록은 그대로(최근 등록으로 대체).
// props: initialDate, items, login, onSaved(saved), onClose, onOpenExisting(id)
export default function HomeCreateModals({ initialDate, items, login, hours = null, onSaved, onClose, onOpenExisting }) {
  const [registerQuery, setRegisterQuery] = useState(null) // M-01을 열 때의 검색어 (null = 닫힘)
  const pickVehicleRef = useRef(null) // M-02 안의 차량 선택 함수 (M-01로 새로 등록한 차량을 채울 때)
  // LIMIT: 추천 2대를 보이려고 14 전체를 부른다(#289 m11). 3000명 시드(demo D) 실측: 대상 94행·32KB, 캐시가 빈 첫 호출 0.18~0.41초,
  //   60초 캐시 안 0.01초 — 등록 창을 막지 않아 그대로 둔다. 대상이 수천 행으로 커지거나 첫 호출이 1초를 넘으면 14에 추천 개수 제한(계약 변경, 결정 이슈)을 검토한다.
  const { state: targets } = useTargets()
  const featured = targets.kind === 'ok' ? { status: 'ready', options: recommendedVehicles(targets.data.items) }
    : { status: targets.kind === 'loading' ? 'loading' : 'error', options: [] }

  function renderVehiclePicker({ value, onChange }) {
    pickVehicleRef.current = onChange
    return <VehiclePicker value={value} onChange={onChange} onRegister={(query) => setRegisterQuery(query ?? '')} featured={featured} />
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
