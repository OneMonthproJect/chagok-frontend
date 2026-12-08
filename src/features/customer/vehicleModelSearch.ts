// 차종 추천 검색 (P1-보완 02-2 A, chagok-docs#317). 화면 없이 시험하는 순수 함수 — 데이터는 tools/vehicle-models/build.mjs가 만든 JSON.
//
// 원칙
// - 검색은 너그럽게, 저장은 정확하게: 결과는 추천일 뿐이고 사람이 고른 이름(원천 이름 그대로)만 칸에 들어간다. 직접 입력은 늘 된다.
// - 차종 이름을 하드코딩하지 않는다. 한글 자모·초성·된소리·발음이 같은 모음·로마자·한영 자판 같은 일반 규칙과,
//   원천(위키데이터 별칭·제조사 이름)에 있는 이름만 쓴다. 예외: 연료 표기 동의어 표(FUEL_WORDS, 디젤=경유 등)는 고정 사전이다.
// - 순위(문서 07-1): 정확 → 앞부분 → 제조사+모델 → 부분·모델 코드 → 별칭·영문 → 초성 → 비슷한 초성·발음·자판 → 오타.
//   비싼 오타 계산은 앞 단계 결과가 모자랄 때만 한다.
// - 원천 글자는 신뢰하지 않는 입력: 화면은 React 글자 출력만 쓰고(HTML로 넣지 않음), 검색어는 50자·낱말 5개까지만 본다.

export interface VehicleModelData {
  meta: { version: string; maxName: number; sources: { id: string; name: string; url: string; license: string }[] }
  /** [표시 이름, 검색용 별칭[]?] */
  makers: [string, string[]?][]
  fuels: string[]
  kinds: string[]
  /** 기본 모델(위키데이터 한국어 이름이 있을 때만). c = 묶인 세부 모델 수, a = 검색용 별칭 */
  groups: { n: string; wd: string; c: number; m?: number; a?: string[] }[]
  /** 세부 모델(원천 이름 그대로). s = 원천 비트(1 에너지공단, 2 제주), g = 기본 모델 번호, f·k = 연료·차종 비트 */
  models: { n: string; s: number; m?: number; g?: number; f?: number; k?: number }[]
}

export type Tier = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7

export interface Entry {
  type: 'group' | 'model'
  /** groups 또는 models 안의 번호 */
  index: number
  name: string
  maker: string | null
  fuels: string[]
  kinds: string[]
  /** 기본 모델이면 묶인 세부 모델 수, 세부 모델이면 속한 기본 모델 번호 */
  count: number
  group: number | null
  // 검색용으로 미리 만든 값
  nameKey: string
  nameJamo: string
  nameLoose: string
  nameChosung: string
  chosungLoose: string
  nameRoman: string
  aliasKeys: string[]
  aliasLoose: string[]
  makerKeys: string[]
  attrKeys: string[]
}

export interface VehicleModelIndex {
  entries: Entry[]
  groups: Entry[]
  models: Entry[]
  /** 기본 모델 번호 → 묶인 세부 모델 */
  members: Map<number, Entry[]>
  meta: VehicleModelData['meta']
}

export interface SearchHit {
  entry: Entry
  tier: Tier
}

export const MAX_QUERY = 50
const MAX_TOKENS = 5

// ── 한글 자모 ──
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅗㅏ', 'ㅗㅐ', 'ㅗㅣ', 'ㅛ', 'ㅜ', 'ㅜㅓ', 'ㅜㅔ', 'ㅜㅣ', 'ㅠ', 'ㅡ', 'ㅡㅣ', 'ㅣ']
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']
/** 낱자 겹자모(입력 중인 ㅘ·ㄳ 등)를 기본 자모로 */
const COMPAT_SPLIT: Record<string, string> = {
  ㅘ: 'ㅗㅏ', ㅙ: 'ㅗㅐ', ㅚ: 'ㅗㅣ', ㅝ: 'ㅜㅓ', ㅞ: 'ㅜㅔ', ㅟ: 'ㅜㅣ', ㅢ: 'ㅡㅣ',
  ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ',
}
const isSyllable = (c: string) => c >= '가' && c <= '힣'
const isJamo = (c: string) => c >= 'ㄱ' && c <= 'ㅣ'
const isConsonant = (c: string) => c >= 'ㄱ' && c <= 'ㅎ'

