import { beforeAll, describe, expect, it } from 'vitest'
import {
  buildIndex,
  highlightRange,
  keyboardToJamo,
  prefixDistance,
  searchModels,
  toChosung,
  toJamo,
  toKey,
  toLoose,
  toRoman,
  tokenize,
} from './vehicleModelSearch'
import type { SearchHit, VehicleModelData, VehicleModelIndex } from './vehicleModelSearch'
import rawData from './data/vehicle-models.json'

// 차종 추천 검색 (P1-보완 02-2 A, chagok-docs#317). 규칙 단위 시험 + 실제 생성 데이터로 요청 문서 06-3 예시 확인.
// 예시는 하드코딩하지 않은 일반 규칙(자모·초성·된소리·발음이 같은 모음·로마자·한영 자판·원천 별칭·제조사·연료)으로 통과해야 한다.

const DATA = rawData as unknown as VehicleModelData

describe('글자 규칙', () => {
  it('비교 키는 대소문자·공백·하이픈·괄호를 무시한다', () => {
    expect(toKey(' Mercedes-Benz  E 300 (4MATIC) ')).toBe('mercedesbenze3004matic')
    expect(toKey('2.5T-GDI')).toBe('2.5tgdi')
  })

  it('자모 분리: 음절·겹받침·입력 중 낱자를 기본 자모로', () => {
    expect(toJamo('쏘렌토')).toBe('ㅆㅗㄹㅔㄴㅌㅗ')
    expect(toJamo('ㅘ')).toBe('ㅗㅏ')
    expect(toJamo('닭')).toBe('ㄷㅏㄹㄱ')
  })

  it('느슨한 자모: 된소리=예사소리, ㅐ=ㅔ, ㅈ·ㅊ 뒤 이중모음=단모음', () => {
    expect(toLoose(toJamo('쏘렌토'))).toBe(toLoose(toJamo('소렌토')))
    expect(toLoose(toJamo('그랜져'))).toBe(toLoose(toJamo('그랜저')))
    expect(toLoose(toJamo('아반때'))).toBe(toLoose(toJamo('아반데')))
    // 거센소리는 그대로(ㅌ ≠ ㄷ) — 아반태는 오타 단계에서 찾는다
    expect(toLoose(toJamo('아반태'))).not.toBe(toLoose(toJamo('아반떼')))
  })

  it('초성: 한글 음절만 초성으로, 영문·숫자는 그대로', () => {
    expect(toChosung('쏘렌토(MQ4)')).toBe('ㅆㄹㅌmq4')
  })

  it('로마자(느슨): sorento ≈ 쏘렌토, avante ≈ 아반떼', () => {
    expect(toRoman('쏘렌토').startsWith(toRoman('소렌토'))).toBe(true)
    expect(toRoman('쏘렌토')).toBe('sorento')
    expect(toRoman('아반떼')).toBe('abante')
  })

  it('한영 자판: 영문 상태로 친 한글을 자모로, 모음이 없으면 바꾸지 않음', () => {
    expect(keyboardToJamo('thfpsxh')).toBe(toLoose(toJamo('소렌토')))
    expect(keyboardToJamo('bmw')).toBeNull()
    expect(keyboardToJamo('520d')).toBeNull()
  })

  it('앞부분 편집 거리: 한도를 넘으면 한도+1', () => {
    expect(prefixDistance('abc', 'abcdef', 1)).toBe(0)
    expect(prefixDistance('abx', 'abcdef', 1)).toBe(1)
    expect(prefixDistance('xyz', 'abcdef', 1)).toBe(2)
  })

  it('검색어는 50자·낱말 5개까지', () => {
    expect(tokenize('a b c d e f g')).toHaveLength(5)
    expect(tokenize('가'.repeat(80)).join('')).toHaveLength(50)
  })

  it('강조: 원본에서 대소문자·공백 무시로 찾은 구간', () => {
    expect(highlightRange('Mercedes-Benz E 300', 'e300')).toEqual([14, 19])
    expect(highlightRange('쏘렌토', '없음')).toBeNull()
  })
})

