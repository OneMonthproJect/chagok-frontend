import { useCallback, useEffect, useRef, useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ConfirmDialog from '@/shared/ui/ConfirmDialog.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import { getMessageTemplates, previewMessageTemplate, resetMessageTemplate, saveMessageTemplate } from '../api'
import {
  BODY_MAX,
  OPT_OUT_NOTICE,
  TEMPLATE_RESET_DONE,
  TEMPLATE_SAVED,
  bodyFieldError,
  bodyLength,
  isDirty,
  templateErrorNotice,
  validateBody,
} from '../templateFlow'
import './messageTemplate.css'

const TYPE = 'CYCLE'

// S-09 「문자 템플릿」 탭 (P2-A2, chagok-docs#323 계약, 04 F-CON-01 정비소별 문구 수정). 사장만(메뉴는 S-09가 가림, 막는 것은 서버 403).
// - 62로 본문·변수를 읽어 보이고, [저장](63)·[기본 문장으로 되돌리기](64, 확인 대화상자)·[미리보기](65, 서버가 치환)를 한다.
// - 문자 끝의 수신거부 안내 한 줄은 서버가 항상 붙이며 이 화면에서 고칠 수 없다(D-81, POL-115) — 안내 문구만 보인다.
// - 저장 전 같은 규칙(1~500자·{차량목록} 필수·모르는 변수)을 먼저 알려 주지만 판정은 서버다. 서버 400은 칸 아래에 그대로 보인다.
// - 409(다른 직원이 먼저 수정)는 입력한 본문을 지우지 않고 저장을 막은 채 [최신 내용 불러오기]를 둔다. 자동 재전송은 없다(POL-125).
// - 본문은 화면 밖(콘솔·저장소·주소)에 남기지 않는다(POL-46).
export default function MessageTemplateTab() {
  const [load, setLoad] = useState({ status: 'loading', data: null, error: null })
  const [draft, setDraft] = useState('')
  const [fieldError, setFieldError] = useState(null)
  const [notice, setNotice] = useState(null) // { tone, title, error?, offerReload? }
  const [stale, setStale] = useState(false) // 409 뒤: 최신 내용을 불러오기 전에는 저장하지 않는다
  const [preview, setPreview] = useState(null) // { text } | { error }
  const [confirmReset, setConfirmReset] = useState(false)
  const textareaRef = useRef(null)
  const editSeq = useRef(0) // 본문을 고칠 때마다 올린다: 늦게 도착한 응답이 지금 본문과 맞는지 가린다

  const reload = useCallback(() => {
    setLoad((prev) => ({ ...prev, status: 'loading', error: null }))
    return getMessageTemplates()
      .then((data) => {
        const item = data.items.find((i) => i.type === TYPE) ?? data.items[0]
        setLoad({ status: 'ready', data, error: null })
        setDraft(item?.body ?? '')
        setFieldError(null)
        setStale(false)
        setPreview(null)
      })
      .catch((error) => setLoad((prev) => ({ status: 'error', data: prev.data, error })))
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  const data = load.data
  const item = data?.items.find((i) => i.type === TYPE) ?? data?.items[0]
  const variables = data?.variables ?? []

  const edit = (value) => {
    editSeq.current += 1
    setDraft(value)
    setFieldError(null)
    setNotice(null)
    setPreview(null)
  }

  const insertVariable = (key) => {
    const el = textareaRef.current
    const start = el?.selectionStart ?? draft.length
    const end = el?.selectionEnd ?? draft.length
    edit(draft.slice(0, start) + key + draft.slice(end))
    // 넣은 변수 바로 뒤로 커서를 옮긴다
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange?.(start + key.length, start + key.length)
    })
  }

  const clientError = () => validateBody(draft, variables)

  async function save() {
    const reason = clientError()
    if (reason) {
      setFieldError(reason)
      return
    }
    const seq = editSeq.current
    try {
      const saved = await saveMessageTemplate(TYPE, { body: draft, version: item.version })
      setLoad((prev) => ({ ...prev, data: { ...prev.data, items: prev.data.items.map((i) => (i.type === TYPE ? saved : i)) } }))
      // 저장하는 동안 더 고쳤다면 그 입력을 지우지 않는다(저장된 것과 달라 [저장]이 다시 켜진다)
      if (editSeq.current === seq) setDraft(saved.body)
      setFieldError(null)
      setNotice({ tone: 'success', title: TEMPLATE_SAVED })
    } catch (e) {
      const fromServer = e?.code === 'INVALID_INPUT' ? bodyFieldError(e.fieldErrors) : null
      if (fromServer) {
        setFieldError(fromServer)
        return
      }
      const n = templateErrorNotice(e?.code)
      if (n.offerReload) setStale(true)
      setNotice({ tone: n.tone, title: n.title, error: e, offerReload: n.offerReload })
    }
  }

  async function runPreview() {
    const reason = clientError()
    if (reason) {
      setFieldError(reason)
      return
    }
    const seq = editSeq.current
    try {
      const result = await previewMessageTemplate(TYPE, draft)
      // 기다리는 사이 본문을 고쳤다면 이 미리보기는 지금 본문의 것이 아니다
      if (editSeq.current === seq) setPreview({ text: result.text })
    } catch (e) {
      if (editSeq.current !== seq) return
      const fromServer = e?.code === 'INVALID_INPUT' ? bodyFieldError(e.fieldErrors) : null
      if (fromServer) setFieldError(fromServer)
      else setPreview({ error: e })
    }
  }

  async function resetToDefault() {
    try {
      const reset = await resetMessageTemplate(TYPE)
      setLoad((prev) => ({ ...prev, data: { ...prev.data, items: prev.data.items.map((i) => (i.type === TYPE ? reset : i)) } }))
      setDraft(reset.body)
      setFieldError(null)
      setStale(false)
      setPreview(null)
      setNotice({ tone: 'success', title: TEMPLATE_RESET_DONE })
    } catch (e) {
      const n = templateErrorNotice(e?.code)
      setNotice({ tone: n.tone, title: n.title, error: e })
      return false // 실패는 대화상자를 닫고 화면 위쪽 안내로 보인다(입력한 본문은 그대로)
    }
  }

  return (
    <section className="message-template" aria-labelledby="message-template-title">
      <h2 id="message-template-title" className="message-template__title">문자 템플릿</h2>
      <p className="message-template__desc">
        재점검 대상 고객에게 보낼 문자(재점검 대상 화면의 「문자 초안」)의 문장을 고칩니다. 차곡은 문자를 대신 보내지 않고, 초안을 사람이 복사하거나 문자 앱으로 엽니다.
      </p>

      {load.status === 'error' && (
        <ErrorNotice title="문자 템플릿을 불러오지 못했습니다." error={load.error} onRetry={reload} retryLabel="다시 불러오기" />
      )}
      {load.status === 'loading' && !data && <p className="message-template__loading" role="status">불러오는 중…</p>}

      {item && (
        <>
          {notice && (
            <ErrorNotice
              tone={notice.tone}
              title={notice.title}
              error={notice.error}
              onRetry={notice.offerReload ? reload : undefined}
              retryLabel="최신 내용 불러오기"
            />
          )}

          <p className="message-template__state" role="status">
            {item.isDefault ? '지금은 기본 문장을 쓰고 있습니다.' : `고쳐 쓰는 중입니다. (마지막 수정 ${item.updatedAt?.replace('T', ' ').slice(0, 16) ?? ''})`}
          </p>

          <div className="message-template__variables" aria-label="쓸 수 있는 변수">
            <span className="message-template__variables-label">변수 넣기</span>
            {variables.map((v) => (
              <button key={v.key} type="button" className="message-template__chip" title={v.label} disabled={stale} onClick={() => insertVariable(v.key)}>
                {v.key}
              </button>
            ))}
          </div>
          <ul className="message-template__variable-help">
            {variables.map((v) => (
              <li key={v.key}><code>{v.key}</code> {v.label}</li>
            ))}
          </ul>

          <FormField
            id="message-template-body"
            label="문자 문장"
            required
            error={fieldError ?? undefined}
            hint={`${bodyLength(draft)} / ${BODY_MAX}자`}
          >
            <textarea
              ref={textareaRef}
              className="message-template__textarea"
              rows={9}
              value={draft}
              readOnly={stale}
              onChange={(e) => edit(e.target.value)}
            />
          </FormField>
          <p className="message-template__optout">{OPT_OUT_NOTICE}</p>

          <div className="message-template__actions">
            <Button pendingText="저장 중…" disabled={stale || !isDirty(draft, item.body)} onClick={save}>
              저장
            </Button>
            <Button variant="secondary" pendingText="만드는 중…" disabled={stale} onClick={runPreview}>
              미리보기
            </Button>
            <Button variant="ghost" disabled={item.isDefault && !isDirty(draft, item.body)} onClick={() => setConfirmReset(true)}>
              기본 문장으로 되돌리기
            </Button>
          </div>

          {preview?.text !== undefined && (
            <div className="message-template__preview">
              <h3 className="message-template__preview-title">미리보기 (고객·차량은 예시입니다)</h3>
              <pre className="message-template__preview-text">{preview.text}</pre>
            </div>
          )}
          {preview?.error && <ErrorNotice title="미리보기를 만들지 못했습니다." error={preview.error} />}
        </>
      )}

      {confirmReset && (
        <ConfirmDialog
          title="기본 문장으로 되돌릴까요?"
          confirmLabel="되돌리기"
          tone="primary"
          pendingText="되돌리는 중…"
          onConfirm={resetToDefault}
          onClose={() => setConfirmReset(false)}
        >
          <p>고쳐 쓴 문장이 지워지고 기본 문장으로 돌아갑니다. 이 작업은 되돌릴 수 없습니다.</p>
        </ConfirmDialog>
      )}
    </section>
  )
}