/** 비교 키: NFC, 소문자, 공백·하이픈·괄호·밑줄·따옴표 등 기호 제거. 점은 남긴다(2.5 ≠ 25) */
export function toKey(s: string): string {
  return s.normalize('NFC').toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅣ.]/g, '')
}

/** 자모 나열(한글 음절은 초·중·종성으로, 겹자모는 기본 자모로). 영문·숫자는 그대로 */
export function toJamo(s: string): string {
  let out = ''
  for (const c of toKey(s)) {
    if (isSyllable(c)) {
      const code = c.charCodeAt(0) - 0xac00
      out += CHO[Math.floor(code / 588)] + JUNG[Math.floor((code % 588) / 28)] + JONG[code % 28]
    } else out += COMPAT_SPLIT[c] ?? c
  }
  return out
}

/** 초성만(한글 음절). 영문·숫자는 그대로 둬서 「ㄱㅇ K5」 같은 섞인 입력도 본다 */
export function toChosung(s: string): string {
  let out = ''
  for (const c of toKey(s)) {
    if (isSyllable(c)) out += CHO[Math.floor((c.charCodeAt(0) - 0xac00) / 588)]
    else if (!isJamo(c) || isConsonant(c)) out += c
  }
  return out
}

const FORTIS: Record<string, string> = { ㄲ: 'ㄱ', ㄸ: 'ㄷ', ㅃ: 'ㅂ', ㅆ: 'ㅅ', ㅉ: 'ㅈ' }
const PALATAL = new Set(['ㅈ', 'ㅊ']) // 뒤의 ㅕ·ㅑ·ㅛ·ㅠ·ㅖ가 소리 나지 않는 자리(져=저, 쳐=처)
const PALATAL_VOWEL: Record<string, string> = { ㅕ: 'ㅓ', ㅑ: 'ㅏ', ㅛ: 'ㅗ', ㅠ: 'ㅜ', ㅖ: 'ㅔ' }
const SAME_SOUND: Record<string, string> = { ㅐ: 'ㅔ', ㅒ: 'ㅖ' }

/** 느슨한 자모: 된소리→예사소리, ㅐ=ㅔ, ㅒ=ㅖ, ㅈ·ㅊ 뒤 이중모음=단모음 (소렌토=쏘렌토, 아반태=아반떼, 그랜져=그랜저) */
export function toLoose(jamo: string): string {
  let out = ''
  let prev = ''
  for (const ch of jamo) {
    let c = FORTIS[ch] ?? ch
    if (PALATAL.has(prev) && PALATAL_VOWEL[c]) c = PALATAL_VOWEL[c]
    c = SAME_SOUND[c] ?? c
    out += c
    prev = c
  }
  return out
}

// 로마자(국어의 로마자 표기법 기준, 소리 바뀜은 무시한 글자 단위). 영문 검색어를 한글 이름에 맞추는 데만 쓴다
const R_CHO = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h']
const R_JUNG = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i']
const R_JONG = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'p', 't', 't', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't']
/** 느슨한 로마자: 된소리 겹자음을 하나로, v=b·f=p·z=j·x=s, eo=o, eu=u, ae=e (sorento=ssorento, avante=abantte) */
export function looseLatin(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/v/g, 'b')
    .replace(/f/g, 'p')
    .replace(/z/g, 'j')
    .replace(/x/g, 's')
    .replace(/q/g, 'k')
    .replace(/c(?!h)/g, 'k')
    .replace(/eo/g, 'o')
    .replace(/eu/g, 'u')
    .replace(/ae/g, 'e')
    .replace(/(kk|tt|pp|ss|jj|ll|nn|mm|rr)/g, (m) => m[0])
    .replace(/l/g, 'r')
}
export function toRoman(s: string): string {
  let out = ''
  for (const c of toKey(s)) {
    if (isSyllable(c)) {
      const code = c.charCodeAt(0) - 0xac00
      out += R_CHO[Math.floor(code / 588)] + R_JUNG[Math.floor((code % 588) / 28)] + R_JONG[code % 28]
    } else if (!isJamo(c)) out += c
  }
  return looseLatin(out)
}

