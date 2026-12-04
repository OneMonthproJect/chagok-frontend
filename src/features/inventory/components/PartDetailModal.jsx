import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ConfirmDialog from '@/shared/ui/ConfirmDialog.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import Pagination from '@/shared/ui/Pagination.jsx'
import { PAGE_SIZE } from '@/shared/lib/paging'
import { setPartActive } from '../api'
import { CATEGORY_LABEL, MOVEMENT_LABEL, formatDelta, formatQuantity } from '../inventoryRules'
import { useMovements, usePart } from '../useInventory'
import MovementModal from './MovementModal.jsx'
import PartFormModal from './PartFormModal.jsx'
import StockBadge from './StockBadge.jsx'

// 부품 상세 (76) + 이동 이력 (82) + 수정(78)·입출고(81)·비활성화(79)/다시 쓰기(80) (S-14, 계약 chagok-docs#335 issuecomment-7396500191).
// - 상세·이력은 열 때 한 번 부르고, 저장이 끝나면 서버 응답으로 바꾸거나 다시 부른다. 실패는 안내 + 다시 불러오기(POL-125).
// - 이력은 최신순 10개씩 + 쪽 번호(P1-보완 목록 규칙). 전후 수량은 서버 값 그대로.
// - 사용 안 함 부품: 정보 수정은 숨기고, 입출고는 줄이는 쪽만(확정값 5 — 남은 재고 정리, 서버가 들이는 유형을 409). 다시 쓰기(80)로 돌린다. 삭제는 없다.
// - 정비사·관리자는 이 화면에 오지 않는다(S-14 사장만, 확정값 2). 막는 것은 서버 403.
// 사용: <PartDetailModal partId={n} onClose={…} onChanged={() => 목록 다시 읽기} />

/** 08 0.1 일시 "2026-11-24T10:00:00"(서울) → "2026-11-24 10:00". 시간대 변환 없이 글자만 바꾼다 */
function dateTime(value) {
  if (!value) return '—'
  return value.slice(0, 16).replace('T', ' ')
}

export default function PartDetailModal({ partId, onClose, onChanged }) {
  const detail = usePart(partId)
  const [moveTick, setMoveTick] = useState(0)
  const [page, setPage] = useState(0)
  const [dialog, setDialog] = useState(null) // 'edit' | 'move' | 'active'
  const [done, setDone] = useState(null)
  const [override, setOverride] = useState(null) // 저장 응답으로 받은 최신 Part
  const part = override && override.partId === partId && (!detail.data || override.version >= detail.data.version) ? override : detail.data

  const saved = (next, message) => {
    setOverride(next)
    setDialog(null)
    setDone(message)
    onChanged?.()
  }

  return (
    <Modal open size="lg" title={part ? part.name : '부품 상세'} subtitle={part ? `품번 ${part.partNo}` : undefined} onClose={onClose}>
      {detail.status === 'error' && !part && detail.error?.status === 404 && (
        // 없는 부품·다른 정비소 부품(격리 404) — 다시 불러와도 성공할 수 없으므로 닫기만(POL-128)
        <>
          <EmptyState compact title="찾을 수 없는 부품입니다." description="이미 지워졌거나 이 정비소의 부품이 아닙니다." />
          <Button variant="secondary" onClick={onClose}>닫기</Button>
        </>
      )}
      {detail.status === 'error' && !part && detail.error?.status !== 404 && (
        <ErrorNotice title="부품 정보를 불러오지 못했습니다." error={detail.error} onRetry={detail.reload} retryLabel="다시 불러오기" />
      )}
      {!part && detail.status !== 'error' && <p role="status">불러오는 중…</p>}
      {part && (
        <div className="part-detail">
          {done && <ErrorNotice tone="success" title={done} />}
          <div className="part-detail__summary">
            <div>
              <span className="part-detail__label">현재고</span>
              <strong className="part-detail__qty">{formatQuantity(part.currentQuantity, part.unit)}</strong>
              <StockBadge status={part.stockStatus} />
              {!part.active && <span className="part-tag">사용 안 함</span>}
            </div>
            <div className="part-detail__actions">
              <Button size="sm" onClick={() => { setDone(null); setDialog('move') }}>{part.active ? '입출고' : '재고 정리'}</Button>
              {part.active && <Button size="sm" variant="secondary" onClick={() => { setDone(null); setDialog('edit') }}>정보 수정</Button>}
              <Button size="sm" variant={part.active ? 'ghost' : 'secondary'} onClick={() => { setDone(null); setDialog('active') }}>
                {part.active ? '사용 안 함으로' : '다시 쓰기'}
              </Button>
            </div>
          </div>
          <dl className="part-detail__info">
            <div><dt>안전재고</dt><dd>{formatQuantity(part.safetyQuantity, part.unit)}</dd></div>
            <div><dt>분류</dt><dd>{CATEGORY_LABEL[part.category] ?? part.category}</dd></div>
            <div><dt>제조사</dt><dd>{part.manufacturer ?? '—'}</dd></div>
            <div><dt>규격</dt><dd>{part.spec ?? '—'}</dd></div>
            <div><dt>보관 위치</dt><dd>{part.location ?? '—'}</dd></div>
            <div><dt>공급업체</dt><dd>{part.supplierName ?? '—'}</dd></div>
            <div><dt>최근 입고</dt><dd>{dateTime(part.lastInAt)}</dd></div>
            <div><dt>최근 정비 사용</dt><dd>{dateTime(part.lastUsedAt)}</dd></div>
          </dl>
          <MovementHistory key={`${partId}:${moveTick}`} partId={partId} unit={part.unit} page={page} onPage={setPage} />
        </div>
      )}

      {dialog === 'edit' && part && (
        <PartFormModal stacked part={part} refreshing={detail.status === 'loading'} onConflict={detail.reload} onClose={() => setDialog(null)} onSaved={(next) => saved(next, '부품 정보를 저장했습니다.')} />
      )}
      {dialog === 'move' && part && (
        <MovementModal
          part={part}
          refreshing={detail.status === 'loading'}
          onConflict={detail.reload}
          onClose={() => setDialog(null)}
          onSaved={({ part: next, movement }) => {
            setPage(0)
            setMoveTick((n) => n + 1)
            saved(next, `${MOVEMENT_LABEL[movement.type]}: ${formatQuantity(movement.beforeQuantity, next.unit)} → ${formatQuantity(movement.afterQuantity, next.unit)}`)
          }}
        />
      )}
      {dialog === 'active' && part && (
        <ActiveDialog part={part} onClose={() => setDialog(null)} onStale={detail.reload} onDone={(next) => saved(next, next.active ? '다시 쓰는 부품으로 돌렸습니다.' : '사용 안 함으로 바꿨습니다. 목록의 「사용 안 함 부품 보기」에서 볼 수 있습니다.')} />
      )}
    </Modal>
  )
}

