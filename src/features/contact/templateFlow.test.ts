import { beforeEach, describe, expect, it } from 'vitest'
import { NETWORK_ERROR } from '@/shared/api/client'
import {
  BODY_MAX,
  bodyFieldError,
  bodyLength,
  isDirty,
  templateErrorNotice,
  unknownVariables,
  validateBody,
} from './templateFlow'
import {
  mockGetMessageTemplates,
  mockPreviewMessageTemplate,
  mockResetMessageTemplate,
  mockSaveMessageTemplate,
  resetMockMessageTemplate,
} from './mocks'
import type { TemplateVariable } from './types'

// 문자 템플릿 규칙·문구와 Mock의 모양 (P2-A2, chagok-docs#323 계약 ⑥~⑧, API 62~65)

const VARIABLES: TemplateVariable[] = [
  { key: '{정비소명}', label: '정비소명' },
  { key: '{고객명}', label: '고객명' },
  { key: '{정비소연락처}', label: '정비소 연락처' },
  { key: '{차량목록}', label: '차량 목록' },
]
type Res = { status: number; body: { data: Record<string, unknown>; error: { code: string; fieldErrors: { field: string }[] } | null } }

describe('본문 규칙 (계약 ⑥)', () => {
  it('앞뒤 공백을 뺀 길이로 센다', () => {
    expect(bodyLength('  {차량목록}  ')).toBe(6)
  })

  it('1~500자: 비었거나 공백뿐이면 거절, 500자는 통과, 501자는 거절', () => {
    expect(validateBody('   ', VARIABLES)).toMatch(/1자 이상 500자 이하/)
    expect(validateBody('{차량목록}' + '가'.repeat(BODY_MAX - 6), VARIABLES)).toBeNull()
    expect(validateBody('{차량목록}' + '가'.repeat(BODY_MAX - 5), VARIABLES)).toMatch(/500자 이하/)
  })

  it('{차량목록}이 꼭 있어야 한다', () => {
    expect(validateBody('안녕하세요 {고객명}님', VARIABLES)).toBe('{차량목록}는 꼭 들어가야 합니다.')
    expect(validateBody('{고객명}님 {차량목록}', VARIABLES)).toBeNull()
  })

  it('정해진 4개 밖의 {…}는 거절하고 어떤 변수인지 알려 준다(빈 {}도 거절)', () => {
    expect(unknownVariables('{전화번호} {차량목록} {전화번호} {}', VARIABLES)).toEqual(['{전화번호}', '{}'])
    expect(validateBody('{차량목록} {전화번호}', VARIABLES)).toBe('사용할 수 없는 변수가 있습니다: {전화번호}')
  })

  it('서버 400의 본문 칸 사유만 꺼낸다', () => {
    expect(bodyFieldError([{ field: 'type', reason: 'a' }, { field: 'body', reason: 'b' }])).toBe('b')
    expect(bodyFieldError([])).toBeNull()
    expect(bodyFieldError(undefined)).toBeNull()
  })

  it('고친 것이 있는지: 앞뒤 공백 차이는 같은 것으로 본다', () => {
    expect(isDirty('{차량목록} ', '{차량목록}')).toBe(false)
    expect(isDirty('{차량목록}!', '{차량목록}')).toBe(true)
  })
})

describe('저장 실패 안내 (POL-121·125)', () => {
  it('409는 경고 + 최신 내용 불러오기, 응답 없음은 저장 여부를 모른다는 안내(다시 불러오기 없음)', () => {
    expect(templateErrorNotice('CONCURRENT_MODIFICATION')).toMatchObject({ tone: 'warn', offerReload: true })
    expect(templateErrorNotice(NETWORK_ERROR)).toMatchObject({ tone: 'error', offerReload: false })
    expect(templateErrorNotice(NETWORK_ERROR).title).toContain('저장하지 못했을 수 있습니다')
  })

  it('403은 서버 문구 그대로(제목 없음), 그 밖은 일반 실패', () => {
    expect(templateErrorNotice('FORBIDDEN').title).toBeUndefined()
    expect(templateErrorNotice('INTERNAL_ERROR').title).toBe('저장하지 못했습니다.') // 08 0.3: 500은 INTERNAL_ERROR (CTR-7)
  })

  it('08에 없는 모르는 코드도 일반 실패로 보인다(서버가 새 코드를 보내도 화면이 깨지지 않게)', () => {
    expect(templateErrorNotice('SOMETHING_NEW').title).toBe('저장하지 못했습니다.')
  })
})

