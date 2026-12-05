import SharedAddressSearchDialog from '@/shared/ui/AddressSearchDialog.jsx'
import { searchAddress } from '../api'
import { ADDRESS_SEARCH_TEXT } from '../shopFlow'

// S-10 정비소 주소 검색 (API 59). 대화상자 자체는 shared/ui(사장 사업장정보 73과 공용) — 여기서는 관리자 검색 함수만 넘긴다.
// props: stacked, onPick(roadAddress), onClose()
export default function AddressSearchDialog(props) {
  // S-10은 상세주소 칸이 따로 있어 그 안내 문구를 쓴다(develop S-10 개편)
  return <SharedAddressSearchDialog {...props} search={searchAddress} subtitle={ADDRESS_SEARCH_TEXT.subtitle} />
}
