import { useNavigate } from 'react-router-dom'
import Button from '@/shared/ui/Button.jsx'
import ShopCreateForm from '@/features/admin/components/ShopCreateForm.jsx'
import { PATHS } from '@/app/paths'
import './ShopAdminPage.css'

// S-10 정비소 개설 화면 (/admin/shops/new — 목록과 나눔, chagok-frontend#187 2026-12-04 사용자 결정). 09 S-10, 04 F-ADM-01, 08 8.1 32.
// - 칸·검사·실패 처리는 ShopCreateForm 그대로(POL-120·121·125, 409 아이디 칸). 응답 없음도 폼이 이 화면 안에서 31로 확인해 알린다
//   (입력 유지, 다시 개설은 사람이 — 같은 정비소를 두 번 만들지 않게).
// - 성공하면 목록(/admin)으로 돌아가 완료 안내를 보인다(location.state.createdShopName, 목록은 새로 불러온다).
// - [목록으로]·[취소]는 요청 없이 목록으로. 입력값은 이 화면 상태에만 두므로 떠나면 사라진다(브라우저 저장소에 두지 않음, POL-148).

export default function ShopCreatePage() {
  const navigate = useNavigate()
  const toList = () => navigate(PATHS.ADMIN)

  return (
    <div className="s10">
      <header className="s10__header">
        <h1 className="s10__title">정비소 개설</h1>
        <Button variant="secondary" onClick={toList}>
          목록으로
        </Button>
      </header>

      <section className="s10__card s10__card--padded">
        <ShopCreateForm onCreated={(_data, name) => navigate(PATHS.ADMIN, { state: { createdShopName: name } })} onCancel={toList} />
      </section>
    </div>
  )
}
