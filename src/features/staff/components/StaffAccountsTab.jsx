import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '@/shared/ui/Button.jsx'
import EmptyState from '@/shared/ui/EmptyState.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import ConfirmDialog from '@/shared/ui/ConfirmDialog.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import Pagination from '@/shared/ui/Pagination.jsx'
import { PAGE_SIZE, slicePage } from '@/shared/lib/paging'
import { createStaff, deactivateStaff, resetStaffPassword } from '../api'
import { DEACTIVATE_CONFIRM_TEXT, deactivateFailure } from '../deactivateFlow'
import { useStaffList } from '../useStaffList'
import {
  HANDOVER_NOTICE,
  TEMP_PASSWORD_HINT,
  staffCreateBody,
  staffFieldError,
  staffSubmitDisabled,
  staffSubmitFailure,
} from '../staffForm'
import './StaffAccountsTab.css'

// S-09 「정비사 계정」 탭 (09 S-09, 04 F-STF-01, 08 25·26·51, chagok-frontend#115).
// - 목록(25): 활성 계정만, 사장 포함(역할로 구분). 정비사 줄에만 [임시 비밀번호 재발급].
//   한 쪽 10개 + 쪽 번호(P1-보완 chagok-docs#317). 25는 쪽 나누기 없이 전부 주므로(08 0.1) 받은 순서 그대로 화면에서 나눈다.
//   비활성화로 마지막 쪽이 비면 앞 쪽으로(slicePage). 기억하는 쪽도 그 쪽으로 맞춰, 목록이 다시 늘어도 옛 쪽으로 돌아가지 않는다.
// - 추가(26): 아이디·이름·임시 비밀번호. 칸 규칙은 blur 때 보이고, 보인 뒤에는 입력마다 다시 검사(09 S-01과 같음).
//   409 아이디 중복은 아이디 칸 오류. 성공하면 칸을 모두 비우고(임시 비밀번호를 다시 보여 주지 않음) 목록을 다시 읽는다.
// - 재발급(51): 확인 대화상자에서 새 임시 비밀번호를 받는다. 취소하면 아무 요청도 없다.
// - 임시 비밀번호는 컴포넌트 상태에만 잠깐 두고 성공·닫기 때 지운다(브라우저 저장소·로그에 두지 않음, D-60 A03).
// - 비활성화(50, #134 34-5-c): 정비사 줄에만 [비활성화] → 확인 대화상자(되돌릴 수 없음 💡). 성공하면 25를 다시 읽어 그 줄이 사라진다.
//   409 HAS_ACTIVE_RESERVATION은 대화상자 안에 안내 + 그 예약 열기(reservationHref — 주소는 화면(pages)이 정함, 08 8.1 50).
//   409 이미 비활성·404는 안내 + 목록 다시 읽기. 그 밖의 실패는 공통 문구, 자동으로 다시 보내지 않는다(POL-125).
// 사용: <StaffAccountsTab reservationHref={(id) => `/?reservation=${id}`} />
const EMPTY = { loginId: '', name: '', temporaryPassword: '' }
const CREATE_FIELDS = ['loginId', 'name', 'temporaryPassword']
const ROLE_LABEL = { OWNER: '사장', MECHANIC: '정비사' }

export default function StaffAccountsTab({ reservationHref }) {
  const list = useStaffList()
  const [resetTarget, setResetTarget] = useState(null)
  const [deactivateTarget, setDeactivateTarget] = useState(null)
  const [done, setDone] = useState(null)

  return (
    <div className="staff-tab">
      <section className="staff-tab__section" aria-labelledby="staff-list-title">
        <h2 id="staff-list-title" className="staff-tab__title">계정 목록</h2>
        {done && <ErrorNotice tone="success" title={done} />}
        <StaffList
          list={list}
          onReset={(account) => { setDone(null); setResetTarget(account) }}
          onDeactivate={(account) => { setDone(null); setDeactivateTarget(account) }}
        />
      </section>

      <section className="staff-tab__section" aria-labelledby="staff-create-title">
        <h2 id="staff-create-title" className="staff-tab__title">정비사 추가</h2>
        <StaffCreateForm
          onCreated={(name) => {
            setDone(`${name} 정비사 계정을 추가했습니다.`)
            list.reload()
          }}
        />
      </section>

      <ResetPasswordModal
        target={resetTarget}
        onClose={() => setResetTarget(null)}
        onDone={(account) => {
          setResetTarget(null)
          setDone(`${account.name} 정비사의 임시 비밀번호를 재발급했습니다.`)
        }}
      />

      {deactivateTarget && (
        <DeactivateDialog
          key={deactivateTarget.staffId}
          target={deactivateTarget}
          reservationHref={reservationHref}
          onClose={() => setDeactivateTarget(null)}
          onStale={list.reload}
          onDone={(account) => {
            setDeactivateTarget(null)
            setDone(`${account.name} 정비사를 비활성화했습니다.`)
            list.reload()
          }}
        />
      )}
    </div>
  )
}

