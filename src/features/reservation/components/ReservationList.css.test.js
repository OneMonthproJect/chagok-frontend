import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// 예약 목록 줄의 시각 칸 (D-21 개정 후속, chagok-frontend#279). 실서버 확인(2026-12-07): 홈 「오늘 예약」 패널에서
// 소요 칸 3칸 예약의 「16:00~17:30」이 44px 고정 칸에 잘려 「16:00~1」만 보이고 번호판에 가렸다.
// jsdom은 CSS를 계산하지 않으므로 주석을 걷어 낸 CSS 규칙을 본다(`?raw`는 Vitest에서 빈 문자열이라 파일을 직접 읽음).
const css = readFileSync(new URL('./ReservationList.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const columnsOf = (selector) =>
  [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter(([, selectors]) => selectors.split(',').some((s) => s.trim() === selector))
    .map(([, , body]) => body.match(/grid-template-columns:\s*([^;]+);/)?.[1])
    .filter(Boolean)

describe('예약 목록 줄 시각 칸', () => {
  it('기본·좁은 화면·우측 패널 모두 첫 칸(시각)이 고정 폭이 아니라 글자만큼 넓어진다', () => {
    const all = [...columnsOf('.rsv-row__primary'), ...columnsOf('.rsv-list--panel .rsv-row__primary')]
    expect(all).toHaveLength(3)
    for (const columns of all) expect(columns).toMatch(/^minmax\(\d+px, max-content\)/)
  })

  it('시각 글자는 줄바꿈하지 않는다(「10:00~」/「11:30」으로 쪼개지지 않게)', () => {
    const body = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].find(([, s]) => s.split(',').some((x) => x.trim() === '.rsv-row__primary strong'))?.[2]
    expect(body).toMatch(/white-space:\s*nowrap/)
  })
})
