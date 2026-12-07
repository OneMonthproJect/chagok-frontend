import { useState } from 'react'
import ReservationPanel from '@/features/reservation/components/ReservationPanel.jsx'
import ReservationFormModal from '@/features/reservation/components/ReservationFormModal.jsx'
import { useReservationPanel } from '@/features/reservation/useReservationPanel'

// S-02 예약 상세 패널 조립 (#133 R12에서 HomePage.jsx에서 나눔, 동작 그대로)
/**
 * 패널이 열렸을 때만 17을 부른다. 409 뒤에는 목록도 다시 불러 같은 상태를 보인다(목록·패널이 어긋나지 않게).
 * [변경] → M-02 변경 모드: 패널이 읽은 예약(version·담당 포함)으로 열고, 저장되면 패널·목록을 다시 불러온다.
 * M-02의 409(같은 차량 유효 예약·담당 중복)에서 [기존/겹친 예약 보기] → 그 예약의 패널로 바꾼다(#37).
 */
export default function HomeReservationPanel({ reservationId, items, login, hours = null, onClose, onConflict, onStatusChanged, onCompleted, onEdited, onOpenVehicle, onOpenReservation }) {
  const role = login?.role ?? null // 정정 대화상자의 상태 선택(#33)
  const panel = useReservationPanel(reservationId)
  const [editTarget, setEditTarget] = useState(null)

  async function complete() {
    const result = await panel.complete()
    if (result.kind === 'completed') onCompleted(result.data)
    else if (result.kind === 'conflict') onConflict()
  }

  /** [취소]·[노쇼] 확인 뒤 (#31). 패널은 hook이 다시 읽고, 목록·요약은 바뀌었거나(성공) 어긋났을 수 있어(409) 다시 부른다 */
  async function changeStatus(action, cancelReason) {
    const result = await panel.changeStatus(action, cancelReason)
    if (result.kind === 'changed') onStatusChanged()
    else if (result.kind === 'conflict') onConflict()
  }

  /** [방문 접수]·[정정] (#33). 결과는 패널(대화상자)이 쓰고, 여기서는 목록·요약만 맞춘다 */
  async function start(body, options) {
    const result = await panel.start(body, options)
    if (result.kind === 'changed') onStatusChanged()
    else if (result.kind === 'conflict') onConflict()
    return result
  }

  async function correct(body, options) {
    const result = await panel.correct(body, options)
    if (result.kind === 'changed') onStatusChanged()
    else if (result.kind === 'conflict') onConflict()
    return result
  }

  function openEdit(data) {
    setEditTarget({
      reservationId: data.reservation.reservationId,
      version: data.reservation.version,
      reservedAt: data.reservation.reservedAt,
      purpose: data.reservation.purpose,
      vehicle: { vehicleId: data.vehicle.vehicleId, plateNumber: data.vehicle.plateNumber, customerName: data.customer.name },
      assignee: data.reservation.assignee ?? null,
      slotCount: data.reservation.slotCount, // 소요 칸(D-21 개정) — 없으면 formFromReservation이 1칸
    })
  }

  return (
    <>
      <ReservationPanel
        panel={panel}
        role={role}
        onClose={onClose}
        onComplete={complete}
        onEdit={openEdit}
        onStatusChange={changeStatus}
        onStart={start}
        onCorrect={correct}
        onOpenVehicle={onOpenVehicle}
      />
      {editTarget && (
        <ReservationFormModal
          mode="edit"
          target={editTarget}
          items={items}
          login={login}
          hours={hours}
          onSaved={(saved) => {
            setEditTarget(null)
            panel.reload()
            onEdited(saved)
          }}
          onClose={() => setEditTarget(null)}
          onConflict={() => {
            panel.reload()
            onConflict()
          }}
          onOpenExisting={(id) => {
            setEditTarget(null)
            onOpenReservation(id)
          }}
        />
      )}
    </>
  )
}
