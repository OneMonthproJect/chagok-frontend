import { useId, useRef, useState } from 'react'
import Button from '@/shared/ui/Button.jsx'
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx'
import FormField from '@/shared/ui/FormField.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import Pagination from '@/shared/ui/Pagination.jsx'
import { ADDRESS_SEARCH_TEXT as T, addressKeywordError, addressPickLabel } from '@/shared/lib/shopRules'
import './AddressSearchDialog.css'

// 정비소 주소 검색 대화상자 — 관리자 S-10(API 59, P1-보완 02-2 D, chagok-docs#317)과 사장 S-09 사업장정보(API 73, P2-E1)가 같이 쓴다.
// 검색 함수 search(keyword, page)는 쓰는 쪽(feature)이 넘긴다 — 같은 서비스·같은 응답 모양, 경로만 역할별(chagok-docs#335 issuecomment-7382745373).
// - 검색어는 서버와 같은 규칙(2~80자)으로 먼저 검사하고, 400 fieldErrors[keyword](외부가 거부한 검색어 포함)는 검색어 칸에 보인다.
// - 결과는 한 쪽 10건 + 쪽 번호(목록 쪽 나누기 통일). 받는 동안 검색·쪽 이동을 막고, 늦게 온 이전 응답은 버린다.
// - status UNAVAILABLE(외부 장애·키 없음)은 오류가 아니라 「직접 입력」 안내. 그 밖의 실패는 안내 + 사람이 누르는 다시 시도(POL-125).
// - [선택] → onPick(도로명주소). 상세주소는 사람이 칸에 이어서 쓴다. 검색어·결과는 이 대화상자 상태에만 둔다(저장 안 함).
// - 검색 제출은 부모 폼(개설 32·수정 54)으로 전파하지 않는다(포털이어도 React 이벤트는 트리를 따라 올라감).
// props: search(keyword, page) → Promise<{ status, items, page, totalPages, totalElements, size }>, stacked(다른 모달 위에서 열 때), onPick(roadAddress), onClose()

export default function AddressSearchDialog({ search, subtitle = null, stacked = false, onPick, onClose }) {
  const idPrefix = useId()
  const formId = `${idPrefix}-form`
  const [keyword, setKeyword] = useState('')
  const [keywordError, setKeywordError] = useState()
  const [state, setState] = useState({ loading: false, data: null, error: null, query: null })
  const requestSeq = useRef(0)

  async function run(query, page) {
    const seq = ++requestSeq.current
    setState((prev) => ({ ...prev, loading: true, error: null }))
    try {
      const data = await search(query, page)
      if (seq !== requestSeq.current) return
      setState({ loading: false, data, error: null, query })
    } catch (error) {
      if (seq !== requestSeq.current) return
      const fieldReason = error?.fieldErrors?.find((f) => f.field === 'keyword')?.reason
      if (fieldReason) {
        setKeywordError(fieldReason)
        setState({ loading: false, data: null, error: null, query: null })
      } else {
        const retry = () => run(query, page)
        // 같은 검색어의 쪽 이동 실패는 보이던 쪽을 둔 채 안내(POL-125). 새 검색어 실패는 이전 검색어의 결과가 이번 결과처럼
        // 남지 않게 비운다(#277 안전장치 7)
        setState((prev) =>
          prev.query === query
            ? { ...prev, loading: false, error, retry }
            : { loading: false, data: null, error, query: null, retry },
        )
      }
    }
  }

  function submit(event) {
    event.preventDefault()
    // 대화상자는 포털로 body에 그려지지만 React 이벤트는 컴포넌트 트리를 따라 올라간다 — 개설 폼·수정 모달의 onSubmit(32·54)이
    // 함께 불리지 않게 여기서 멈춘다
    event.stopPropagation()
    if (state.loading) return
    const reason = addressKeywordError(keyword)
    setKeywordError(reason)
    if (reason) return
    run(keyword.trim(), 0)
  }

  const { data } = state
  return (
    <Modal
      open
      stacked={stacked}
      size="lg"
      title={T.title}
      subtitle={subtitle ?? T.subtitle}
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {T.close}
        </Button>
      }
    >
      <form id={formId} className="address-search" aria-label={T.title} noValidate onSubmit={submit}>
        <div className="address-search__bar">
          <FormField id={`${idPrefix}-keyword`} label={T.keyword} required hint={T.keywordHint} error={keywordError}>
            <input
              type="search"
              value={keyword}
              maxLength={200}
              autoComplete="off"
              data-autofocus
              onChange={(event) => {
                setKeyword(event.target.value)
                if (keywordError) setKeywordError(addressKeywordError(event.target.value))
              }}
            />
          </FormField>
          <Button type="submit" loading={state.loading} pendingText="검색 중…">
            {T.search}
          </Button>
        </div>
      </form>

      {state.error && <ErrorNotice title={T.searchError} error={state.error} onRetry={state.retry} />}

      {data?.status === 'UNAVAILABLE' && (
        <p className="address-search__notice" role="status">
          {T.unavailable}
        </p>
      )}

      {data?.status === 'OK' && data.items.length === 0 && (
        <p className="address-search__notice" role="status">
          {T.empty}
        </p>
      )}

      {data?.status === 'OK' && data.items.length > 0 && (
        <>
          <ul className="address-search__list" aria-label={T.listLabel} aria-busy={state.loading || undefined}>
            {data.items.map((item) => (
              <li key={`${item.zipCode}-${item.roadAddress}`} className="address-search__item">
                <div className="address-search__text">
                  <span className="address-search__road">{item.roadAddress}</span>
                  <span className="address-search__meta">
                    {item.jibunAddress && <>지번 {item.jibunAddress} · </>}우편번호 {item.zipCode}
                  </span>
                </div>
                <Button variant="secondary" size="sm" aria-label={addressPickLabel(item.roadAddress)} onClick={() => onPick(item.roadAddress)}>
                  {T.pick}
                </Button>
              </li>
            ))}
          </ul>
          <Pagination
            className="address-search__pager"
            page={data.page}
            totalPages={data.totalPages}
            total={data.totalElements}
            size={data.size}
            count={data.items.length}
            busy={state.loading}
            label="주소 검색 결과 쪽"
            onChange={(page) => run(state.query, page)}
          />
        </>
      )}
    </Modal>
  )
}
