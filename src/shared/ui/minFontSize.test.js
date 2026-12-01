import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// chagok-frontend#133 R4: 최소 글자 12px (design/references/DESIGN_PROGRESS.md 「최소 글자 크기 12px」, B02).
// src 아래 모든 CSS의 font-size·글자 크기 토큰(--ck-fs-*)·var() 기본값이 12px 이상인지 본다.
// Vitest는 CSS를 처리하지 않아 `?raw`가 빈 문자열이므로 node:fs로 직접 읽는다.

const SRC = fileURLToPath(new URL('../../', import.meta.url))
const MIN_PX = 12

function cssFiles() {
  return readdirSync(SRC, { recursive: true })
    .filter((f) => String(f).endsWith('.css'))
    .map((f) => join(SRC, f))
}

/** 「12px」·「0.75rem」 같은 값을 px로. 알 수 없는 단위(%, calc 등)는 null */
function toPx(value) {
  const m = value.trim().match(/^(\d*\.?\d+)(px|rem|em)$/)
  if (!m) return null
  const n = Number(m[1])
  return m[2] === 'px' ? n : n * 16
}

/** 한 CSS 파일에서 12px보다 작은 글자 크기를 찾는다 */
function smallFontSizes(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const found = []
  // font-size: 11px / font-size: var(--ck-fs-x, 11px)
  for (const m of text.matchAll(/font-size\s*:\s*([^;}]+)/g)) {
    const value = m[1].trim()
    const fallback = value.match(/var\(\s*--[\w-]+\s*,\s*([^)]+)\)/)
    const px = toPx(fallback ? fallback[1] : value)
    if (px !== null && px < MIN_PX) found.push(`font-size: ${value}`)
  }
  // 글자 크기 토큰 정의 --ck-fs-*: 11px
  for (const m of text.matchAll(/(--ck-fs-[\w-]+)\s*:\s*([^;}]+)/g)) {
    const px = toPx(m[2])
    if (px !== null && px < MIN_PX) found.push(`${m[1]}: ${m[2].trim()}`)
  }
  return found
}

describe('최소 글자 12px (#133 R4)', () => {
  const files = cssFiles()

  it('검사할 CSS가 있다 (빈 목록으로 통과하지 않게)', () => {
    expect(files.length).toBeGreaterThan(10)
    const total = files.map((f) => readFileSync(f, 'utf8')).join('\n')
    expect(total.match(/font-size\s*:/g)?.length ?? 0).toBeGreaterThan(20)
  })

  it('src 아래 CSS에 12px보다 작은 font-size·토큰·기본값이 없다', () => {
    const violations = files.flatMap((f) =>
      smallFontSizes(readFileSync(f, 'utf8')).map((v) => `${relative(SRC, f)}: ${v}`),
    )
    expect(violations).toEqual([])
  })

  it('검사기 자체: 작은 값은 잡고, 12px·토큰·주석은 통과', () => {
    expect(smallFontSizes('.a { font-size: 11px; }')).toEqual(['font-size: 11px'])
    expect(smallFontSizes('.a { font-size: 0.7rem; }')).toEqual(['font-size: 0.7rem'])
    expect(smallFontSizes('.a { font-size: var(--ck-fs-x, 10px); }')).toEqual(['font-size: var(--ck-fs-x, 10px)'])
    expect(smallFontSizes(':root { --ck-fs-tiny: 9px; }')).toEqual(['--ck-fs-tiny: 9px'])
    expect(smallFontSizes('.a { font-size: 12px; } .b { font-size: var(--ck-fs-caption); } /* font-size: 8px */')).toEqual([])
  })
})
