import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// chagok-frontend#133 R5: theme.css 토큰과 값이 같은 색을 컴포넌트 CSS에 직접 쓰지 않는다(토큰을 쓴다).
// theme.css 머리 주석대로 토큰에 없는 보조값(반투명·그림자·프로토타입 색)은 각 CSS에 둘 수 있으므로 검사하지 않는다.
// var(--x, #fff)의 기본값은 이미 토큰을 쓰는 것이라 검사하지 않는다.
// Vitest는 CSS를 처리하지 않아 `?raw`가 빈 문자열이므로 node:fs로 직접 읽는다.

const SRC = fileURLToPath(new URL('../../', import.meta.url))
const THEME = 'shared/ui/theme.css'

// 2차로 미룬 곳: 열린 PR과 같은 파일이라 그 PR 머지 뒤 정리한다(#133 R5 2차). 정리하면 여기서 지운다.
const PENDING = {
  'features/auth/components/LoginForm.css': 1, // #164(관리자 로그인)와 같은 파일
}

const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g

/** #fff·rgb(…)를 #rrggbb로 맞춘다. 알파가 있는 값은 그대로(토큰 값과 같지 않음) */
function normalize(value) {
  const v = value.toLowerCase().replace(/\s+/g, '')
  const short = v.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/)
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`
  const rgb = v.match(/^rgb\((\d+),(\d+),(\d+)\)$/)
  if (rgb) return `#${rgb.slice(1).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`
  return v
}

/** theme.css에서 색 값을 직접 가진 토큰: 값 → 토큰 이름들 */
function themeColors(css) {
  const map = new Map()
  for (const m of css.matchAll(/(--ck-[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*;/g)) {
    const key = normalize(m[2])
    map.set(key, [...(map.get(key) ?? []), m[1]])
  }
  return map
}

/** 한 CSS에서 토큰 값과 같은 색을 직접 쓴 곳 */
function literalTokenColors(css, tokens) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/var\(\s*--[\w-]+\s*,\s*[^)]*\)/g, '')
  const found = []
  for (const m of text.matchAll(COLOR)) {
    const names = tokens.get(normalize(m[0]))
    if (names) found.push(`${m[0]} → ${names.join(' | ')}`)
  }
  return found
}

function cssFiles() {
  return readdirSync(SRC, { recursive: true })
    .filter((f) => String(f).endsWith('.css'))
    .map((f) => ({ abs: join(SRC, f), rel: relative(SRC, join(SRC, f)).replace(/\\/g, '/') }))
}

describe('토큰 값과 같은 색은 토큰으로 (#133 R5)', () => {
  const tokens = themeColors(readFileSync(join(SRC, THEME), 'utf8'))
  const files = cssFiles().filter((f) => f.rel !== THEME)

  it('검사할 토큰·CSS가 있다 (빈 목록으로 통과하지 않게)', () => {
    expect(tokens.size).toBeGreaterThan(20)
    expect(tokens.get('#ffffff')).toContain('--ck-text-inverse')
    expect(files.length).toBeGreaterThan(10)
  })

  it('src 아래 CSS가 토큰 값과 같은 색을 직접 쓰지 않는다 (2차로 미룬 곳은 개수만큼)', () => {
    const violations = []
    for (const f of files) {
      const found = literalTokenColors(readFileSync(f.abs, 'utf8'), tokens)
      if (found.length !== (PENDING[f.rel] ?? 0)) violations.push(`${f.rel}: ${found.length}곳 ${found.join(', ')}`)
    }
    expect(violations).toEqual([])
  })

  it('검사기 자체: 토큰 값은 잡고, 토큰·기본값·주석·토큰에 없는 값은 통과', () => {
    const t = themeColors(':root { --ck-text-inverse: #ffffff; --ck-brand: #152e8b; }')
    expect(literalTokenColors('.a { color: #fff; }', t)).toEqual(['#fff → --ck-text-inverse'])
    expect(literalTokenColors('.a { background: rgb(21, 46, 139); }', t)).toEqual(['rgb(21, 46, 139) → --ck-brand'])
    expect(literalTokenColors('.a { color: var(--ck-text-inverse, #fff); } /* #fff */', t)).toEqual([])
    expect(literalTokenColors('.a { color: #ffffffe6; box-shadow: 0 1px 3px #0000002e; }', t)).toEqual([])
  })
})
