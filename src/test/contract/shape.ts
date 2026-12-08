// 계약 시험(#290)용 모양 비교. 값이 아니라 필드 이름과 타입만 본다.
// - 객체는 키 집합을 재귀로 비교한다. 08에 있고 Mock에 없으면 missing, Mock에만 있으면 extra(더 깊이 들어가지 않음).
// - 배열은 08 예시의 첫 항목을 기준으로 Mock의 모든 항목을 비교한다(둘 중 하나가 비어 있으면 건너뜀).
// - null은 어느 쪽이든 「nullable」로 보고 타입을 비교하지 않는다(08 예시·Mock 모두 null 가능 필드에 null을 자주 둠).
// LIMIT: 한쪽이 null이면 그 아래 키는 비교하지 못한다(예: 17 Mock의 itemStatuses[].baseRecord는 늘 null).

export type ShapeDiff = { path: string; kind: 'missing' | 'extra' | 'type'; detail?: string }

function typeOf(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

export function diffShape(expected: unknown, actual: unknown, path = ''): ShapeDiff[] {
  const te = typeOf(expected)
  const ta = typeOf(actual)
  if (te === 'null' || ta === 'null') return []
  if (te !== ta) return [{ path, kind: 'type', detail: `08 ${te} / Mock ${ta}` }]
  if (te === 'array') {
    const [first] = expected as unknown[]
    if (first === undefined) return []
    return (actual as unknown[]).flatMap((item) => diffShape(first, item, `${path}[]`))
  }
  if (te !== 'object') return []
  const e = expected as Record<string, unknown>
  const a = actual as Record<string, unknown>
  const at = (key: string) => (path ? `${path}.${key}` : key)
  const diffs: ShapeDiff[] = []
  for (const key of Object.keys(e)) {
    if (!(key in a)) diffs.push({ path: at(key), kind: 'missing' })
    else diffs.push(...diffShape(e[key], a[key], at(key)))
  }
  for (const key of Object.keys(a)) {
    if (!(key in e)) diffs.push({ path: at(key), kind: 'extra' })
  }
  return diffs
}

/** 같은 경로·종류가 배열 항목마다 반복되므로 한 번씩만 남기고 정렬한다 */
export function uniqueDiffs(diffs: ShapeDiff[]): ShapeDiff[] {
  const seen = new Map<string, ShapeDiff>()
  for (const d of diffs) seen.set(`${d.kind} ${d.path} ${d.detail ?? ''}`, d)
  return [...seen.values()].sort((x, y) => x.path.localeCompare(y.path) || x.kind.localeCompare(y.kind))
}
