import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// 위쪽 줄(<1024, 관리자 머리 포함)이 좁은 폭·큰 배율에서 글자를 쪼개지 않는다 (#144 후속).
// 실서버 확인: 720px·200%(CSS 폭 347px)에서 「로그아웃」·로고 글자가 한 글자씩 세로로 쌓였다.
// jsdom은 CSS를 계산하지 않으므로 주석을 걷어 낸 CSS에 규칙이 남아 있는지 본다(`?raw`는 Vitest에서 빈 문자열이라 파일을 직접 읽음).
const css = readFileSync(new URL('./AppLayout.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rule = (selector) => {
  const at = css.indexOf(selector)
  return at < 0 ? '' : css.slice(at, css.indexOf('}', at))
}

describe('위쪽 줄 좁은 폭', () => {
  it('줄이 모자라면 오른쪽 묶음을 다음 줄로 내린다', () => {
    expect(rule('.top-bar__row {')).toMatch(/flex-wrap:\s*wrap/)
  })

  it('로고·[+ 예약 등록]·[로그아웃]은 줄바꿈·줄어듦 없음 — 위쪽 줄(.top-bar) 안에서만', () => {
    const r = rule('.top-bar .sidebar-brand,\n.top-bar__cta,\n.top-bar .app-logout {')
    expect(r).toMatch(/flex:\s*none/)
    expect(r).toMatch(/white-space:\s*nowrap/)
    // .top-bar 없이 .app-logout 전체에 줄바꿈 금지를 거는 규칙은 없다(#194 PM 사후 리뷰)
    const bareNowrap = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(
      ([, selectors, body]) => selectors.split(',').some((s) => s.trim() === '.app-logout') && /white-space:\s*nowrap/.test(body),
    )
    expect(bareNowrap).toEqual([])
  })

  it('정비소·이름 요약만 한 줄 말줄임', () => {
    const r = rule('.top-bar__account > span,\n.top-bar__summary {')
    expect(r).toMatch(/text-overflow:\s*ellipsis/)
    expect(r).toMatch(/white-space:\s*nowrap/)
    expect(rule('.top-bar__account {')).toMatch(/min-width:\s*0/)
  })
})