// 두벌식 자판: 한글을 영문 자판 상태로 친 글자(threnxh → ㅅㅗㄹㅔㄴㅌㅗ)
const QWERTY: Record<string, string> = {
  q: 'ㅂ', w: 'ㅈ', e: 'ㄷ', r: 'ㄱ', t: 'ㅅ', y: 'ㅛ', u: 'ㅕ', i: 'ㅑ', o: 'ㅐ', p: 'ㅔ',
  a: 'ㅁ', s: 'ㄴ', d: 'ㅇ', f: 'ㄹ', g: 'ㅎ', h: 'ㅗ', j: 'ㅓ', k: 'ㅏ', l: 'ㅣ',
  z: 'ㅋ', x: 'ㅌ', c: 'ㅊ', v: 'ㅍ', b: 'ㅠ', n: 'ㅜ', m: 'ㅡ',
  Q: 'ㅃ', W: 'ㅉ', E: 'ㄸ', R: 'ㄲ', T: 'ㅆ', O: 'ㅒ', P: 'ㅖ',
}
/** 영문 자판으로 친 한글이면 자모 나열, 아니면 null(숫자·기호가 섞이면 바꾸지 않음) */
export function keyboardToJamo(token: string): string | null {
  if (!/^[a-zA-Z]{2,}$/.test(token)) return null
  let out = ''
  for (const c of token) out += QWERTY[c] ?? QWERTY[c.toLowerCase()] ?? ''
  // 한글로 조합될 수 있는 자판 순서일 때만(자음으로 시작, 모음 앞에는 자음 또는 겹모음 짝) — bmw·kia 같은 영문은 바꾸지 않는다
  const vowel = (c: string) => c >= 'ㅏ' && c <= 'ㅣ'
  const PAIR = new Set(['ㅗㅏ', 'ㅗㅐ', 'ㅗㅣ', 'ㅜㅓ', 'ㅜㅔ', 'ㅜㅣ', 'ㅡㅣ'])
  if (!out || vowel(out[0]) || ![...out].some(vowel)) return null
  for (let i = 1; i < out.length; i++) {
    if (vowel(out[i]) && vowel(out[i - 1]) && !PAIR.has(out[i - 1] + out[i])) return null
  }
  return toLoose(out)
}

// 원천 연료 표기와 흔히 쓰는 말(같은 뜻): 디젤=경유, 가솔린=휘발유, LPG=엘피지, EV=전기, HEV=하이브리드
const FUEL_WORDS: Record<string, string[]> = {
  경유: ['디젤', 'diesel'],
  휘발유: ['가솔린', 'gasoline'],
  엘피지: ['lpg', 'lpi', '엘피지'],
  전기: ['ev', '전기차', 'electric'],
  하이브리드: ['hev', 'hybrid'],
  수소: ['fcev', '수소차'],
}
function fuelKeys(fuel: string): string[] {
  const keys = [toKey(fuel)]
  for (const [word, same] of Object.entries(FUEL_WORDS)) if (fuel.includes(word)) keys.push(toKey(word), ...same.map(toKey))
  return keys
}

const bits = <T,>(mask: number | undefined, list: T[]): T[] => (mask ? list.filter((_, i) => mask & (1 << i)) : [])

/** 데이터 → 검색 색인. 정규화는 여기서 한 번만 한다(검색마다 다시 하지 않음) */
export function buildIndex(data: VehicleModelData): VehicleModelIndex {
  const makerKeysOf = (m?: number) => {
    if (m === undefined || !data.makers[m]) return []
    const [name, aliases = []] = data.makers[m]
    return [...new Set([name, ...aliases].map(toKey).filter((k) => k.length >= 2))]
  }
  const base = (name: string) => {
    const jamo = toJamo(name)
    const chosung = toChosung(name)
    return { nameKey: toKey(name), nameJamo: jamo, nameLoose: toLoose(jamo), nameChosung: chosung, chosungLoose: toLoose(chosung), nameRoman: toRoman(name) }
  }
  const groups: Entry[] = data.groups.map((g, index) => {
    const aliases = (g.a ?? []).filter((a) => a.length <= 80)
    return {
      type: 'group',
      index,
      name: g.n,
      maker: g.m !== undefined ? (data.makers[g.m]?.[0] ?? null) : null,
      fuels: [],
      kinds: [],
      count: g.c,
      group: null,
      ...base(g.n),
      aliasKeys: aliases.map(toKey).filter(Boolean),
      aliasLoose: aliases.map((a) => toLoose(toJamo(a))).filter(Boolean),
      makerKeys: makerKeysOf(g.m),
      attrKeys: [],
    }
  })
  const models: Entry[] = data.models.map((m, index) => {
    const fuels = bits(m.f, data.fuels)
    const kinds = bits(m.k, data.kinds)
    const groupAliases = m.g !== undefined ? groups[m.g].aliasKeys : []
    return {
      type: 'model',
      index,
      name: m.n,
      maker: m.m !== undefined ? (data.makers[m.m]?.[0] ?? null) : (m.g !== undefined ? groups[m.g].maker : null),
      fuels,
      kinds,
      count: 0,
      group: m.g ?? null,
      ...base(m.n),
      // 세부 모델은 기본 모델의 별칭으로도 찾는다(sorento → 쏘렌토 세부 모델) — 별칭 단계 순위
      aliasKeys: groupAliases,
      aliasLoose: m.g !== undefined ? groups[m.g].aliasLoose : [],
      makerKeys: makerKeysOf(m.m ?? data.groups[m.g ?? -1]?.m),
      attrKeys: [...fuels.flatMap(fuelKeys), ...kinds.map(toKey)],
    }
  })
  const members = new Map<number, Entry[]>()
  for (const e of models) if (e.group !== null) members.set(e.group, [...(members.get(e.group) ?? []), e])
  return { entries: [...groups, ...models], groups, models, members, meta: data.meta }
}

