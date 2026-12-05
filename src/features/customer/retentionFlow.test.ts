import { describe, expect, it } from 'vitest'
import { NETWORK_ERROR } from '@/shared/api/client'
import { ANONYMIZE_BLOCKED_TITLE, ANONYMIZE_CONFIRM, ANONYMIZE_DONE, NO_VISIT, RETENTION_EMPTY, anonymizeErrorNotice, retentionDateText } from './retentionFlow'

// S-09 보관 기간 탭 문구·판단 (#134 34-5-b). 09 5장 빈 상태, 04 F-CUS-11, 05 POL-43·125, 08 0.3·49.

describe('문구', () => {
  it('빈 상태는 09 5장 원문 그대로', () => {
    expect(RETENTION_EMPTY).toBe('보관 기간이 지난 고객이 없습니다.')
  })

  it('확인 대화상자는 되돌릴 수 없음과, 바뀌는 것·남는 것을 모두 알린다 (05 POL-43, D-82)', () => {
    expect(ANONYMIZE_CONFIRM.irreversible).toContain('되돌릴 수 없습니다')
    expect(ANONYMIZE_CONFIRM.changes.join(' ')).toMatch(/\(삭제된 고객\).*연락처.*동의.*차량 번호/)
    expect(ANONYMIZE_CONFIRM.keeps).toMatch(/정비 이력.*그대로/)
  })
})

describe('retentionDateText — 서버 날짜 글자만 바꾼다', () => {
  it('YYYY-MM-DD → YYYY.MM.DD', () => {
    expect(retentionDateText('2021-03-02')).toBe('2021.03.02')
  })

  it('마지막 방문이 없으면(기준일 = 등록일, 04 F-CUS-11) 「방문 없음」', () => {
    expect(retentionDateText(null)).toBe(NO_VISIT)
    expect(retentionDateText(undefined)).toBe(NO_VISIT)
  })
})

describe('anonymizeErrorNotice — 49 실패 안내 (자동 재전송 없음, #166 PM 리뷰)', () => {
  it('409 네 가지는 짧은 제목 + 서버 문구(본문), 목록 다시 읽기, [익명화] 뺌(final)', () => {
    for (const code of ['RETENTION_NOT_REACHED', 'HAS_ACTIVE_RESERVATION', 'INVALID_STATUS_TRANSITION', 'CONCURRENT_MODIFICATION']) {
      expect(anonymizeErrorNotice(code)).toEqual({ title: ANONYMIZE_BLOCKED_TITLE, tone: 'warn', reloadList: true, final: true })
    }
  })

  it('404는 서버 문구만(제목 없음), 목록 다시 읽기, final (POL-128)', () => {
    expect(anonymizeErrorNotice('NOT_FOUND')).toEqual({ tone: 'error', reloadList: true, final: true })
  })

  it('응답 없음은 저장 여부를 단정하지 않고 다시 읽거나 보내지 않으며 final이 아니다 (POL-125)', () => {
    expect(anonymizeErrorNotice(NETWORK_ERROR)).toMatchObject({ tone: 'error', reloadList: false, final: false })
    expect(anonymizeErrorNotice(NETWORK_ERROR).title).toContain('못했을 수 있습니다')
  })

  it('그 밖의 코드(403·500 등)는 목록 그대로, final 아님', () => {
    for (const code of ['FORBIDDEN', 'INTERNAL_ERROR']) expect(anonymizeErrorNotice(code)).toMatchObject({ tone: 'error', reloadList: false, final: false })
  })

  it('완료 안내에는 이름이 없다 (05 POL-43)', () => {
    expect(ANONYMIZE_DONE).toBe('고객 정보를 익명화했습니다.')
  })
})
