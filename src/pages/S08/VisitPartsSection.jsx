import PartUsageEditor from '@/features/inventory/components/PartUsageEditor.jsx'

// S-08 「사용 부품」 카드 (P2-E4 2단계, chagok-docs#335 계약 5장, 08 12 `parts`). 선택 칸 — 비워 두면 12에 `parts`를 보내지 않는다.
// inventory(부품 고르기·줄 규칙)와 maintenance(12 저장)는 이 화면에서만 합친다(CONVENTIONS 7장).
export default function VisitPartsSection({ rows, errors, disabled, onChange }) {
  return (
    <section className="s08__card s08__card--padded" aria-labelledby="s08-parts-title">
      <h2 id="s08-parts-title" className="s08__section-title">
        사용 부품
      </h2>
      <p className="s08__section-meta">이 방문에 쓴 부품을 고르세요(선택). 정비소 재고로 고른 수량만큼 저장할 때 재고가 줄어듭니다.</p>
      <div className="s08__section-body">
        <PartUsageEditor idPrefix="s08-parts" rows={rows} errors={errors} disabled={disabled} onChange={onChange} />
      </div>
    </section>
  )
}
