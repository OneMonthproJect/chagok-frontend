import { useEffect, useId, useState } from 'react'
import { submitEdit } from '@/shared/lib/submitEdit'
import { useEditForm } from '@/shared/lib/useEditForm'
import Button from '@/shared/ui/Button.jsx'
import ConfirmDialog from '@/shared/ui/ConfirmDialog.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import { getShopInfo, updateShopInfo } from '../api'
import {
  ADDRESS_MAX_ERROR,
  SHOP_EDIT_TEXT as T,
  SHOP_INFO_FIELDS,
  isShopInfoChanged,
  shopInfoForm,
  toShopInfoUpdate,
  validateShopInfo,
} from '../shopFlow'
import ShopInfoFields from './ShopInfoFields.jsx'
import './admin.css'
import Skeleton from '@/shared/ui/Skeleton.jsx'

// S-10 정비소 정보 수정 모달 (chagok-docs#301 53·54, D-70 예외 chagok-docs#296). 이용 중·정지 정비소 모두 연다.
// - 열 때 53으로 최신 값을 불러와 칸에 채운다. 실패하면 안내 + 사람이 누르는 [다시 불러오기](POL-125). 없는 정비소(404)는 onGone.
// - 칸·검사·문구는 개설과 같다(ShopInfoFields·shopFieldError). 바뀐 칸이 없으면 [저장]을 잠근다(사업자등록번호는 하이픈을 빼고 비교).
// - 저장(54)은 shared useEditForm·submitEdit: 두 번 눌러도 요청 하나(POL-120), 실패해도 입력 유지(POL-121), 400은 칸에,
//   그 밖은 모달 안 안내 + 사람이 누르는 다시 시도(자동 재전송 없음, POL-125). 저장 중에는 닫지 않는다.
// - 바뀐 칸이 있는 채로 닫으면(취소·×·Esc·바깥 누름) 닫을지 한 번 더 묻는다(공용 ConfirmDialog stacked, #133 R13 —
//   처음 초점 [계속 수정], Esc·×·[계속 수정]은 확인창만 닫고 입력 유지, [저장하지 않고 닫기]는 요청 없이 수정 모달째 닫음).
// - 입력값은 컴포넌트 상태에만 둔다(브라우저 저장소·로그에 두지 않음, POL-148).
// onSaved(): 저장 성공 뒤(화면이 닫고 31을 다시 부른다). onGone(error): 404(화면이 닫고 안내 + 31 다시 부르기). onClose(): 그냥 닫기.

export default function ShopInfoEditDialog({ shop, onSaved, onGone, onClose }) {
  const [loadKey, setLoadKey] = useState(0)
  const [loaded, setLoaded] = useState({ info: null, error: null })

  useEffect(() => {
    let current = true
    getShopInfo(shop.shopId).then(
      (info) => {
        if (current) setLoaded({ info, error: null })
      },
      (error) => {
        if (current) setLoaded({ info: null, error })
      },
    )
    return () => {
      current = false
    }
  }, [shop.shopId, loadKey])

  const gone = loaded.error?.code === 'NOT_FOUND'
  useEffect(() => {
    if (gone) onGone(loaded.error)
  }, [gone, loaded.error, onGone])

  if (loaded.info) return <ShopInfoEditForm info={loaded.info} onSaved={onSaved} onGone={onGone} onClose={onClose} />

  return (
    <Modal
      open
      title={T.title}
      subtitle={shop.name}
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {T.cancel}
        </Button>
      }
    >
      {loaded.error && !gone ? (
        <ErrorNotice
          title={T.loadError}
          error={loaded.error}
          onRetry={() => {
            setLoaded({ info: null, error: null })
            setLoadKey((key) => key + 1)
          }}
          retryLabel="다시 불러오기"
        />
      ) : (
        <Skeleton sizes={[120]} />
      )}
    </Modal>
  )
}

function ShopInfoEditForm({ info, onSaved, onGone, onClose }) {
  const idPrefix = useId()
  const formId = `${idPrefix}-form`
  const [discarding, setDiscarding] = useState(false)
  const { form, errors, shown, notice, submitting, formRef, update, blur, save } = useEditForm({
    source: shopInfoForm(info),
    validate: validateShopInfo,
    submit: async (values) => {
      const outcome = await submitEdit(toShopInfoUpdate(values, info), (body) => updateShopInfo(info.shopId, body), SHOP_INFO_FIELDS)
      if (outcome.kind === 'failed' && outcome.error.code === 'NOT_FOUND') onGone(outcome.error)
      return outcome
    },
    onSaved: () => onSaved(),
    onConflict: () => {}, // 54는 409가 없다(마지막 저장 우선, chagok-docs#301)
  })
  const changed = isShopInfoChanged(form, info)
  // 상세주소는 주소 칸과 합친 길이로 검사하고 오류는 주소 칸에 보인다. useEditForm은 바뀐 칸만 다시 검사하므로,
  // 주소 칸에 「200자 이하」가 보이는 동안은 상세주소를 고칠 때마다 지금 값으로 다시 검사한다(09 「보인 뒤에는 입력마다 다시 검사」).
  const errorOf = (field) => {
    if (!shown[field]) return undefined
    if (field === 'shopAddress' && errors.shopAddress === ADDRESS_MAX_ERROR) return validateShopInfo(form).shopAddress
    return errors[field]
  }

  function close() {
    if (submitting) return
    if (changed) setDiscarding(true)
    else onClose()
  }

  return (
    <>
      <Modal
        open
        title={T.title}
        subtitle={T.subtitle}
        onClose={close}
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={submitting}>
              {T.cancel}
            </Button>
            <Button type="submit" form={formId} loading={submitting} disabled={!changed}>
              {T.save}
            </Button>
          </>
        }
      >
        <form
          id={formId}
          ref={formRef}
          className="shop-edit"
          aria-label={T.title}
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          {notice?.error && <ErrorNotice error={notice.error} onRetry={notice.error.code === 'NOT_FOUND' ? undefined : save} />}
          {notice?.title && <ErrorNotice title={notice.title} />}
          {(!info.brn || !info.shopAddress) && <p className="shop-form__notice">{T.legacyNotice}</p>}
          <ShopInfoFields
            idPrefix={idPrefix}
            values={form}
            errorOf={errorOf}
            onChange={update}
            onBlur={blur}
            inDialog
          />
        </form>
      </Modal>
      {discarding && (
        <ConfirmDialog
          stacked
          title={T.discardTitle}
          subtitle={T.discardBody}
          backLabel={T.discardBack}
          confirmLabel={T.discardConfirm}
          onConfirm={async () => {
            onClose() // 요청 없이 수정 모달째 닫는다(부모가 이 대화상자를 내림)
          }}
          onClose={() => setDiscarding(false)}
        >
          <p className="shop-dialog__target">
            <strong>{info.name}</strong>
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}
