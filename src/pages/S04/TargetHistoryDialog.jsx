import { useVehicleDetail } from '@/features/customer/useVehicleDetail'
import VisitHistoryDialog from '@/features/maintenance/components/VisitHistoryDialog.jsx'

// S-04 「점검 이력」 → 공통 「정비 이력」 대화상자 (P1-보완 03, chagok-docs#317).
// 14 대상 줄에는 차종·연식·최근 주행거리가 없어 08 09(features/customer useVehicleDetail)로 채운다 — 두 feature를 여기(pages)서 합친다.
// - 차량 정보 불러오는 중·실패·없음은 「불러오지 못함」으로 따로 보이고, 미입력(null)과 섞지 않는다(대화상자가 구분).
// - 지금 재점검 대상인 항목(14 targetItems)은 이력에서 「재점검 대상」 꼬리표로 표시만 한다(계산 없음).
// - 재점검 목록에 있다고 권한을 더 주지 않는다: 이력 조회(11)·차량(09)은 지금처럼 사장·정비사의 자기 정비소 권한 그대로(06).
export default function TargetHistoryDialog({ target, onClose }) {
  const vehicle = useVehicleDetail(target.vehicleId)
  const data = vehicle.status === 'ready' ? vehicle.data : null
  const summary = data
    ? {
        status: 'ready',
        plateNumber: data.plateNumber,
        model: data.model,
        modelYear: data.modelYear,
        latestMileage: data.latestMileage,
        customerName: data.customer.name,
      }
    : {
        status: vehicle.status === 'loading' ? 'loading' : 'error',
        plateNumber: target.plateNumber,
        customerName: target.customerName,
        onRetry: vehicle.status === 'error' ? vehicle.reload : undefined,
      }
  return (
    <VisitHistoryDialog
      vehicleId={target.vehicleId}
      vehicle={summary}
      highlightItemIds={target.targetItems.map((item) => item.itemId)}
      onClose={onClose}
    />
  )
}
