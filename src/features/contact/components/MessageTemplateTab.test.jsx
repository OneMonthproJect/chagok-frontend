// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import MessageTemplateTab from './MessageTemplateTab.jsx'

// S-09 문자 템플릿 탭 조립 (P2-A2, chagok-docs#323 계약, API 62~65). 실제 client.request를 가짜 fetch로 부른다.
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data) => json(200, { success: true, data, error: null })
const fail = (status, code, message = '서버 문구', fieldErrors = []) =>
  json(status, { success: false, data: null, error: { code, message, fieldErrors, details: null } })

const VARIABLES = [
  { key: '{정비소명}', label: '정비소명' },
  { key: '{고객명}', label: '고객명' },
  { key: '{정비소연락처}', label: '정비소 연락처' },
  { key: '{차량목록}', label: '차량 목록' },
]
const DEFAULT_BODY = '[{정비소명}] {고객명}님\n{차량목록}\n문의: {정비소연락처}'
const row = (over = {}) => ({ type: 'CYCLE', body: DEFAULT_BODY, isDefault: true, version: 0, updatedAt: null, ...over })
const list = (item = row()) => ok({ variables: VARIABLES, items: [item] })

const settle = async () => {
  for (let i = 0; i < 5; i += 1) await act(() => new Promise((r) => setTimeout(r, 0)))
}
const $ = (s) => document.querySelector(s)
const btn = (text, inDialog = false) =>
  Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text && Boolean(b.closest('[role="dialog"]')) === inDialog)
