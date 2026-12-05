#!/usr/bin/env node
// 차종 추천 데이터 생성 (P1-보완 02-2 A, chagok-docs#317). 원천 파일 → 정리 → 중복 제거 → 기본 모델 묶음·별칭 → 검색용 JSON.
// 원천 파일은 레포에 넣지 않는다(.gitignore). 받는 곳·이용조건·갱신 방법은 같은 폴더 README.md.
//
// 사용:
//   node tools/vehicle-models/build.mjs \
//     --energy "<한국에너지공단_자동차 표시연비 정보_YYYYMMDD.csv>" \
//     --jeju "<제주특별자치도_차량별자동차등록대수정보_YYYYMMDD.csv>" \
//     --wikidata-models <wikidata-models.json> --wikidata-makers <wikidata-makers.json> \
//     --wikidata-fetched-at 2026-12-03T01:20Z \
//     [--out src/features/customer/data/vehicle-models.json] [--force]
//
// 원칙: 원본 이름은 공백만 정리하고 바꾸지 않는다. 원천에 없는 연식·연료·연비·기본 모델명을 만들지 않는다.
// 기본 모델명은 위키데이터(CC0)의 한국어 이름·별칭이 있을 때만 쓰고, 세부 모델은 그 이름과 앞부분이 맞을 때만 묶는다.
// 원천은 신뢰하지 않는 입력으로 다룬다: 글자만 읽고, 길이를 제한하고, 실행하지 않는다.

import fs from 'node:fs'
import path from 'node:path'

const MAX_NAME = 50 // 07 3.5 vehicle.model VARCHAR(50), D-58 1~50자 — 넘는 이름은 고를 수 없어 뺀다(자르지 않음)

// ── 인자 ──
const args = {}
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i]
  if (!a.startsWith('--')) continue
  const key = a.slice(2)
  const next = process.argv[i + 1]
  if (next === undefined || next.startsWith('--')) args[key] = true
  else {
    args[key] = next
    i++
  }
}
for (const need of ['energy', 'jeju', 'wikidata-models', 'wikidata-makers', 'wikidata-fetched-at']) {
  if (!args[need]) fail(`--${need} 가 필요합니다`)
}
const OUT = args.out ?? 'src/features/customer/data/vehicle-models.json'

function fail(message) {
  console.error(`[vehicle-models] ${message}`)
  process.exit(1)
}

// ── 글자 다루기 ──
function decode(file) {
  const buf = fs.readFileSync(file)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, '')
  } catch {
    return new TextDecoder('euc-kr').decode(buf)
  }
}

function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.length > 1 || (r[0] ?? '') !== '')
}

/** 표시용 정리: 제어 문자 제거, 연속 공백 하나로, 앞뒤 공백 제거(원본 글자는 바꾸지 않음) */
const tidy = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().normalize('NFC')
/** 비교용 키: 대소문자·공백·하이픈·괄호·밑줄·가운뎃점 무시. 점은 남긴다(2.5톤 ≠ 25톤 — 다른 이름이 하나로 합쳐지지 않게) */
const key = (s) => tidy(s).toLowerCase().replace(/[\s\-_·()[\]/]/g, '')
const hasHangul = (s) => /[가-힣]/.test(s)

function columns(header, names, file) {
  const idx = Object.fromEntries(names.map((n) => [n, header.indexOf(n)]))
  for (const [n, i] of Object.entries(idx)) if (i < 0) fail(`${path.basename(file)} 에 「${n}」 열이 없습니다 (열: ${header.join('|')})`)
  return idx
}

// ── 위키데이터 ──
const wd = (file) => JSON.parse(fs.readFileSync(file, 'utf8')).results.bindings
const val = (b, k) => tidy(b[k]?.value ?? '')
const split = (s) => (s ? s.split('|').map(tidy).filter(Boolean) : [])
const qid = (uri) => uri.slice(uri.lastIndexOf('/') + 1)

const wdMakers = new Map() // qid → { ko, aliases[] }
for (const b of wd(args['wikidata-makers'])) {
  const id = qid(b.maker.value)
  const ko = val(b, 'koLabel')
  wdMakers.set(id, {
    ko: ko || split(val(b, 'koAlts'))[0] || '',
    aliases: [ko, ...split(val(b, 'koAlts')), val(b, 'enLabel'), ...split(val(b, 'enAlts'))].filter(Boolean),
  })
}