function StaffList({ list, onReset, onDeactivate }) {
  const [page, setPage] = useState(0)
  const shown = list.data ? slicePage(list.data, page, PAGE_SIZE) : null
  // 기억하는 쪽을 실제로 보인 쪽(범위 안으로 맞춘 쪽)에 맞춘다 — 목록이 줄었다 다시 늘어도 옛 쪽으로 튀지 않게(렌더 중 상태 맞추기)
  if (shown && shown.page !== page) setPage(shown.page)
  if (list.status === 'error' && !list.data) {
    return <ErrorNotice title="계정 목록을 불러오지 못했습니다." error={list.error} onRetry={list.reload} retryLabel="다시 불러오기" />
  }
  if (!list.data) return <p className="staff-tab__loading" role="status">불러오는 중…</p>
  if (list.data.length === 0) return <EmptyState compact title="계정이 없습니다." />
  return (
    <>
      {list.status === 'error' && <ErrorNotice title="계정 목록을 다시 불러오지 못했습니다." error={list.error} onRetry={list.reload} retryLabel="다시 불러오기" />}
      <table className="staff-table">
        <thead>
          <tr>
            <th scope="col">이름</th>
            <th scope="col">아이디</th>
            <th scope="col">역할</th>
            <th scope="col"><span className="visually-hidden">작업</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.items.map((account) => (
            <tr key={account.staffId}>
              <td>{account.name}</td>
              <td>{account.loginId}</td>
              <td>{ROLE_LABEL[account.role] ?? account.role}</td>
              <td className="staff-table__action">
                {account.role === 'MECHANIC' && (
                  <>
                    <button type="button" className="staff-link" onClick={() => onReset(account)}>
                      임시 비밀번호 재발급<span className="visually-hidden"> — {account.name}</span>
                    </button>
                    <button type="button" className="staff-link staff-link--danger" onClick={() => onDeactivate(account)}>
                      비활성화<span className="visually-hidden"> — {account.name}</span>
                    </button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pagination
        className="staff-tab__pager"
        page={shown.page}
        totalPages={shown.totalPages}
        total={shown.total}
        size={PAGE_SIZE}
        count={shown.items.length}
        unit="명"
        label="계정 목록 쪽"
        onChange={setPage}
      />
    </>
  )
}

function StaffCreateForm({ onCreated }) {
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [serverErrors, setServerErrors] = useState({})
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState(null)

  const validate = (field, next) => setErrors((prev) => ({ ...prev, [field]: staffFieldError(field, next) }))
  const change = (field) => (event) => {
    const next = { ...values, [field]: event.target.value }
    setValues(next)
    if (serverErrors[field]) setServerErrors((prev) => ({ ...prev, [field]: undefined }))
    if (errors[field] !== undefined) validate(field, next)
  }
  const blur = (field) => () => validate(field, values)

  const submit = (event) => {
    event.preventDefault()
    if (staffSubmitDisabled(values, pending)) return
    const body = staffCreateBody(values)
    setPending(true)
    setNotice(null)
    createStaff(body)
      .then(() => {
        setValues(EMPTY)
        setErrors({})
        setServerErrors({})
        onCreated(body.name)
      })
      .catch((e) => {
        const failure = staffSubmitFailure(e, CREATE_FIELDS)
        setServerErrors(failure.fieldErrors)
        setNotice(failure.notice)
      })
      .finally(() => setPending(false))
  }

  const errorOf = (field) => serverErrors[field] ?? errors[field]
  return (
    <form className="staff-form" onSubmit={submit} noValidate aria-busy={pending}>
      {notice && <ErrorNotice error={notice} />}
      {/* 추가 중에는 칸을 잠근다 — 늦게 온 409가 바꾼 아이디에 붙거나, 성공 때 요청 뒤에 넣은 값까지 지우지 않게(#313, #312와 같은 방식) */}
      <div className="staff-form__fields">
        <FormField id="staff-loginId" label="아이디" required error={errorOf('loginId')}>
          <input autoComplete="off" disabled={pending} value={values.loginId} onChange={change('loginId')} onBlur={blur('loginId')} />
        </FormField>
        <FormField id="staff-name" label="이름" required error={errorOf('name')}>
          <input autoComplete="off" disabled={pending} value={values.name} onChange={change('name')} onBlur={blur('name')} />
        </FormField>
        <FormField id="staff-temporaryPassword" label="임시 비밀번호" required hint={TEMP_PASSWORD_HINT} error={errorOf('temporaryPassword')}>
          <input type="password" autoComplete="new-password" disabled={pending} value={values.temporaryPassword} onChange={change('temporaryPassword')} onBlur={blur('temporaryPassword')} />
        </FormField>
      </div>
      <p className="staff-form__handover">{HANDOVER_NOTICE}</p>
      <div className="staff-form__actions">
        <Button type="submit" loading={pending} pendingText="추가 중…" disabled={staffSubmitDisabled(values, pending)}>
          정비사 추가
        </Button>
      </div>
    </form>
  )
}

function ResetPasswordModal({ target, onClose, onDone }) {
  // 대상이 바뀔 때마다 칸을 새로 그려(키) 앞 대상의 입력이 남지 않게 한다
  return target ? <ResetPasswordDialog key={target.staffId} target={target} onClose={onClose} onDone={onDone} /> : null
}

function ResetPasswordDialog({ target, onClose, onDone }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState(undefined)
  const [serverError, setServerError] = useState(undefined)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState(null)

  const values = { loginId: '', name: '', temporaryPassword: password }
  const disabled = pending || password === '' || staffFieldError('temporaryPassword', values) !== undefined

  const change = (event) => {
    const next = event.target.value
    setPassword(next)
    setServerError(undefined)
    if (error !== undefined) setError(staffFieldError('temporaryPassword', { ...values, temporaryPassword: next }))
  }

  const confirm = () => {
    if (disabled) return Promise.resolve()
    setPending(true)
    setNotice(null)
    return resetStaffPassword(target.staffId, { temporaryPassword: password })
      .then(() => {
        setPassword('')
        onDone(target)
      })
      .catch((e) => {
        const failure = staffSubmitFailure(e, ['temporaryPassword'])
        setServerError(failure.fieldErrors.temporaryPassword)
        setNotice(failure.notice)
      })
      .finally(() => setPending(false))
  }

  return (
    <Modal
      open
      title="임시 비밀번호 재발급"
      subtitle={`${target.name} (${target.loginId})`}
      onClose={pending ? undefined : onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>취소</Button>
          <Button onClick={confirm} loading={pending} pendingText="재발급 중…" disabled={disabled}>재발급</Button>
        </>
      }
    >
      <div className="staff-reset">
        {notice && <ErrorNotice error={notice} />}
        <p className="staff-reset__text">
          새 임시 비밀번호를 넣으면 이 정비사는 다음 요청부터 비밀번호를 다시 바꿔야 합니다. 계정·정비 기록·담당 예약은 그대로입니다.
        </p>
        <FormField id="staff-reset-password" label="새 임시 비밀번호" required hint={TEMP_PASSWORD_HINT} error={serverError ?? error}>
          <input
            type="password"
            autoComplete="new-password"
            data-autofocus
            // 재발급 중에는 잠근다 — 서버에 보낸 값과 화면 값이 달라 다른 비밀번호를 전하지 않게
            disabled={pending}
            value={password}
            onChange={change}
            onBlur={() => setError(staffFieldError('temporaryPassword', values))}
          />
        </FormField>
        <p className="staff-form__handover">{HANDOVER_NOTICE}</p>
      </div>
    </Modal>
  )
}

function DeactivateDialog({ target, reservationHref, onClose, onStale, onDone }) {
  const [failure, setFailure] = useState(null) // { error, message, reservationId }
  // 409(담당 예약·이미 비활성)·404 뒤에는 같은 요청이 다시 성공할 수 없어 [비활성화]를 잠근다(#165 리뷰). 응답 없음 등은 사람이 다시 누를 수 있다
  const blocked = failure !== null && failure.message !== null

  // 틀·요청 중 잠금(두 번 눌러도 요청 한 번, POL-120)은 shared/ui/ConfirmDialog(#133 R13). false를 돌려줘 닫지 않고(성공은 onDone이 부모를 닫음) 결과를 안에 보인다
  async function run() {
    setFailure(null)
    try {
      await deactivateStaff(target.staffId)
      onDone(target)
    } catch (e) {
      const f = deactivateFailure(e)
      setFailure({ error: e, message: f.message, reservationId: f.reservationId })
      if (f.reload) onStale()
    }
    return false
  }

  const href = failure?.reservationId != null && reservationHref ? reservationHref(failure.reservationId) : null
  return (
    <ConfirmDialog
      title="정비사 비활성화"
      subtitle={`${target.name} (${target.loginId})`}
      confirmLabel="비활성화"
      pendingText="비활성화 중…"
      confirmDisabled={blocked}
      onConfirm={run}
      onClose={onClose}
    >
      <div className="staff-reset">
        <p className="staff-reset__text">{DEACTIVATE_CONFIRM_TEXT}</p>
        {failure && (failure.message ? <ErrorNotice title={failure.message} /> : <ErrorNotice error={failure.error} />)}
        {href && (
          <p className="staff-reset__text">
            <Link to={href}>담당 예약 열기</Link>
          </p>
        )}
      </div>
    </ConfirmDialog>
  )
}