describe('Mock이 계약 62~65와 같은 모양', () => {
  beforeEach(() => resetMockMessageTemplate())

  it('62: 행이 없으면 기본 문장·isDefault=true·version=0·updatedAt=null, 변수 4개', () => {
    const res = mockGetMessageTemplates() as Res
    expect(res.status).toBe(200)
    expect((res.body.data.variables as { key: string }[]).map((v) => v.key)).toEqual(['{정비소명}', '{고객명}', '{정비소연락처}', '{차량목록}'])
    const item = (res.body.data.items as Record<string, unknown>[])[0]
    expect(Object.keys(item)).toEqual(['type', 'body', 'isDefault', 'version', 'updatedAt'])
    expect(item).toMatchObject({ type: 'CYCLE', isDefault: true, version: 0, updatedAt: null })
    expect(validateBody(String(item.body), VARIABLES)).toBeNull() // 기본 문장도 같은 규칙을 통과한다
  })

  it('63: 첫 저장은 version 0 → 응답 version 0·isDefault=false, 그 번호로 고치면 1이 되고, 지난 번호(0)로 다시 보내면 409', () => {
    const first = mockSaveMessageTemplate('CYCLE', { body: ' {고객명}님 {차량목록} ', version: 0 }) as Res
    expect(first.status).toBe(200)
    expect(first.body.data).toMatchObject({ body: '{고객명}님 {차량목록}', isDefault: false, version: 0 })

    const second = mockSaveMessageTemplate('CYCLE', { body: '{차량목록}', version: 0 }) as Res
    expect(second.status).toBe(200)
    expect(second.body.data).toMatchObject({ body: '{차량목록}', version: 1 })

    const stale = mockSaveMessageTemplate('CYCLE', { body: '{고객명} {차량목록}', version: 0 }) as Res
    expect(stale.status).toBe(409)
    expect(stale.body.error?.code).toBe('CONCURRENT_MODIFICATION')
  })

  it('63: 지금과 같은 본문을 다시 저장하면 번호·시각이 그대로다(서버와 같음)', () => {
    const first = mockSaveMessageTemplate('CYCLE', { body: '{차량목록}', version: 0 }) as Res
    const again = mockSaveMessageTemplate('CYCLE', { body: ' {차량목록} ', version: 0 }) as Res
    expect(again.status).toBe(200)
    expect(again.body.data).toEqual(first.body.data)
    expect(again.body.data.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/) // UTC 'Z'가 아닌 서버 형식
  })


  it('63: type 밖의 값 400(type), 본문 규칙 400(body), 행이 없는데 version≠0은 409', () => {
    const badType = mockSaveMessageTemplate('BIRTHDAY', { body: '{차량목록}', version: 0 }) as Res
    expect(badType.status).toBe(400)
    expect(badType.body.error?.fieldErrors[0].field).toBe('type')
    const badBody = mockSaveMessageTemplate('CYCLE', { body: '안녕', version: 0 }) as Res
    expect(badBody.status).toBe(400)
    expect(badBody.body.error?.fieldErrors[0].field).toBe('body')
    expect((mockSaveMessageTemplate('CYCLE', { body: '{차량목록}', version: 3 }) as Res).status).toBe(409)
  })

  it('64: 행을 지워 기본 문장(version 0)으로 되돌린다. 이미 기본이어도 같은 응답', () => {
    mockSaveMessageTemplate('CYCLE', { body: '{차량목록}', version: 0 })
    const res = mockResetMessageTemplate('CYCLE') as Res
    expect(res.body.data).toMatchObject({ isDefault: true, version: 0, updatedAt: null })
    expect((mockResetMessageTemplate('CYCLE') as Res).body.data).toMatchObject({ isDefault: true })
    expect((mockResetMessageTemplate('BIRTHDAY') as Res).status).toBe(400)
  })

  it('65: 변수를 채우고 수신거부 줄을 맨 끝에 한 번만 붙인다. 본문 규칙은 63과 같다', () => {
    const res = mockPreviewMessageTemplate({ type: 'CYCLE', body: '{정비소명} {고객명}\n{차량목록}' }) as Res
    const text = String(res.body.data.text)
    expect(text).toContain('차곡카센터 홍길동')
    expect(text).toContain('12가3456')
    expect(text.split('수신을 원하지 않으시면')).toHaveLength(2)
    expect(text.split('\n').at(-1)).toMatch(/^수신을 원하지 않으시면 .+로 알려 주세요$/)
    expect((mockPreviewMessageTemplate({ type: 'CYCLE', body: '안녕' }) as Res).status).toBe(400)
  })

  it('65: 본문이 수신거부 줄을 중간에 쓰고 뒤에 글이 이어지면 맨 끝에 한 번 더 붙고, 그 줄로 끝나면 중복하지 않는다', () => {
    const phoneLine = (text: string) => text.match(/수신을 원하지 않으시면 \S+로 알려 주세요/)?.[0] ?? ''
    const base = String((mockPreviewMessageTemplate({ type: 'CYCLE', body: '{차량목록}' }) as Res).body.data.text)
    const line = phoneLine(base)
    const middle = String((mockPreviewMessageTemplate({ type: 'CYCLE', body: `${line}\n{차량목록}\n감사합니다` }) as Res).body.data.text)
    expect(middle.endsWith(line)).toBe(true)
    expect(middle.split('수신을 원하지 않으시면')).toHaveLength(3)
    const atEnd = String((mockPreviewMessageTemplate({ type: 'CYCLE', body: `{차량목록}\n${line}` }) as Res).body.data.text)
    expect(atEnd.split('수신을 원하지 않으시면')).toHaveLength(2)
  })
})
