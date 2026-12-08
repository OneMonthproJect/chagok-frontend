import { useId, useState } from 'react'
import { submitEdit } from '@/shared/lib/submitEdit'
import { ADDRESS_SEARCH_TEXT } from '@/shared/lib/shopRules'
import AddressSearchDialog from '@/shared/ui/AddressSearchDialog.jsx'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import { saveShopProfile, searchShopAddress } from '../api'
import {
  PROFILE_FORM_FIELDS, PROFILE_TEXT as T, missingText, profileFormErrors, profileFormValues, profileRequest,
} from '../shopProfileFlow'
import './shop.css'

// 사업장 기본 정보 폼 (P2-E1 68, chagok-docs#335 issuecomment-7382745373) — S-09 「사업장정보」 탭과 S-01 최초 입력 단계가 같이 쓴다.
// - 시작값은 67 응답(관리자가 개설 때 넣은 값 그대로, 없는 값은 빈 칸 — 지어내지 않음). 누락 안내는 서버 missingFields 그대로.
// - 칸 검사는 blur 때 보이고, 보인 뒤에는 입력마다 다시(09 S-01 규칙). 막는 것은 서버 — 400 fieldErrors는 그 칸에 붙인다.
// - 409 CONCURRENT_MODIFICATION: 입력값을 둔 채 안내 + 「다시 불러오기」(자동 재전송 없음, POL-129). 409 CONFLICT(BRN 중복, D-104)는
//   fieldErrors brn 문구를 그 칸에 + 서비스 관리자 문의 안내, 그 밖은 서버 문구.
// - BRN을 바꿨는데 국세청 조회를 못 했으면(brnCheck UNCHECKED, ❓2 가안) 저장은 됐다고 알리고 「확인하지 못함」을 숨기지 않는다.
// - 값과 version은 한 쌍(FE1-1): 폼이 값을 받은 시점의 version(baseVersion)을 보낸다. 배경 재조회로 profile prop의 version만
//   바뀌어도 그 version을 쓰지 않는다 — 사이에 다른 곳(관리자 54 등)이 바꿨으면 서버가 409로 막고, 화면은 미리 안내한다.
// - 저장 중에는 칸을 잠근다(FE1-6) — 보낸 값과 화면 값이 달라지지 않게.
// props: profile(67), onSaved(68 응답), onReload()

const LABEL = {
  name: '정비소 이름', phone: '정비소 전화번호', ownerName: '대표자 성명', ownerPhone: '대표자 전화번호', brn: '사업자등록번호', shopAddress: '정비소 주소',
}
const HINT = { brn: '숫자 10자리(하이픈 가능). 바꾸면 국세청 사업자 상태를 다시 확인합니다.', ownerPhone: '숫자와 하이픈 9~20자' }

export default function ShopProfileForm({ profile, onSaved, onReload }) {
  const idPrefix = useId()
  const [values, setValues] = useState(() => profileFormValues(profile))
  const [baseVersion, setBaseVersion] = useState(profile.version)
  const [shown, setShown] = useState({})
  const [serverErrors, setServerErrors] = useState({})
  const [notice, setNotice] = useState(null)
  const [failure, setFailure] = useState(null)
  const [addressOpen, setAddressOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const clientErrors = profileFormErrors(values)
  const errorOf = (field) => serverErrors[field] ?? (shown[field] ? clientErrors[field] : undefined)
  const missing = missingText(profile.missingFields)
  // version은 늘기만 한다 — 늦게 온 옛 응답(더 작은 version)은 변경으로 보지 않는다
  const changedElsewhere = profile.version > baseVersion

  function change(field, value) {
    setValues((v) => ({ ...v, [field]: value }))
    setServerErrors((e) => ({ ...e, [field]: undefined }))
    setNotice(null)
  }

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    setShown(Object.fromEntries(PROFILE_FORM_FIELDS.map((f) => [f, true])))
    if (Object.keys(clientErrors).length > 0) return
    setSaving(true)
    setFailure(null)
    let saved = null
    const outcome = await submitEdit(profileRequest(values, baseVersion), async (body) => {
      saved = await saveShopProfile(body)
    }, PROFILE_FORM_FIELDS)
    setSaving(false)
    if (outcome.kind === 'saved') {
      setBaseVersion(saved.version)
      setServerErrors({})
      setNotice(saved?.brnCheck?.status === 'UNCHECKED' ? { tone: 'warn', text: T.brnUnchecked } : { tone: 'ok', text: T.saved })
      onSaved(saved)
    } else if (outcome.kind === 'invalid') {
      setServerErrors(outcome.errors)
      if (outcome.message) setFailure({ message: outcome.message })
    } else if (outcome.kind === 'conflict') {
      setNotice({ tone: 'warn', text: T.conflictReload, reload: true })
    } else if (outcome.kind === 'failed') {
      // 409 CONFLICT = 사업자등록번호 중복(D-104, 08 0.2 — fieldErrors brn) — 일반 안내가 아니라 BRN 칸에 서버 문구를 붙인다
      if (outcome.error?.status === 409 && outcome.error?.code === 'CONFLICT') {
        const brnError = outcome.error.fieldErrors?.find((f) => f.field === 'brn')
        setServerErrors({ brn: brnError?.reason ?? outcome.error.message })
        setNotice({ tone: 'warn', text: T.brnTakenHelp })
        return
      }
      setFailure(outcome.error)
    }
  }

  return (
    <form className="shop-form" aria-label={T.profileTitle} noValidate onSubmit={submit}>
      {missing && <p className="shop-notice shop-notice--warn" role="status">{missing}</p>}
      <p className="shop-hint">{T.adminValueNote}</p>
      {changedElsewhere && !notice?.reload && (
        <p className="shop-notice shop-notice--warn" role="status">
          {T.profileChangedElsewhere}
          <Button variant="secondary" size="sm" disabled={saving} onClick={onReload}>{T.reload}</Button>
        </p>
      )}
      <fieldset className="shop-form__lock" disabled={saving}>
        <div className="shop-form__grid">
          {PROFILE_FORM_FIELDS.map((field) => (
            <FormField key={field} id={`${idPrefix}-${field}`} label={LABEL[field]} required hint={HINT[field]} error={errorOf(field)}>
              <input
                value={values[field]}
                maxLength={field === 'shopAddress' ? 200 : 50}
                autoComplete="off"
                inputMode={field === 'phone' || field === 'ownerPhone' || field === 'brn' ? 'numeric' : undefined}
                onChange={(e) => change(field, e.target.value)}
                onBlur={() => setShown((s) => ({ ...s, [field]: true }))}
              />
            </FormField>
          ))}
        </div>
        <div className="shop-form__row">
          <Button variant="secondary" size="sm" onClick={() => setAddressOpen(true)}>{ADDRESS_SEARCH_TEXT.open}</Button>
        </div>
      </fieldset>
      {notice && (
        <p className={`shop-notice shop-notice--${notice.tone}`} role="status">
          {notice.text}
          {notice.reload && <Button variant="secondary" size="sm" onClick={() => { setNotice(null); onReload() }}>{T.reload}</Button>}
        </p>
      )}
      {failure && <ErrorNotice error={failure} />}
      <div className="shop-form__actions">
        <Button type="submit" loading={saving}>{T.save}</Button>
      </div>
      {addressOpen && (
        <AddressSearchDialog
          search={searchShopAddress}
          onPick={(road) => { change('shopAddress', road); setAddressOpen(false) }}
          onClose={() => setAddressOpen(false)}
        />
      )}
    </form>
  )
}