/** 검색어 → 낱말(최대 5개, 전체 50자) */
export function tokenize(query: string): string[] {
  return query.slice(0, MAX_QUERY).split(/\s+/).map((t) => t.trim()).filter(Boolean).slice(0, MAX_TOKENS)
}

const onlyConsonants = (t: string) => t.length >= 2 && [...t].every(isConsonant)

/** 검색 낱말 하나를 검색마다 한 번만 정규화해 둔 것(항목마다 다시 만들지 않음) */
interface Token {
  k: string
  jamo: string
  loose: string
  latin: string | null
  consonants: string | null
  consonantsLoose: string | null
  keyboard: string | null
}

function prepareToken(token: string): Token | null {
  const k = toKey(token)
  if (!k) return null
  const jamo = toJamo(token)
  const consonants = onlyConsonants(k) ? k : null
  return {
    k,
    jamo,
    loose: toLoose(jamo),
    latin: /^[a-z0-9.]+$/.test(k) && k.length >= 3 && /[a-z]/.test(k) ? looseLatin(k) : null,
    consonants,
    consonantsLoose: consonants ? toLoose(consonants) : null,
    keyboard: keyboardToJamo(token),
  }
}

/** 낱말 하나가 항목에 맞는 가장 좋은 단계. 안 맞으면 null. typo=true면 오타 단계(7)까지 본다 */
function tokenTier(e: Entry, t: Token, typo: boolean): Tier | null {
  const { k, jamo, loose } = t
  if (e.nameKey === k) return 0
  if (e.nameKey.startsWith(k) || (jamo.length >= 2 && e.nameJamo.startsWith(jamo))) return 1
  if (e.makerKeys.some((mk) => mk === k || (k.length >= 2 && mk.startsWith(k)))) return 2
  if ((k.length >= 2 && e.nameKey.includes(k)) || (jamo.length >= 3 && e.nameJamo.includes(jamo))) return 3
  if (k.length >= 2 && e.attrKeys.some((a) => a === k || a.startsWith(k))) return 3
  if (e.aliasKeys.some((a) => a === k || (k.length >= 2 && a.startsWith(k)) || (k.length >= 3 && a.includes(k)))) return 4
  if (t.latin && e.nameRoman.startsWith(t.latin)) return 4
  if (t.consonants) {
    if (e.nameChosung.startsWith(t.consonants)) return 5
    if (t.consonantsLoose && e.chosungLoose.startsWith(t.consonantsLoose)) return 6
    return null
  }
  if (loose.length >= 2 && (e.nameLoose.startsWith(loose) || e.aliasLoose.some((a) => a.startsWith(loose)))) return 6
  if (loose.length >= 4 && e.nameLoose.includes(loose)) return 6
  const kb = t.keyboard
  if (kb && kb.length >= 3 && (e.nameLoose.startsWith(kb) || e.aliasLoose.some((a) => a.startsWith(kb)))) return 6
  if (typo && loose.length >= 5) {
    const limit = loose.length >= 10 ? 2 : 1
    if (prefixDistance(loose, e.nameLoose, limit) <= limit) return 7
    if (e.aliasLoose.some((a) => prefixDistance(loose, a, limit) <= limit)) return 7
  }
  return null
}

