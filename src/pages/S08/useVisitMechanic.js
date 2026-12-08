import { useState } from 'react'
import { ROLE_LABEL } from '@/features/auth/api'
import { useMe } from '@/features/auth/useMe'
import { defaultMechanic } from '@/features/maintenance/mechanicFlow'
import { useAssignees } from '@/features/reservation/useAssignees'
import { useReservationPanel } from '@/features/reservation/useReservationPanel'

// S-08 담당 정비사 칸의 상태 (#133 R12에서 VisitRecordPage.jsx에서 옮김, 동작 그대로).
// 후보는 08 36, 기본값은 예약의 담당(08 17) → 로그인 계정(08 03) (P0-나머지 #62, 09 S-08 5번·05 POL-59).
// reservation(36·17)·auth(03)·maintenance(기본값 규칙)는 이 화면(pages)에서만 합친다(CONVENTIONS 7장).
// 기본값을 정하는 동안과 후보 조회 실패 때는 status가 'ready'가 아니어서 저장을 막는다(입력값은 그대로).
export function useVisitMechanic({ fromReservation, reservationId }) {
  const assignees = useAssignees()
  const { me, error: meError } = useMe()
  // 예약에서 왔을 때만 17을 부른다(reservationId가 null이면 부르지 않음). 담당 기본값을 읽는 데만 쓴다
  const reservation = useReservationPanel(reservationId ?? null)
  /** 사람이 고른 담당. null이면 기본값을 쓴다 */
  const [choice, setChoice] = useState(null)
  const [error, setError] = useState(null)

  // 담당 기본값은 후보(36)·로그인 계정(03)·예약(17, 예약에서 왔을 때)을 모두 읽은 뒤에 정한다(실패도 읽은 것으로 본다)
  const candidates = assignees.data ?? []
  const defaultsSettled = (me != null || meError != null) && (!fromReservation || reservation.status !== 'loading')
  const status = assignees.status === 'error' ? 'error' : assignees.status === 'ready' && defaultsSettled ? 'ready' : 'loading'
  const fallback = defaultMechanic({
    candidateIds: candidates.map((c) => c.staffId),
    fromReservation,
    reservationAssigneeId: reservation.data?.reservation.assignee?.staffId ?? null,
    loginStaffId: me?.staffId ?? null,
  })
  const mechanicId = status === 'ready' ? (choice ?? fallback.mechanicId) : null
  const options = candidates.map((c) => ({ staffId: c.staffId, label: `${c.name} (${ROLE_LABEL[c.role] ?? c.role})` }))

  return {
    status,
    options,
    mechanicId,
    /** 예약 담당을 쓸 수 없어 다른 기본값으로 바뀐 안내를 보일지 (사람이 고르기 전, 준비된 뒤에만) */
    reservationFallbackNotice: status === 'ready' && choice == null && fallback.reservationFallback,
    fallbackMechanicId: fallback.mechanicId,
    error,
    setError,
    loadError: assignees.error,
    reload: assignees.reload,
    choose(staffId) {
      setChoice(staffId)
      setError(null)
    },
  }
}
