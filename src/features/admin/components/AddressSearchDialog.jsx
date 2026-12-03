import SharedAddressSearchDialog from '@/shared/ui/AddressSearchDialog.jsx'
import { searchAddress } from '../api'

// S-10 정비소 주소 검색 (API 59). 대화상자 자체는 shared/ui(사장 사업장정보 73과 공용) — 여기서는 관리자 검색 함수만 넘긴다.
// props: stacked, onPick(roadAddress), onClose()
export default function AddressSearchDialog(props) {
  return <SharedAddressSearchDialog {...props} search={searchAddress} />
}