// 같은 항목이 제조사마다 한 줄씩 나오므로 항목 단위로 모은다
const wdModels = new Map() // qid → { ko, koAlts[], en[], makers:Set }
for (const b of wd(args['wikidata-models'])) {
  const id = qid(b.item.value)
  const m = wdModels.get(id) ?? { ko: val(b, 'koLabel'), koAlts: new Set(), en: new Set(), makers: new Set() }
  split(val(b, 'koAlts')).forEach((x) => m.koAlts.add(x))
  ;[val(b, 'enLabel'), ...split(val(b, 'enAlts'))].filter(Boolean).forEach((x) => m.en.add(x))
  m.makers.add(qid(b.maker.value))
  wdModels.set(id, m)
}

// ── 제조사 ──
const makerNames = [] // 표시 이름
const makerAliases = [] // 검색용 별칭(표시 이름 포함)
const makerIndex = new Map() // 표시 이름 → 번호
const CORP = /\(주\)|주식회사|유한회사|㈜/g
function makerOf(raw) {
  const display = tidy(tidy(raw).replace(CORP, ''))
  if (!display) return -1
  if (makerIndex.has(display)) return makerIndex.get(display)
  // 위키데이터 제조사의 한국어 이름·별칭과 비교 키가 똑같을 때만 그 별칭을 붙인다(포함 관계로 추측하지 않음)
  const k = key(display)
  const aliases = new Set([display, tidy(raw)])
  const wdIds = []
  for (const [id, m] of wdMakers) {
    if (m.aliases.some((a) => key(a) === k)) {
      wdIds.push(id)
      m.aliases.forEach((a) => aliases.add(a))
    }
  }
  const i = makerNames.length
  makerNames.push(display)
  makerAliases.push({ aliases: [...aliases], wdIds })
  makerIndex.set(display, i)
  return i
}

// ── 기본 모델(위키데이터 한국어 이름이 있을 때만) ──
const groups = [] // { n, wd, makerWd:Set, aliases:Set, k }
for (const [id, m] of wdModels) {
  const names = [m.ko, ...m.koAlts].filter(Boolean)
  if (names.length === 0) continue
  // 한글 제조사 이름이 앞에 붙은 한국어 이름은 그 접두어를 뺀 것을 표시 이름으로(예: 기아 쏘렌토 → 쏘렌토). 라틴 제조사는 그대로(BMW 5 시리즈)
  const makerPrefixes = [...m.makers].flatMap((mid) => wdMakers.get(mid)?.aliases ?? []).filter(hasHangul)
  const stripped = (n) => {
    for (const p of makerPrefixes) if (n.startsWith(p + ' ') && n.length > p.length + 1) return n.slice(p.length + 1)
    return n
  }
  const display = tidy(stripped(m.ko || names[0]))
  if (!display || display.length > MAX_NAME) continue
  const aliases = new Set([...names, ...names.map(stripped), ...m.en])
  groups.push({ n: display, wd: id, makerWd: m.makers, aliases, k: key(display) })
}
// 같은 표시 이름이 여러 항목에서 나오면(세대별 항목 등) 하나로 합친다
const groupByKey = new Map()
for (const g of groups) {
  const prev = groupByKey.get(g.k)
  if (prev) {
    g.aliases.forEach((a) => prev.aliases.add(a))
    g.makerWd.forEach((x) => prev.makerWd.add(x))
    prev.wd += `,${g.wd}`
  } else groupByKey.set(g.k, g)
}
const groupList = [...groupByKey.values()]
// 그룹 접두어 후보: 그룹 표시 이름 + 한국어 별칭의 비교 키(라틴 별칭은 세부 모델 묶음에 쓰지 않음)
const prefixes = [] // { k, gi }
groupList.forEach((g, gi) => {
  for (const a of g.aliases) if (hasHangul(a) || a === g.n) prefixes.push({ k: key(a), gi })
})
prefixes.sort((a, b) => b.k.length - a.k.length) // 가장 긴 접두어 먼저(아이오닉 5 > 아이오닉)

