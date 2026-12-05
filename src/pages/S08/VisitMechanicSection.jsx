import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import MechanicSelect from '@/features/maintenance/components/MechanicSelect.jsx'
import { MECHANIC_MESSAGES } from '@/features/maintenance/mechanicFlow'

// S-08 「담당 정비사」 카드 (#133 R12에서 VisitRecordPage.jsx에서 옮김, 동작 그대로). 상태는 useVisitMechanic.
export default function VisitMechanicSection({ mechanic }) {
  return (
    <section className="s08__card s08__card--padded" aria-labelledby="s08-mechanic-title">
      <h2 id="s08-mechanic-title" className="s08__section-title">
        {MECHANIC_MESSAGES.TITLE}
      </h2>
      <div className="s08__section-body">
        {mechanic.reservationFallbackNotice && (
          <ErrorNotice
            tone="info"
            title={
              mechanic.fallbackMechanicId != null
                ? MECHANIC_MESSAGES.RESERVATION_FALLBACK
                : MECHANIC_MESSAGES.RESERVATION_FALLBACK_EMPTY
            }
          />
        )}
        <MechanicSelect
          status={mechanic.status}
          options={mechanic.options}
          value={mechanic.mechanicId}
          error={mechanic.error ?? undefined}
          loadError={mechanic.loadError ?? undefined}
          onChange={mechanic.choose}
          onRetry={mechanic.reload}
        />
      </div>
    </section>
  )
}