/** 검색어 a와 b의 앞부분 사이 편집 거리의 최솟값(Levenshtein, 한도를 넘으면 일찍 멈춤) */
export function prefixDistance(a: string, b: string, limit: number): number {
  const n = a.length
  const m = Math.min(b.length, n + limit)
  let prev = Array.from({ length: m + 1 }, (_, j) => j)
  for (let i = 1; i <= n; i++) {
    const cur = [i]
    let rowMin = i
    for (let j = 1; j <= m; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      cur.push(v)
      if (v < rowMin) rowMin = v
    }
    if (rowMin > limit) return limit + 1
    prev = cur
  }
  return Math.min(...prev.slice(Math.max(0, n - limit)))
}

/** 모든 낱말이 맞아야 결과. 항목의 단계 = 낱말 단계 중 가장 나쁜 것 */
function entryTier(e: Entry, tokens: Token[], typo: boolean): Tier | null {
  let worst: Tier = 0
  for (const t of tokens) {
    const tier = tokenTier(e, t, typo)
    if (tier === null) return null
    if (tier > worst) worst = tier
  }
  return worst
}

function compareHits(a: SearchHit, b: SearchHit): number {
  if (a.tier !== b.tier) return a.tier - b.tier
  // 같은 단계에서는 세부 모델이 묶인 기본 모델 → 세부 모델 → 세부 모델이 없는 기본 모델(위키데이터에만 있는 차종)
  const rank = (e: Entry) => (e.type === 'group' ? (e.count > 0 ? 0 : 2) : 1)
  if (rank(a.entry) !== rank(b.entry)) return rank(a.entry) - rank(b.entry)
  // 같은 단계의 기본 모델끼리는 원천에 세부 모델이 많은 쪽 먼저(현행 차종일 가능성 — 원천에 있는 값, 판매량 아님)
  if (a.entry.type === 'group' && a.entry.count !== b.entry.count) return b.entry.count - a.entry.count
  if (a.entry.name.length !== b.entry.name.length) return a.entry.name.length - b.entry.name.length
  return a.entry.name.localeCompare(b.entry.name, 'ko')
}

/**
 * 검색. 앞 단계(0~6)로 limit만큼 모이지 않으면 오타 단계(7)를 더 본다. 결과는 단계·기본 모델 먼저·짧은 이름 순.
 * limit은 화면이 [더 보기]로 늘린다(전체를 한 번에 그리지 않음).
 */
export function searchModels(index: VehicleModelIndex, query: string, limit = 10): { hits: SearchHit[]; total: number } {
  const prepared = tokenize(query).map(prepareToken)
  if (prepared.length === 0 || prepared.some((t) => t === null)) return { hits: [], total: 0 }
  const tokens = prepared as Token[]
  let hits: SearchHit[] = []
  for (const entry of index.entries) {
    const tier = entryTier(entry, tokens, false)
    if (tier !== null) hits.push({ entry, tier })
  }
  if (hits.length < limit) {
    const found = new Set(hits.map((h) => h.entry))
    for (const entry of index.entries) {
      if (found.has(entry)) continue
      const tier = entryTier(entry, tokens, true)
      if (tier === 7) hits.push({ entry, tier })
    }
  }
  hits.sort(compareHits)
  // 결과에 나온 기본 모델의 세부 모델은 그 기본 모델 아래 펼침으로 보이므로 목록에서는 뺀다
  const shownGroups = new Set(hits.filter((h) => h.entry.type === 'group').map((h) => h.entry.index))
  hits = hits.filter((h) => !(h.entry.type === 'model' && h.entry.group !== null && shownGroups.has(h.entry.group)))
  return { hits: hits.slice(0, limit), total: hits.length }
}

/** 화면 강조: 원본 이름에서 검색 낱말이 그대로(대소문자·공백 무시) 나오는 첫 구간. 없으면 null */
export function highlightRange(name: string, query: string): [number, number] | null {
  for (const token of tokenize(query)) {
    const k = toKey(token)
    if (!k) continue
    // 원본 글자를 하나씩 지나며 비교 키 위치를 원본 위치로 되돌린다
    const map: number[] = []
    let flat = ''
    for (let i = 0; i < name.length; i++) {
      const c = toKey(name[i])
      if (c) {
        flat += c
        map.push(i)
      }
    }
    const at = flat.indexOf(k)
    if (at >= 0) return [map[at], map[at + k.length - 1] + 1]
  }
  return null
}