/** 세부 모델 이름이 기본 모델 이름으로 시작하고 바로 뒤가 경계(끝·괄호·공백·숫자 아닌 글자 경계)이면 그 기본 모델. 제조사를 알면 같아야 함 */
function groupOf(name, makerI) {
  const k = key(name)
  const raw = tidy(name).toLowerCase()
  for (const p of prefixes) {
    if (p.k.length < 2 || !k.startsWith(p.k)) continue
    const g = groupList[p.gi]
    // 경계: 원본 글자에서 접두어 다음 글자가 한글·영문자로 이어지면(예: 레이 → 레이스) 같은 차가 아니다
    const consumed = consume(raw, p.k)
    const nextChar = raw[consumed] ?? ''
    if (/[가-힣a-z]/.test(nextChar)) continue
    if (makerI >= 0) {
      const wdIds = makerAliases[makerI].wdIds
      if (wdIds.length > 0 && ![...g.makerWd].some((x) => wdIds.includes(x))) continue
    } else if (g.makerWd.size > 1 && ambiguousKey(p.k)) continue
    return p.gi
  }
  return -1
}
/** 비교 키 기준 길이만큼 원본 글자를 지나간 위치 */
function consume(raw, k) {
  let n = 0
  let i = 0
  while (i < raw.length && n < k.length) {
    if (key(raw[i]) !== '') n++
    i++
  }
  return i
}
const keyOwners = new Map()
for (const p of prefixes) keyOwners.set(p.k, (keyOwners.get(p.k) ?? new Set()).add(p.gi))
const ambiguousKey = (k) => (keyOwners.get(k)?.size ?? 0) > 1

// ── 연료 ──
const fuels = []
const fuelOf = (raw) => {
  const f = tidy(raw)
  if (!f) return 0
  let i = fuels.indexOf(f)
  if (i < 0) {
    if (fuels.length >= 30) return 0
    fuels.push(f)
    i = fuels.length - 1
  }
  return 1 << i
}

// ── 세부 모델 ──
const SRC = { E: 1, J: 2 }
const models = new Map() // 비교 키 → { n, m, s, f, kind:Set }
const stats = { energy: { rows: 0, tooLong: 0, empty: 0 }, jeju: { rows: 0, tooLong: 0, empty: 0, distinct: 0 } }

function add(name, makerI, src, fuelMask, kind, stat) {
  const n = tidy(name)
  if (!n) return stat.empty++
  if (n.length > MAX_NAME) return stat.tooLong++
  const k = key(n)
  const prev = models.get(k)
  if (prev) {
    prev.s |= src
    prev.f |= fuelMask
    if (prev.m < 0 && makerI >= 0) prev.m = makerI
    if (kind) prev.kind.add(kind)
  } else models.set(k, { n, m: makerI, s: src, f: fuelMask, kind: new Set(kind ? [kind] : []) })
}

{
  const rows = parseCsv(decode(args.energy))
  const header = rows.shift().map(tidy)
  const c = columns(header, ['모델명', '제조(수입사)', '차종'], args.energy)
  for (const r of rows) {
    stats.energy.rows++
    add(r[c['모델명']], makerOf(r[c['제조(수입사)']]), SRC.E, 0, tidy(r[c['차종']]), stats.energy)
  }
}
{
  // 42만 줄: 차명·연료·차종종별만 읽고 서로 다른 차명만 남긴다(등록 기록 자체는 쓰지 않음)
  const rows = parseCsv(decode(args.jeju))
  const header = rows.shift().map(tidy)
  const c = columns(header, ['차명', '연료', '차종종별'], args.jeju)
  const seen = new Set()
  for (const r of rows) {
    stats.jeju.rows++
    const n = tidy(r[c['차명']])
    seen.add(n)
    add(n, -1, SRC.J, fuelOf(r[c['연료']]), tidy(r[c['차종종별']]), stats.jeju)
  }
  stats.jeju.distinct = seen.size
}

