import { useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import ShopActionDialog from '@/features/admin/components/ShopActionDialog.jsx'
import ShopCreateForm from '@/features/admin/components/ShopCreateForm.jsx'
import ShopInfoEditDialog from '@/features/admin/components/ShopInfoEditDialog.jsx'
import ShopList from '@/features/admin/components/ShopList.jsx'
import { resetOwnerPassword, resumeShop, suspendShop } from '@/features/admin/api'
import { SHOP_ACTION_TEXT, SHOP_EDIT_TEXT, shopActionErrorNotice } from '@/features/admin/shopFlow'
import { useShops } from '@/features/admin/useShops'
import './ShopAdminPage.css'
import Skeleton from '@/shared/ui/Skeleton.jsx'

// S-10 서비스 관리자: 정비소 관리 (09 S-10, 04 F-ADM-01·02, 08 31~35, chagok-frontend#128 31-b).
// - 31 목록(정비소 · 상태 · 생성일 · 관리). 실패하면 「불러오지 못했습니다.」 + 사람이 누르는 [다시 불러오기](POL-125).
// - [정비소 개설] → 개설 폼(32). 성공하면 완료 안내 + 목록 다시 불러오기, 폼 닫기. 임시 비밀번호는 다시 보여 주지 않는다(D-60 A03).
// - [수정] → 정보 수정 모달(53·54, chagok-docs#301, 이용 중·정지 모두). 성공하면 완료 안내 + 목록 다시 불러오기, 404는 닫고 안내 + 다시 불러오기.
// - 정지(33)·재개(34)·사장 비밀번호 재발급(35)은 확인 대화상자를 거친다. 성공하면 완료 안내 + 목록 다시 불러오기,
//   409·404는 안내 + 목록 다시 불러오기, 응답 없음은 다시 부르지 않는다(shopFlow.shopActionErrorNotice).
// - 서비스 관리자 전용이다. 주소·가드·틀은 app(route.jsx `admin: true` → RequireAdmin·AdminLayout), 들어오는 길은 S-01 「서비스 관리자 로그인」(#128 31-b).

const RUN = {
  suspend: (shop) => suspendShop(shop.shopId),
  resume: (shop) => resumeShop(shop.shopId),
  resetOwnerPassword: (shop, body) => resetOwnerPassword(shop.shopId, body),
}

export default function ShopAdminPage() {
  const shops = useShops()
  const [creating, setCreating] = useState(false)
  const [dialog, setDialog] = useState(null) // { action, shop }
  const [editing, setEditing] = useState(null) // 정보 수정 모달을 연 정비소(31 한 줄)
  const [notice, setNotice] = useState(null) // { tone, title, body?, error? }

  // 53·54가 404(그 사이 없어진 정비소)면 모달을 닫고 안내 + 목록 다시 불러오기(33·34·35의 404와 같은 처리)
  const onEditGone = (error) => {
    setEditing(null)
    const { reload, ...rest } = shopActionErrorNotice(error?.code)
    setNotice({ ...rest, error })
    if (reload) shops.reload()
  }

  return (
    <div className="s10">
      <header className="s10__header">
        <h1 className="s10__title">정비소 관리</h1>
        {!creating && (
          <Button size="lg" onClick={() => { setNotice(null); setCreating(true) }}>
            + 정비소 개설
          </Button>
        )}
      </header>

      {notice && <ErrorNotice tone={notice.tone} title={notice.title} body={notice.body} error={notice.error} />}

      {creating && (
        <section className="s10__card s10__card--padded" aria-label="정비소 개설">
          <ShopCreateForm
            onCreated={(_data, name) => {
              setCreating(false)
              setNotice({ tone: 'success', title: `${name}을(를) 개설했습니다. 사장에게 아이디와 임시 비밀번호를 별도의 안전한 채널로 전달해 주세요.` })
              shops.reload()
            }}
            onCancel={() => setCreating(false)}
            onUnknownResult={shops.reload}
          />
        </section>
      )}

      <section className="s10__card" aria-label="정비소 목록">
        {shops.status === 'error' && (
          <div className="s10__card--padded">
            <ErrorNotice title="불러오지 못했습니다." error={shops.error} onRetry={shops.reload} retryLabel="다시 불러오기" />
          </div>
        )}
        {shops.data ? (
          <ShopList
            shops={shops.data}
            onAction={(action, shop) => {
              setNotice(null)
              if (action === 'edit') setEditing(shop)
              else setDialog({ action, shop })
            }}
          />
        ) : (
          shops.status === 'loading' && <Skeleton sizes={[120]} />
        )}
      </section>

      {editing && (
        <ShopInfoEditDialog
          shop={editing}
          onSaved={() => {
            setEditing(null)
            setNotice({ tone: 'success', title: SHOP_EDIT_TEXT.done })
            shops.reload()
          }}
          onGone={onEditGone}
          onClose={() => setEditing(null)}
        />
      )}

      {dialog && (
        <ShopActionDialog
          action={dialog.action}
          shop={dialog.shop}
          onRun={(body) => RUN[dialog.action](dialog.shop, body)}
          onDone={() => {
            setNotice({ tone: 'success', title: SHOP_ACTION_TEXT[dialog.action].done })
            shops.reload()
          }}
          onFailed={(error) => {
            const { reload, ...rest } = shopActionErrorNotice(error?.code)
            setNotice({ ...rest, error })
            if (reload) shops.reload()
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
