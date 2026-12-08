import { useCallback, useEffect, useId, useRef, useState } from 'react'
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
  brnTakenReason,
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
// - (D-104) 53의 version을 함께 보낸다. 409 CONCURRENT_MODIFICATION(다른 관리자·사장이 먼저 저장)이면 53을 다시 불러 version·손대지 않은 칸을
//   최신으로 바꾸고 고친 칸은 그대로 둔 채 안내만 한다(다시 보내지 않음, POL-124·125). 다시 불러오는 동안·다시 불러오기에 실패한 동안은
//   저장하지 않는다(옛 version 방지). 실패하면 실패 안내 + 사람이 누르는 [다시 불러오기](RecordEditModal의 CONFLICT_RELOAD_FAILED와 같은 뜻).
//   409 CONFLICT + fieldErrors brn(다른 정비소에 등록된 번호)은 사업자등록번호 칸에 서버 문구.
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

  if (loaded.info) {
    return <ShopInfoEditForm info={loaded.info} onReloaded={(info) => setLoaded({ info, error: null })} onSaved={onSaved} onGone={onGone} onClose={onClose} />
  }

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

function ShopInfoEditForm({ info, onReloaded, onSaved, onGone, onClose }) {
  const idPrefix = useId()
  const formId = `${idPrefix}-form`
  const [discarding, setDiscarding] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [reloadFailed, setReloadFailed] = useState(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  // 409 동시 수정 뒤 53을 한 번 다시 부른다(GET이라 자동 재전송 금지 대상이 아님). 실패하면(404 말고) 실패 안내 + 사람이 누르는
  // [다시 불러오기]만 두고, 최신 version을 받기 전에는 [저장]을 잠근다(옛 version으로 다시 보내 같은 409가 되지 않게)
  const reload = useCallback(() => {
    setRefreshing(true)
    setReloadFailed(false)
    getShopInfo(info.shopId).then(
      (latest) => {
        if (!alive.current) return
        setRefreshing(false)
        onReloaded(latest)
      },
      (error) => {
        if (!alive.current) return
        setRefreshing(false)
        if (error?.code === 'NOT_FOUND') onGone(error)
        else setReloadFailed(true)
      },
    )
  }, [info.shopId, onReloaded, onGone])
  const stale = refreshing || reloadFailed
  const { form, errors, shown, notice, submitting, formRef, update, blur, save } = useEditForm({
    source: shopInfoForm(info),
    validate: validateShopInfo,
    submit: async (values) => {
      const outcome = await submitEdit(toShopInfoUpdate(values, info), (body) => updateShopInfo(info.shopId, body), SHOP_INFO_FIELDS)
      if (outcome.kind === 'failed' && outcome.error.code === 'NOT_FOUND') onGone(outcome.error)
      // 다른 정비소에 등록된 사업자등록번호(D-104) — 위 안내가 아니라 그 칸에
      const brn = outcome.kind === 'failed' ? brnTakenReason(outcome.error) : null
      if (brn) return { kind: 'invalid', errors: { brn }, message: null }
      return outcome
    },
    onSaved: () => onSaved(),
    onConflict: reload,
    refreshing: stale,
  })
  const conflictBody = refreshing ? T.conflictLoading : reloadFailed ? T.conflictReloadFailed : T.conflictBody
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
            <Button type="submit" form={formId} loading={submitting} disabled={!changed || stale}>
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
          {notice?.conflict && (
            <ErrorNotice
              tone="warn"
              title={T.conflictTitle}
              body={conflictBody}
              onRetry={reloadFailed ? reload : undefined}
              retryLabel={T.conflictRetry}
            />
          )}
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