function MovementHistory({ partId, unit, page, onPage }) {
  const moves = useMovements(partId, page, PAGE_SIZE)
  const data = moves.data
  return (
    <section className="part-history" aria-labelledby="part-history-title">
      <h3 id="part-history-title" className="part-history__title">입출고 이력</h3>
      {moves.status === 'error' && (
        <ErrorNotice title="이력을 불러오지 못했습니다." error={moves.error} onRetry={moves.reload} retryLabel="다시 불러오기" />
      )}
      {!data && moves.status !== 'error' && <p role="status">불러오는 중…</p>}
      {data && data.totalElements === 0 && <EmptyState compact title="이력이 없습니다." />}
      {data && data.totalElements > 0 && (
        <>
          <div className="part-table-wrap">
            <table className="part-table part-table--history">
              <thead>
                <tr>
                  <th scope="col">일시</th>
                  <th scope="col">유형</th>
                  <th scope="col" className="num">증감</th>
                  <th scope="col" className="num">전 → 후</th>
                  <th scope="col">담당</th>
                  <th scope="col">관련·메모</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((m) => (
                  <tr key={m.movementId}>
                    <td>{dateTime(m.createdAt)}</td>
                    <td>{MOVEMENT_LABEL[m.type] ?? m.type}</td>
                    <td className={`num ${m.delta < 0 ? 'part-delta--out' : 'part-delta--in'}`}>{formatDelta(m.delta, unit)}</td>
                    <td className="num">{formatQuantity(m.beforeQuantity, unit)} → {formatQuantity(m.afterQuantity, unit)}</td>
                    <td>{m.staffName}</td>
                    <td>{[m.plateNumber, m.memo].filter(Boolean).join(' · ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            total={data.totalElements}
            size={PAGE_SIZE}
            count={data.items.length}
            busy={moves.status === 'loading'}
            label="입출고 이력 쪽"
            onChange={onPage}
          />
        </>
      )}
    </section>
  )
}

function ActiveDialog({ part, onClose, onDone, onStale }) {
  const [error, setError] = useState(null)
  const next = !part.active
  // 성공하면 onDone이 대화상자를 닫는다(false로 ConfirmDialog의 onClose를 건너뜀). 실패는 대화상자 안에 안내, 다시 보내지 않는다(POL-125).
  // 409(이미 바뀜·다른 곳에서 먼저 바뀜)·404는 같은 요청이 다시 성공할 수 없어 확인 버튼을 숨기고 상세를 다시 읽는다.
  const stale = ['CONCURRENT_MODIFICATION', 'INVALID_STATUS_TRANSITION', 'NOT_FOUND'].includes(error?.code)
  const confirm = () =>
    setPartActive(part.partId, next, { version: part.version })
      .then((saved) => { onDone(saved); return false })
      .catch((e) => {
        setError(e)
        if (['CONCURRENT_MODIFICATION', 'INVALID_STATUS_TRANSITION', 'NOT_FOUND'].includes(e?.code)) onStale()
        return false
      })
  return (
    <ConfirmDialog
      stacked
      title={next ? '다시 쓰는 부품으로 돌릴까요?' : '사용 안 함으로 바꿀까요?'}
      subtitle={part.name}
      confirmLabel={next ? '다시 쓰기' : '사용 안 함으로'}
      tone={next ? 'primary' : 'danger'}
      hideConfirm={stale}
      onConfirm={confirm}
      onClose={onClose}
    >
      <p>{next ? '목록과 정비 부품 선택에 다시 나옵니다.' : '목록과 정비 부품 선택에서 빠집니다. 지난 이력은 그대로 남고, 언제든 다시 쓸 수 있습니다.'}</p>
      {error && <ErrorNotice error={error} />}
    </ConfirmDialog>
  )
}
