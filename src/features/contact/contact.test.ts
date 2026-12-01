import { describe, expect, it } from 'vitest'
import { RESULT_OPTIONS, contactSavedText, isMessagingDevice, nextStepOf, resultLabel, smsLink } from './contactFlow'
import { mockCreateContact, mockGetMessageDraft } from './mocks'

// 문자 초안·연락 결과 규칙 (04 F-CON-01·02, 05 POL-110~115, 08 28·29, chagok-frontend#114)

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15'
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36'

describe('연락 결과 6개 (04 F-CON-02, D-59)', () => {
  it('값과 이름이 04 순서 그대로', () => {
    expect(RESULT_OPTIONS.map((o) => o.value)).toEqual(['RESERVED', 'ABSENT', 'ALREADY_DONE', 'CONTACTED', 'WRONG_NUMBER', 'REFUSED'])
    expect(RESULT_OPTIONS.map((o) => o.label)).toEqual(['예약함', '부재', '이미 정비함', '연락함', '번호 오류', '연락 거부'])
    expect(resultLabel('ABSENT')).toBe('부재')
    expect(contactSavedText('김민수', 'REFUSED')).toBe('김민수 고객의 연락 결과를 기록했습니다(연락 거부).')
  })

  it('다음 일: 예약함 → M-02, 이미 정비함 → S-08, 연락 거부 → 동의 해제 확인, 나머지 없음 (POL-112·113)', () => {
    expect(nextStepOf('RESERVED')).toBe('reservation')
    expect(nextStepOf('ALREADY_DONE')).toBe('visit')
    expect(nextStepOf('REFUSED')).toBe('consent')
    for (const r of ['ABSENT', 'CONTACTED', 'WRONG_NUMBER'] as const) expect(nextStepOf(r)).toBe('none')
  })
})

describe('복사 / 문자 앱 열기 (POL-111)', () => {
  it('폰·태블릿(iPhone·Android·터치 Mac=iPadOS)은 열기, PC는 복사', () => {
    expect(isMessagingDevice(IPHONE)).toBe(true)
    expect(isMessagingDevice(ANDROID)).toBe(true)
    expect(isMessagingDevice(MAC, 5)).toBe(true)
    expect(isMessagingDevice(MAC, 0)).toBe(false)
    expect(isMessagingDevice(WINDOWS)).toBe(false)
  })

  it('링크: 번호는 숫자만, iOS는 &body=, Android는 ?body=, 본문은 인코딩', () => {
    expect(smsLink('010-0000-0001', '안녕 & 하세요', IPHONE)).toBe(`sms:01000000001&body=${encodeURIComponent('안녕 & 하세요')}`)
    expect(smsLink('010-0000-0001', '줄\n바꿈', ANDROID)).toBe(`sms:01000000001?body=${encodeURIComponent('줄\n바꿈')}`)
  })
})

describe('Mock이 08 28·29와 같은 모양', () => {
  it('28: { customerId, phone(전체), text } + 끝에 수신거부 안내 한 줄, 대상 아닌 고객은 404', () => {
    const res = mockGetMessageDraft(1) as { status: number; body: { data: Record<string, unknown> } }
    expect(res.status).toBe(200)
    expect(Object.keys(res.body.data)).toEqual(['customerId', 'phone', 'text'])
    expect(res.body.data.phone).toBe('010-0000-0001')
    expect(String(res.body.data.text).split('\n').at(-1)).toMatch(/^수신을 원하지 않으시면 .+로 알려 주세요$/)
    expect(mockGetMessageDraft(999).status).toBe(404)
  })

  it('29: { contactId }. 6개 밖 값은 400 + fieldErrors 빈 배열(0.2), 누락·memo 201자는 그 필드, 없는 고객 404 (08 8.3, 04 N4·N6)', () => {
    type Res = { status: number; body: { data: Record<string, unknown>; error: { code: string; fieldErrors: { field: string }[] } } }
    const call = (body: unknown) => mockCreateContact(body as never) as Res
    const res = call({ customerId: 1, result: 'ABSENT' })
    expect(res.status).toBe(200)
    expect(Object.keys(res.body.data)).toEqual(['contactId'])
    expect(call({ customerId: 1, result: 'SENT' }).status).toBe(400)
    expect(call({ customerId: 1, result: 'SENT' }).body.error.fieldErrors).toEqual([])
    expect(call({ result: 'ABSENT' }).body.error.fieldErrors.map((e) => e.field)).toEqual(['customerId'])
    expect(call({ customerId: 1 }).body.error.fieldErrors.map((e) => e.field)).toEqual(['result'])
    expect(call({ customerId: 1, result: 'ABSENT', memo: 'x'.repeat(201) }).body.error.fieldErrors.map((e) => e.field)).toEqual(['memo'])
    expect(call({ customerId: 1, result: 'ABSENT', memo: 'x'.repeat(200) }).status).toBe(200)
    expect(call({ customerId: 999, result: 'ABSENT' }).body.error.code).toBe('NOT_FOUND')
  })
})