// ── 묶기·출력 ──
const kinds = []
// 두 원천의 차종 분류 표기만 맞춘다(에너지공단 「승용차」 = 제주 「승용」). 그 밖의 값은 원천 그대로
const KIND_SAME = { 승용차: '승용', 승합차: '승합', 화물차: '화물', 특수차: '특수' }
const kindOf = (set) => {
  let mask = 0
  for (const raw of set) {
    const k = KIND_SAME[raw] ?? raw
    let i = kinds.indexOf(k)
    if (i < 0) {
      kinds.push(k)
      i = kinds.length - 1
    }
    mask |= 1 << i
  }
  return mask
}
const out = []
const groupCount = new Array(groupList.length).fill(0)
for (const m of models.values()) {
  const g = groupOf(m.n, m.m)
  if (g >= 0) groupCount[g]++
  const e = { n: m.n, s: m.s }
  if (m.m >= 0) e.m = m.m
  if (g >= 0) e.g = g
  if (m.f) e.f = m.f
  const km = kindOf(m.kind)
  if (km) e.k = km
  out.push(e)
}
out.sort((a, b) => a.n.localeCompare(b.n, 'ko'))
// 세부 모델이 하나도 안 묶인 기본 모델도 남긴다(구형·단종 차종의 기본 이름이 될 수 있음)
const groupsOut = groupList.map((g, i) => {
  const makerWd = [...g.makerWd]
  const mi = makerAliases.findIndex((m) => m.wdIds.some((x) => makerWd.includes(x)))
  const aliases = [...g.aliases].filter((a) => key(a) !== g.k && a.length <= 80)
  const o = { n: g.n, wd: g.wd, c: groupCount[i] }
  if (mi >= 0) o.m = mi
  if (aliases.length) o.a = aliases
  return o
})

const meta = {
  version: new Date().toISOString().slice(0, 10),
  generatedAt: new Date().toISOString(),
  maxName: MAX_NAME,
  sources: [
    { id: 'E', name: '한국에너지공단_자동차 표시연비 정보', url: 'https://www.data.go.kr/data/15083023/fileData.do', license: '이용허락범위 제한 없음', file: path.basename(args.energy), rows: stats.energy.rows, excludedTooLong: stats.energy.tooLong },
    { id: 'J', name: '제주특별자치도_차량별자동차등록대수정보', url: 'https://www.data.go.kr/data/15128417/fileData.do', license: '이용허락범위 제한 없음', file: path.basename(args.jeju), rows: stats.jeju.rows, distinctNames: stats.jeju.distinct, excludedTooLong: stats.jeju.tooLong, note: '서로 다른 차명·연료·차종종별만 사용, 등록 기록은 쓰지 않음' },
    { id: 'W', name: 'Wikidata 자동차 모델(automobile model, Q3231690)의 한국어·영어 이름과 별칭', url: 'https://www.wikidata.org', license: 'CC0 1.0', fetchedAt: args['wikidata-fetched-at'], items: wdModels.size, makers: wdMakers.size },
  ],
  counts: { models: out.length, groups: groupsOut.length, groupedModels: out.filter((x) => x.g !== undefined).length, makers: makerNames.length },
}

// ── 갱신 안전장치: 이전 파일보다 크게 줄면 멈춘다 ──
if (fs.existsSync(OUT) && !args.force) {
  let before = 0
  try {
    before = JSON.parse(fs.readFileSync(OUT, 'utf8')).meta?.counts?.models ?? 0
  } catch {
    console.warn('[vehicle-models] 이전 파일을 읽지 못해 비교를 건너뜁니다')
  }
  if (before && out.length < before * 0.8) fail(`세부 모델 수가 ${before} → ${out.length}로 20% 넘게 줄었습니다. 원천을 확인하고 --force로 다시 실행하세요`)
}

const data = {
  meta,
  makers: makerNames.map((n, i) => {
    const extra = makerAliases[i].aliases.filter((a) => a !== n && a.length <= 80)
    return extra.length ? [n, extra] : [n]
  }),
  fuels,
  kinds,
  groups: groupsOut,
  models: out,
}
fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify(data))
console.log(JSON.stringify({ out: OUT, bytes: fs.statSync(OUT).size, ...meta.counts, energy: stats.energy, jeju: stats.jeju }, null, 2))
