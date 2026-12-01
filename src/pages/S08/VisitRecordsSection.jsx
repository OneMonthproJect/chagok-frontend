import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import { RELOAD_LABEL } from '@/features/customer/searchFlow'
import ItemRecordRows from '@/features/maintenance/components/ItemRecordRows.jsx'
import { VISIT_MESSAGES as M } from '@/features/maintenance/visitRecordFlow'

// S-08 「항목 기록」 카드 (#133 R12에서 VisitRecordPage.jsx에서 옮김, 동작 그대로).
// 항목(08 13) 조회 실패는 사람이 누르는 다시 불러오기(POL-125), 읽는 중에는 자리만 보인다.
export default function VisitRecordsSection({ items, rows, form, errors, today, onChange }) {
  return (
    <section className="s08__card s08__card--padded" aria-labelledby="s08-records-title">
      <h2 id="s08-records-title" className="s08__section-title">
        {M.RECORDS_TITLE}
      </h2>
      <p className="s08__section-meta">{M.RECORDS_DESCRIPTION}</p>
      <div className="s08__section-body">
        {items.status === 'error' ? (
          <ErrorNotice title={M.ITEMS_FAILED} error={items.error} onRetry={items.reload} retryLabel={RELOAD_LABEL} />
        ) : !items.data ? (
          <span className="s08__section-loading" role="status" aria-label="불러오는 중" />
        ) : (
          <ItemRecordRows items={rows} form={form} errors={errors} today={today} onChange={onChange} />
        )}
      </div>
    </section>
  )
}