describe('실제 데이터 검색 (요청 문서 06-3 예시)', () => {
  let index: VehicleModelIndex
  beforeAll(() => {
    index = buildIndex(DATA)
  })
  const top = (q: string, n = 10): SearchHit[] => searchModels(index, q, n).hits
  const names = (q: string, n = 10) => top(q, n).map((h) => h.entry.name)

  it.each(['쏘렌토', '소렌토', '쏘렌', '소렌', 'ㅆㄹㅌ', 'ㅅㄹㅌ', 'sorento', 'Sorento', 'thfpsxh'])('「%s」 → 첫 결과가 쏘렌토', (q) => {
    expect(names(q)[0]).toContain('쏘렌토')
  })

  it('정확히 같은 이름이 맨 위(기본 모델 「쏘렌토」), 세부 모델은 그 아래 펼침으로', () => {
    const hits = top('쏘렌토')
    expect(hits[0].entry).toMatchObject({ type: 'group', name: '쏘렌토' })
    expect(hits[0].tier).toBe(0)
    expect(hits.filter((h) => h.entry.type === 'model' && h.entry.group === hits[0].entry.index)).toHaveLength(0)
  })

  it('모델 코드 「MQ4」 → 이름에 MQ4가 든 차', () => {
    const hits = names('MQ4')
    expect(hits.length).toBeGreaterThan(0)
    hits.forEach((n) => expect(toKey(n)).toContain('mq4'))
  })

  it('「기아 쏘렌토」 → 기아의 쏘렌토', () => {
    const hit = top('기아 쏘렌토')[0]
    expect(hit.entry.name).toContain('쏘렌토')
    expect(hit.entry.maker).toBe('기아')
  })

  it('「쏘렌토 디젤」 → 쏘렌토이면서 디젤(이름 또는 연료 경유)', () => {
    const hits = top('쏘렌토 디젤')
    expect(hits.length).toBeGreaterThan(0)
    hits.forEach((h) => {
      expect(h.entry.name).toContain('쏘렌토')
      expect(h.entry.name.includes('디젤') || h.entry.fuels.some((f) => f.includes('경유'))).toBe(true)
    })
  })

  it('「쏘렌토 25」 → 25(연식 표기 등)가 든 쏘렌토', () => {
    const hits = names('쏘렌토 25')
    expect(hits.length).toBeGreaterThan(0)
    hits.forEach((n) => expect(n).toMatch(/쏘렌토.*25/))
  })

  it.each([
    ['아반태', '아반떼'],
    ['ㅇㅂㄸ', '아반떼'],
    ['그랜져', '그랜저'],
    ['아이오닉5', '아이오닉'],
  ])('「%s」 → %s', (q, expected) => {
    expect(names(q).slice(0, 3).some((n) => n.includes(expected))).toBe(true)
  })

  it('「아이오닉5」는 「아이오닉 5」 기본 모델이 맨 위(공백 무시)', () => {
    expect(top('아이오닉5')[0].entry).toMatchObject({ type: 'group', name: '아이오닉 5' })
  })

  it('「벤츠 E300」 → 벤츠의 E 300 계열', () => {
    const hits = top('벤츠 E300')
    expect(hits.length).toBeGreaterThan(0)
    hits.forEach((h) => {
      // 제주 원천은 제조사 칸이 없어 이름에 「벤츠」가 든 차도 맞는 결과
      expect(h.entry.maker === '벤츠' || h.entry.name.includes('벤츠')).toBe(true)
      expect(toKey(h.entry.name)).toContain('e300')
    })
  })

  it('「비엠더블유」(위키데이터 제조사 별칭) → BMW 차', () => {
    const hits = top('비엠더블유')
    expect(hits.length).toBeGreaterThan(0)
    hits.forEach((h) => expect(h.entry.maker).toBe('BMW'))
  })

  it('「BMW 520d」 → 이름에 520d가 든 BMW', () => {
    const hits = top('BMW 520d')
    expect(hits.length).toBeGreaterThan(0)
    hits.forEach((h) => expect(toKey(h.entry.name)).toContain('520d'))
  })

  it('짧은 검색어에는 오타 보정을 하지 않는다(엉뚱한 결과 없음)', () => {
    expect(searchModels(index, 'zq').total).toBe(0)
    expect(searchModels(index, 'qqqqzzzz').total).toBe(0)
  })

  it('정확·앞부분 결과가 오타 결과보다 먼저', () => {
    const hits = top('레이', 20)
    expect(hits[0].entry.name).toBe('레이')
    const tiers = hits.map((h) => h.tier)
    expect([...tiers].sort((a, b) => a - b)).toEqual(tiers)
  })

  it('결과가 limit보다 많으면 total로 알려 주고 limit까지만', () => {
    const r = searchModels(index, '현대', 10)
    expect(r.hits).toHaveLength(10)
    expect(r.total).toBeGreaterThan(10)
  })
})

describe('데이터 파일 구조 (tools/vehicle-models/build.mjs 결과)', () => {
  it('출처 3곳과 이용조건·건수를 담는다', () => {
    expect(DATA.meta.sources.map((s) => s.id)).toEqual(['E', 'J', 'W'])
    DATA.meta.sources.forEach((s) => {
      expect(s.url).toMatch(/^https:\/\//)
      expect(s.license).toBeTruthy()
    })
  })

  it('모든 이름이 50자 이하(07 vehicle.model)이고 비어 있지 않다', () => {
    for (const m of DATA.models) {
      expect(m.n.length).toBeGreaterThan(0)
      expect(m.n.length).toBeLessThanOrEqual(DATA.meta.maxName)
    }
    for (const g of DATA.groups) expect(g.n.length).toBeLessThanOrEqual(DATA.meta.maxName)
  })

  it('같은 원본 이름이 두 번 나오지 않는다(+ 하나만 다른 4MATIC/4MATIC+ 같은 이름은 다른 사양이라 둘 다 둔다)', () => {
    const keys = DATA.models.map((m) => m.n)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('번호(제조사·기본 모델)가 범위 안이다', () => {
    for (const m of DATA.models) {
      if (m.m !== undefined) expect(DATA.makers[m.m]).toBeDefined()
      if (m.g !== undefined) expect(DATA.groups[m.g]).toBeDefined()
    }
  })

  it('차량번호처럼 보이는 글자(예: 12가3456)가 없다 — 개인정보·운영 데이터 미포함', () => {
    const plate = /\d{2,3}[가-힣]\s?\d{4}/
    for (const m of DATA.models) expect(plate.test(m.n)).toBe(false)
  })
})
