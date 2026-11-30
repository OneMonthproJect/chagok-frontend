import { describe, expect, it } from 'vitest'
import { NETWORK_ERROR } from '@/shared/api/client'
import { ANONYMIZE_CONFIRM, NO_VISIT, RETENTION_EMPTY, anonymizeErrorNotice, retentionDateText } from './retentionFlow'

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

describe('anonymizeErrorNotice — 49 실패 안내 (자동 재전송 없음)', () => {
  it('409 RETENTION_NOT_REACHED·HAS_ACTIVE_RESERVATION은 서버 판정을 알리고 목록을 다시 불러온다', () => {
    expect(anonymizeErrorNotice('RETENTION_NOT_REACHED')).toMatchObject({ tone: 'warn', reloadList: true })
    expect(anonymizeErrorNotice('RETENTION_NOT_REACHED').title).toContain('5년')
    expect(anonymizeErrorNotice('HAS_ACTIVE_RESERVATION')).toMatchObject({ tone: 'warn', reloadList: true })
    expect(anonymizeErrorNotice('HAS_ACTIVE_RESERVATION').title).toContain('예약')
  })

  it('404는 목록을 다시 불러온다 (찾을 수 없는 고객, POL-128)', () => {
    expect(anonymizeErrorNotice('NOT_FOUND')).toMatchObject({ tone: 'error', reloadList: true })
    expect(anonymizeErrorNotice('NOT_FOUND').body).toBeUndefined()
  })

  it('응답 없음은 저장 여부를 단정하지 않고, 목록 재조회도 자동으로 하지 않는다 (POL-125)', () => {
    const notice = anonymizeErrorNotice(NETWORK_ERROR)
    expect(notice).toMatchObject({ tone: 'error', reloadList: false })
    expect(notice.body).toBeUndefined()
    expect(notice.title).toContain('못했을 수 있습니다')
  })

  it('그 밖의 코드(403·500 등)는 서버·client 문구를 아래 줄에 보이고 목록은 그대로', () => {
    for (const code of ['FORBIDDEN', 'INTERNAL_ERROR']) {
      expect(anonymizeErrorNotice(code)).toMatchObject({ tone: 'error', reloadList: false })
      expect(anonymizeErrorNotice(code).body).toBeUndefined()
    }
  })
})
