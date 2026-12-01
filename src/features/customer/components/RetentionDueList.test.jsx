// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import RetentionDueList from './RetentionDueList.jsx'

// S-09 보관 기간 경과 고객 목록 (#134 34-5-b). 09 S-09 칸(이름 · 마지막 방문일 · 기준일 · [익명화]), 09 5장 빈 상태.
// 48 응답 전체가 아니라 09 칸만 받는다(48 vehicles는 08 미확정). 값은 가상(POL-40).

afterEach(() => {
  cleanup()
})

const ITEMS = [
  { customerId: 7, name: '가상고객', lastVisitDate: '2021-03-02', baseDate: '2021-03-02' },
  { customerId: 8, name: '방문없음고객', lastVisitDate: null, baseDate: '2020-11-01' },
]

const rows = () => Array.from(document.querySelectorAll('tbody tr'))
const cells = (row) => Array.from(row.querySelectorAll('th, td')).map((cell) => cell.textContent)

describe('RetentionDueList', () => {
  it('목록이 비면 09 5장 문구만 보이고 버튼은 없다', () => {
    render(<RetentionDueList items={[]} onAnonymize={vi.fn()} />)
    expect(document.body.textContent).toContain('보관 기간이 지난 고객이 없습니다.')
    expect(document.querySelector('table')).toBeNull()
    expect(document.querySelectorAll('button')).toHaveLength(0)
  })

  it('줄마다 이름 · 마지막 방문일 · 기준일 · [익명화] (날짜는 서버 값의 글자만 바꿈)', () => {
    render(<RetentionDueList items={ITEMS} onAnonymize={vi.fn()} />)
    expect(Array.from(document.querySelectorAll('thead th')).map((th) => th.textContent)).toEqual(['이름', '마지막 방문일', '기준일', '익명화'])
    expect(rows().map(cells)).toEqual([
      ['가상고객', '2021.03.02', '2021.03.02', '익명화'],
      ['방문없음고객', '방문 없음', '2020.11.01', '익명화'],
    ])
  })

  it('[익명화]는 그 줄의 고객으로 onAnonymize만 부른다 (대화상자는 조립하는 화면이 연다)', async () => {
    const onAnonymize = vi.fn()
    render(<RetentionDueList items={ITEMS} onAnonymize={onAnonymize} />)
    click(document.querySelector('button[aria-label="방문없음고객 익명화"]'))
    // Button은 두 번 누름 잠금(submitGuard) 뒤 다음 마이크로태스크에서 onClick을 부른다
    await act(async () => {})
    expect(onAnonymize).toHaveBeenCalledTimes(1)
    expect(onAnonymize).toHaveBeenCalledWith(ITEMS[1])
  })

  it('onAnonymize가 없으면 버튼을 그리지 않는다 (연결 안 된 버튼 없음)', () => {
    render(<RetentionDueList items={ITEMS} />)
    expect(document.querySelectorAll('button')).toHaveLength(0)
    expect(document.querySelectorAll('thead th')).toHaveLength(3)
  })
})
