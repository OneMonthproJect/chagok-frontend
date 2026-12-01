import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import AssigneeLabel from './AssigneeLabel.jsx'
import { assigneeColorClass } from '../assigneeColor'

// 담당 파스텔 (#110 8절): 04 F-RSV-05대로 colorIndex 8색 순환, 이름은 항상 함께
describe('AssigneeLabel', () => {
  it.each([
    [0, 'c0'], [1, 'c1'], [6, 'c6'], [7, 'c7'], [8, 'c0'], [-1, 'c7'],
  ])('colorIndex %s → %s', (colorIndex, color) => {
    expect(assigneeColorClass({ staffId: 1, name: '박사장', colorIndex })).toBe(`assignee-color--${color}`)
  })

  it('이름을 글자로 보이고, 담당이 없으면 그리지 않는다', () => {
    const html = renderToStaticMarkup(<AssigneeLabel assignee={{ staffId: 2, name: '김정비', colorIndex: 1 }} />)
    expect(html).toContain('assignee-label assignee-color--c1')
    expect(html).toContain('김정비')
    expect(renderToStaticMarkup(<AssigneeLabel assignee={null} />)).toBe('')
    expect(assigneeColorClass(null)).toBeNull()
  })

  // #137: jsdom은 CSS를 계산하지 않아 클래스 이름 검사만으로는 규칙이 지워지거나 주석에 묻혀도 통과했다.
  // 주석을 걷어 낸 CSS에 라벨·점 기본 규칙과 8색 클래스가 모두 남아 있는지 본다.
  // (Vitest는 CSS를 처리하지 않아 `?raw` import가 빈 문자열이므로 파일을 직접 읽는다)
  describe('AssigneeLabel.css (#137)', () => {
    const css = readFileSync(new URL('./AssigneeLabel.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    it('CSS 파일을 읽었다', () => expect(css.length).toBeGreaterThan(0))

    it('라벨 기본 규칙이 파스텔 배경·글자색 변수를 쓴다', () => {
      const label = css.match(/\.assignee-label\s*\{([^}]*)\}/)
      expect(label).not.toBeNull()
      expect(label[1]).toMatch(/background:\s*var\(--assignee-bg/)
      expect(label[1]).toMatch(/color:\s*var\(--assignee-fg/)
      expect(css).toMatch(/\.assignee-label__dot\s*\{[^}]*background:\s*var\(--assignee-fg/)
    })

    it.each([0, 1, 2, 3, 4, 5, 6, 7])('색 클래스 c%s가 주석 밖에 있다', (n) => {
      expect(css).toMatch(new RegExp(`\\.assignee-color--c${n}\\s*\\{[^}]*--assignee-bg:\\s*var\\(--ck-assignee-${n}-bg\\)`))
    })
  })
})