const calls = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`)
const sentBody = (index) => JSON.parse(fetchMock.mock.calls[index][1].body)

// React가 추적하는 value 설정자를 거쳐 입력 이벤트를 낸다
function type(textarea, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
  act(() => {
    setter.call(textarea, value)
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

let fetchMock
let queue
beforeEach(() => {
  queue = []
  fetchMock = vi.fn(() => Promise.resolve(queue.shift() ?? list()))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function renderTab(...responses) {
  queue.push(...responses)
  render(<MessageTemplateTab />)
  await settle()
}

describe('MessageTemplateTab — 불러오기', () => {
  it('62를 불러 기본 문장·변수·글자 수·수신거부 안내를 보이고, 고친 것이 없으면 저장은 비활성', async () => {
    await renderTab(list())
    expect(calls()).toEqual(['GET /api/message-templates'])
    expect($('textarea').value).toBe(DEFAULT_BODY)
    expect(document.body.textContent).toContain('지금은 기본 문장을 쓰고 있습니다.')
    expect(document.body.textContent).toContain('수신거부 안내 한 줄이 자동으로 붙으며 고칠 수 없습니다')
    expect(document.body.textContent).toContain(`${DEFAULT_BODY.length} / 500자`)
    expect(btn('{차량목록}')).toBeTruthy()
    expect(btn('저장').disabled).toBe(true)
  })

  it('불러오기 실패 → 안내 + [다시 불러오기](사람이 누를 때만 다시 보낸다)', async () => {
    await renderTab(fail(500, 'INTERNAL_ERROR'))
    expect(document.body.textContent).toContain('문자 템플릿을 불러오지 못했습니다.')
    expect(calls()).toHaveLength(1)
    click(btn('다시 불러오기'))
    await settle()
    expect(calls()).toHaveLength(2)
    expect($('textarea').value).toBe(DEFAULT_BODY)
  })

  it('정비사 등 403이면 서버 문구 그대로 안내한다', async () => {
    await renderTab(fail(403, 'FORBIDDEN', '이 기능을 사용할 권한이 없습니다.'))
    expect(document.body.textContent).toContain('문자 템플릿을 불러오지 못했습니다.')
    expect(document.body.textContent).toContain('이 기능을 사용할 권한이 없습니다.')
  })
})

describe('MessageTemplateTab — 저장(63)', () => {
  it('고치면 저장이 켜지고, 첫 저장은 version 0으로 보낸다. 성공하면 완료 안내와 「고쳐 쓰는 중」', async () => {
    await renderTab(list())
    type($('textarea'), '{고객명}님 {차량목록}')
    expect(btn('저장').disabled).toBe(false)
    queue.push(ok(row({ body: '{고객명}님 {차량목록}', isDefault: false, version: 0, updatedAt: '2026-12-03T12:00:00' })))
    click(btn('저장'))
    await settle()

    expect(calls()[1]).toBe('PUT /api/message-templates/CYCLE')
    expect(sentBody(1)).toEqual({ body: '{고객명}님 {차량목록}', version: 0 })
    expect(document.body.textContent).toContain('문자 템플릿을 저장했습니다.')
    expect(document.body.textContent).toContain('고쳐 쓰는 중입니다.')
    expect(btn('저장').disabled).toBe(true)
  })

  it('규칙을 어기면 요청 없이 칸 아래에 사유를 보인다({차량목록} 없음·모르는 변수)', async () => {
    await renderTab(list())
    type($('textarea'), '안녕하세요')
    click(btn('저장'))
    await settle()
    expect(calls()).toHaveLength(1)
    expect(document.body.textContent).toContain('{차량목록}는 꼭 들어가야 합니다.')

    type($('textarea'), '{차량목록} {전화번호}')
    click(btn('저장'))
    await settle()
    expect(calls()).toHaveLength(1)
    expect(document.body.textContent).toContain('사용할 수 없는 변수가 있습니다: {전화번호}')
  })

  it('서버 400의 본문 사유는 칸 아래에 그대로 보인다(입력값 유지)', async () => {
    await renderTab(list())
    type($('textarea'), '{차량목록} 안녕')
    queue.push(fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'body', reason: '서버가 정한 사유' }]))
    click(btn('저장'))
    await settle()
    expect(document.body.textContent).toContain('서버가 정한 사유')
    expect($('textarea').value).toBe('{차량목록} 안녕')
  })

  it('409: 입력한 본문은 그대로 두고 저장·미리보기를 막은 채 [최신 내용 불러오기]를 보인다. 누르면 62를 다시 읽는다', async () => {
    await renderTab(list())
    type($('textarea'), '{차량목록} 내가 고침')
    queue.push(fail(409, 'CONCURRENT_MODIFICATION'))
    click(btn('저장'))
    await settle()

    expect(document.body.textContent).toContain('다른 직원이 먼저 수정했습니다')
    expect($('textarea').value).toBe('{차량목록} 내가 고침')
    expect($('textarea').readOnly).toBe(true) // 고칠 수는 없지만 복사는 할 수 있다
    expect(btn('{차량목록}').disabled).toBe(true)
    expect(document.body.textContent).toContain('불러오면 지금 입력한 내용은 사라지니')
    expect(btn('저장').disabled).toBe(true)
    expect(calls().filter((c) => c.startsWith('PUT'))).toHaveLength(1) // 자동 재전송 없음 (POL-125)

    queue.push(list(row({ body: '{차량목록} 다른 직원', isDefault: false, version: 3, updatedAt: '2026-12-03T11:00:00' })))
    click(btn('최신 내용 불러오기'))
    await settle()
    expect($('textarea').value).toBe('{차량목록} 다른 직원')
    expect($('textarea').readOnly).toBe(false)
  })

  it('응답 없음은 저장 여부를 모른다는 안내이고 다시 보내지 않는다', async () => {
    await renderTab(list())
    type($('textarea'), '{차량목록} 수정')
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('network')))
    click(btn('저장'))
    await settle()
    expect(document.body.textContent).toContain('저장하지 못했을 수 있습니다')
    expect(calls().filter((c) => c.startsWith('PUT'))).toHaveLength(1)
  })
})

describe('MessageTemplateTab — 미리보기(65)·되돌리기(64)', () => {
  it('미리보기는 서버가 만든 문장을 그대로 보이고, 본문을 고치면 미리보기를 지운다', async () => {
    await renderTab(list())
    queue.push(ok({ text: '차곡카센터 홍길동\n\n수신을 원하지 않으시면 02-0000-0001로 알려 주세요' }))
    click(btn('미리보기'))
    await settle()
    expect(calls()[1]).toBe('POST /api/message-templates/preview')
    expect(sentBody(1)).toEqual({ type: 'CYCLE', body: DEFAULT_BODY })
    expect($('.message-template__preview-text').textContent).toContain('차곡카센터 홍길동')

    type($('textarea'), `${DEFAULT_BODY}!`)
    expect($('.message-template__preview-text')).toBeNull()
  })

  it('기본 문장으로 되돌리기: 기본이면 비활성, 고쳐 쓰는 중이면 확인 대화상자 → 64 → 기본 문장·완료 안내', async () => {
    await renderTab(list(row({ body: '{차량목록}', isDefault: false, version: 2, updatedAt: '2026-12-03T11:00:00' })))
    click(btn('기본 문장으로 되돌리기'))
    await settle()
    expect($('[role="dialog"]').textContent).toContain('기본 문장으로 되돌릴까요?')
    expect(calls()).toHaveLength(1) // 확인 전에는 요청 없음

    queue.push(ok(row()))
    click(btn('되돌리기', true))
    await settle()
    expect(calls()[1]).toBe('DELETE /api/message-templates/CYCLE')
    expect($('textarea').value).toBe(DEFAULT_BODY)
    expect(document.body.textContent).toContain('기본 문장으로 되돌렸습니다.')
    expect(btn('기본 문장으로 되돌리기').disabled).toBe(true)
  })

  it('미리보기 응답을 기다리는 사이 본문을 고치면 늦게 온 미리보기는 보이지 않는다', async () => {
    await renderTab(list())
    let release
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve(ok({ text: '고치기 전 본문의 미리보기' })) }))
    click(btn('미리보기'))
    await settle()
    type($('textarea'), `${DEFAULT_BODY}!`)
    release()
    await settle()
    expect($('.message-template__preview-text')).toBeNull()
    expect($('textarea').value).toBe(`${DEFAULT_BODY}!`)
  })

  it('되돌리기(64)가 실패하면 입력한 본문은 그대로 두고 실패 안내를 보인다', async () => {
    await renderTab(list(row({ body: '{차량목록}', isDefault: false, version: 2, updatedAt: '2026-12-03T11:00:00' })))
    type($('textarea'), '{차량목록} 고치는 중')
    click(btn('기본 문장으로 되돌리기'))
    await settle()
    queue.push(fail(500, 'INTERNAL_ERROR'))
    click(btn('되돌리기', true))
    await settle()
    expect(calls()[1]).toBe('DELETE /api/message-templates/CYCLE')
    expect($('textarea').value).toBe('{차량목록} 고치는 중')
    expect(document.body.textContent).toContain('저장하지 못했습니다.')
  })

  it('본문을 콘솔·브라우저 저장소에 남기지 않는다 (POL-46)', async () => {
    const spies = ['log', 'info', 'warn', 'error', 'debug'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    await renderTab(list())
    type($('textarea'), '{차량목록} 비밀 문장 SECRET-BODY')
    queue.push(ok(row({ body: '{차량목록} 비밀 문장 SECRET-BODY', isDefault: false, updatedAt: '2026-12-03T12:00:00' })))
    click(btn('저장'))
    await settle()
    const seen = [...spies.flatMap((s) => s.mock.calls), ...setItem.mock.calls].flat().map(String).join(' ')
    expect(seen).not.toContain('SECRET-BODY')
    spies.forEach((s) => s.mockRestore())
    setItem.mockRestore()
  })

  it('돌아가기를 누르면 아무것도 지우지 않는다', async () => {
    await renderTab(list(row({ body: '{차량목록}', isDefault: false, version: 2, updatedAt: '2026-12-03T11:00:00' })))
    click(btn('기본 문장으로 되돌리기'))
    await settle()
    click(btn('돌아가기', true))
    await settle()
    expect($('[role="dialog"]')).toBeNull()
    expect(calls()).toHaveLength(1)
    expect($('textarea').value).toBe('{차량목록}')
  })
})
