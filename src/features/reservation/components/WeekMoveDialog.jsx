import { useState } from 'react'
import { offHint, offMessage, reservationOff } from '../businessHours'
import ConfirmDialog from '@/shared/ui/ConfirmDialog.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { updateReservation } from '../api'
import { CONFIRM_BACK_LABEL, reservedAtText } from '../panelFlow'
import { slotCountOf } from '../slots'
import './ReservationPanel.css'

// 주 보기 드래그 이동 확인 (P2-B2b, chagok-frontend#198). 대상(차량번호 · 고객)과 이전 → 새 일시를 보이고 확인하면 08 19 변경.
// - 요청 본문은 { version, reservedAt }만 — 19는 보낸 필드만 바꾸므로 예약 목적·메모·담당은 그대로다(08 19).
//   소요 칸(slotCount, D-21 개정)도 그대로라 운영시간 미리 알림·일시 글자는 그 칸 수로 본다.
//   version은 주 보기 목록(15)이 준 값. 저장 중 두 번 눌러도 한 번(ConfirmDialog 잠금, POL-120).
// - 성공: onMoved(19 응답) 뒤 닫는다. 실패: 대화상자 안에 서버 문구(ErrorNotice)를 보이고 닫지 않는다. 표는 저장 전에 바꾸지 않았으므로
//   카드는 원래 자리에 그대로다.
//   · 409 CONCURRENT_MODIFICATION·INVALID_STATUS_TRANSITION(다른 직원이 먼저 바꾸거나 끝냄): onConflict로 목록을 다시 부른다(08 19 화면 처리).
//   · 400·404·409(같은 요청이 다시 성공할 수 없음)는 확인 버튼을 거두고 [돌아가기]만 남긴다(#134 규칙). 네트워크·500은 사람이 다시 누를 수 있다.
//   자동 재전송은 없다(POL-125).
// - P2-E1: 새 일시가 69 기준 쉬는 시간이면 안내(role="status")만 보인다. 옮기기는 막지 않는다(hours가 낡을 수 있음, 서버 19가 판정).
//   「설정에서 바꿀 수 있다」는 사장(role OWNER)에게만.
// props: move = { reservation(15 목록 항목), reservedAt(새 일시) }, onMoved(saved), onConflict(), onClose(), hours(69, 선택), role(03, 선택)

/** 목록을 다시 불러와야 하는 409 (08 19 「화면 처리」) */
const RELOAD_CODES = new Set(['CONCURRENT_MODIFICATION', 'INVALID_STATUS_TRANSITION'])

export default function WeekMoveDialog({ move, onMoved, onConflict, onClose, hours = null, role = null }) {
  const [error, setError] = useState(null)
  const r = move.reservation
  const slots = slotCountOf(r)
  const off = reservationOff(move.reservedAt, hours, slots)
  const final = error !== null && error.status >= 400 && error.status < 500

  async function save() {
    setError(null)
    try {
      const saved = await updateReservation(r.reservationId, { version: r.version, reservedAt: move.reservedAt })
      onMoved(saved)
      return undefined
    } catch (caught) {
      setError(caught)
      if (RELOAD_CODES.has(caught?.code)) onConflict()
      return false
    }
  }

  return (
    <ConfirmDialog
      title="예약 시간을 옮길까요?"
      backLabel={CONFIRM_BACK_LABEL}
      confirmLabel="옮기기"
      pendingText="옮기는 중…"
      tone="primary"
      hideConfirm={final}
      onConfirm={save}
      onClose={onClose}
    >
      <p className="rsv-confirm__target">
        <strong>
          {r.plateNumber} · {r.customerName}
        </strong>
        <span>
          {reservedAtText(r.reservedAt, slots)} → <b>{reservedAtText(move.reservedAt, slots)}</b>
        </span>
      </p>
      <p className="rsv-confirm__desc">예약 목적·메모·담당·소요 시간은 그대로 둡니다.</p>
      {off && !error && <p className="rsv-confirm__desc" role="status">{offHint(off, role)}</p>}
      {error && (
        <ErrorNotice
          error={error}
          tone={RELOAD_CODES.has(error.code) ? 'warn' : 'error'}
          body={RELOAD_CODES.has(error.code) ? '최신 예약을 다시 불러왔습니다. 캘린더에서 확인해 주세요.'
            : error.code === 'OUTSIDE_BUSINESS_HOURS' && error.details?.reason ? offMessage(error.details.reason, role) : undefined}
        />
      )}
    </ConfirmDialog>
  )
}
