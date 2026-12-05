import { useState } from 'react'
import ConfirmDialog from '@/shared/ui/ConfirmDialog.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import { TEMP_PASSWORD_HINT, TEMP_PASSWORD_NOTICE, SHOP_ACTION_TEXT, shopFieldError } from '../shopFlow'
import './admin.css'

// S-10 정지·재개·사장 비밀번호 재발급 확인 대화상자 (09 S-10, 08 33·34·35). 💡 09 S-10에 확인 대화상자 여부가 없어 S-09 재발급과 같게 둔다(#128 ❓).
// - 처음 초점은 [돌아가기](실수로 Enter를 눌러도 실행되지 않게). [확인]은 요청이 끝날 때까지 잠긴다(POL-120, 두 번 눌러도 요청 한 번).
// - 재발급(35): 임시 비밀번호 칸(S-01·S-09와 같은 규칙·blur 검사). 400 fieldErrors[temporaryPassword]면 닫지 않고 그 칸에 보인다(입력 유지).
//   그 밖의 결과(성공·409·404·응답 없음)는 닫고 안내는 화면이 한다. 임시 비밀번호는 저장 뒤 다시 보여 주지 않는다(D-60 A03).
// onRun(body?): 요청 Promise(33·34는 본문 없음, 35는 { temporaryPassword }). 실패하면 ApiError를 던진다.
// onDone(): 성공 뒤. onFailed(error): 칸 오류가 아닌 실패 뒤. onClose(): 닫기.

export default function ShopActionDialog({ action, shop, onRun, onDone, onFailed, onClose }) {
  const text = SHOP_ACTION_TEXT[action]
  const withPassword = action === 'resetOwnerPassword'
  const [password, setPassword] = useState('')
  const [error, setError] = useState(undefined)
  const [shown, setShown] = useState(false) // blur 뒤에는 입력마다 다시 검사

  // 틀·요청 중 잠금은 shared/ui/ConfirmDialog(#133 R13). false를 돌려주면 닫지 않는다(칸 오류, 입력 유지).
  async function run() {
    if (withPassword) {
      const message = shopFieldError('owner.temporaryPassword', password)
      if (message) {
        setError(message)
        setShown(true)
        return false
      }
    }
    try {
      await onRun(withPassword ? { temporaryPassword: password } : undefined)
      onDone()
    } catch (e) {
      const fieldError = withPassword && e?.code === 'INVALID_INPUT' ? e.fieldErrors?.find((f) => f.field === 'temporaryPassword') : undefined
      if (fieldError) {
        setError(fieldError.reason)
        setShown(true)
        return false
      }
      onFailed(e)
    }
    return undefined
  }

  return (
    <ConfirmDialog
      title={text.title}
      subtitle={text.description}
      confirmLabel={text.confirmLabel}
      tone={action === 'suspend' ? 'danger' : 'primary'}
      onConfirm={run}
      onClose={onClose}
    >
      <p className="shop-dialog__target">
        <strong>{shop.name}</strong>
      </p>
      {withPassword && (
        <>
          <FormField id="shop-reset-password" label="새 임시 비밀번호" required hint={TEMP_PASSWORD_HINT} error={error}>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value)
                if (shown) setError(shopFieldError('owner.temporaryPassword', event.target.value))
              }}
              onBlur={() => {
                setShown(true)
                setError(shopFieldError('owner.temporaryPassword', password))
              }}
            />
          </FormField>
          <p className="shop-form__notice">{TEMP_PASSWORD_NOTICE}</p>
        </>
      )}
    </ConfirmDialog>
  )
}
