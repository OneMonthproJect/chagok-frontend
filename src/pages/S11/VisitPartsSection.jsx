import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Skeleton from '@/shared/ui/Skeleton.jsx'
import { replaceVisitParts } from '@/features/inventory/api'
import PartUsageEditor from '@/features/inventory/components/PartUsageEditor.jsx'
import {
  NO_USAGE_ERRORS,
  SOURCE_LABEL,
  clearRowError,
  hasUsageErrors,
  rowsFromUsages,
  toUsageInputs,
  usageFailure,
  usageQuantityText,
  validateUsageRows,
} from '@/features/inventory/partUsageForm'
import { useVisitParts } from '@/features/inventory/useInventory'

// S-11 「사용 부품」 카드 (P2-E4 2단계, chagok-docs#335 계약 2·3·5장): 83으로 읽고, 「사용 부품 고치기」로 84(그 방문의 사용 부품 전체 교체).
// - 버튼은 visitPartsPermission(사장은 늘, 정비사는 그 방문 담당·3일 이내 — 37과 같은 규칙)일 때만 켠다. 서버가 최종(403 안내를 그대로).
// - 84는 보낸 목록으로 바꾸고 서버가 정비소 재고 수량 차이만 보정한다. 모두 빼고 저장하면 사용 부품이 지워지고 재고로 돌아온다.
// - 400 `parts[i].*`·409 INSUFFICIENT_STOCK은 그 줄에, 그 밖의 실패(403·404·409 상태)는 카드 위 안내. 입력값은 둔다(POL-121), 자동 재전송 없음(POL-125).
// - 저장하면 83을 다시 읽는다. 조회 실패는 사람이 누르는 다시 불러오기만.
// inventory(83·84·고르기)와 maintenance(권한 판정)는 이 화면에서만 합친다(CONVENTIONS 7장).
export default function VisitPartsSection({ vehicleId, visitKey, permission }) {
  const parts = useVisitParts(vehicleId, visitKey)
  const [editing, setEditing] = useState(null) // 고치는 중이면 { rows, errors }
  const [notice, setNotice] = useState(null)
  const [pending, setPending] = useState(false)

  const startEdit = () => {
    setNotice(null)
    setEditing({ rows: rowsFromUsages(parts.data?.parts ?? []), errors: NO_USAGE_ERRORS })
  }

  const save = async () => {
    if (!editing || pending) return
    const found = validateUsageRows(editing.rows)
    if (hasUsageErrors(found)) {
      setEditing((prev) => ({ ...prev, errors: found }))
      return
    }
    const sent = editing.rows
    setNotice(null)
    setPending(true)
    try {
      await replaceVisitParts(vehicleId, visitKey, { parts: toUsageInputs(sent) })
      setEditing(null)
      parts.reload()
    } catch (error) {
      const failure = usageFailure(error, sent)
      setEditing((prev) => (prev ? { ...prev, errors: failure.errors } : prev))
      if (!failure.handled) setNotice(error)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="s11__card s11__card--padded" aria-labelledby="s11-parts-title">
      <div className="s11__parts-head">
        <h2 id="s11-parts-title" className="s11__section-title">
          사용 부품
        </h2>
        {!editing && parts.status === 'success' && (
          <Button variant="ghost" size="sm" disabled={!permission.enabled} title={permission.reason ?? undefined} onClick={startEdit}>
            사용 부품 고치기
          </Button>
        )}
      </div>
      {!editing && parts.status === 'success' && !permission.enabled && permission.reason && <p className="s11__note">{permission.reason}</p>}
      {notice && <ErrorNotice title="사용 부품을 저장하지 못했습니다." error={notice} />}
      {editing ? (
        <>
          <PartUsageEditor
            idPrefix="s11-parts"
            rows={editing.rows}
            errors={editing.errors}
            disabled={pending}
            onChange={(rows, partId) => setEditing((prev) => ({ rows, errors: clearRowError(prev.errors, partId) }))}
          />
          <div className="s11__parts-actions">
            <Button variant="ghost" disabled={pending} onClick={() => { setEditing(null); setNotice(null) }}>
              취소
            </Button>
            <Button disabled={pending} onClick={save}>
              저장
            </Button>
          </div>
        </>
      ) : parts.status === 'error' ? (
        <ErrorNotice title="사용 부품을 불러오지 못했습니다." error={parts.error} onRetry={parts.reload} retryLabel="다시 불러오기" />
      ) : parts.status === 'notFound' ? (
        <p className="s11__note">이 방문의 사용 부품을 찾을 수 없습니다.</p>
      ) : !parts.data ? (
        <Skeleton sizes={[48]} />
      ) : parts.data.parts.length === 0 ? (
        <p className="s11__note">기록된 사용 부품이 없습니다.</p>
      ) : (
        <ul className="part-usage__list" aria-label="이 방문의 사용 부품">
          {parts.data.parts.map((u) => (
            <li key={u.partId}>
              <span>
                <strong>{u.name}</strong> <small>{u.partNo}</small>
              </span>
              <span>
                {usageQuantityText(u)} · {SOURCE_LABEL[u.source] ?? u.source}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
