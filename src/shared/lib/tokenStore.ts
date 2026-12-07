// 로그인 토큰을 두는 유일한 곳. 화면·client는 이 함수들만 쓴다.
// 저장 위치는 localStorage로 확정(D-68, chagok-docs#79): 새로 고침·다른 탭에서도 로그인이 유지된다. 바꿀 때는 이 파일 안에서만.
// 로그아웃은 화면에서 토큰을 지우는 것뿐이다 (05 POL-12, 서버 강제 로그아웃은 P2).

const KEY = 'chagok.accessToken'
// (P1) 토큰이 어느 로그인(01 사장·정비사 / 02 서비스 관리자)에서 왔는지 (chagok-frontend#128 31-b). 토큰 내용은 풀지 않는다.
// 화면 이동(관리자 → S-10, 사장·정비사 → 업무 화면)에만 쓴다. 막는 것은 서버다(06 2.1, 08 0.1 공통 오류·X18).
// LIMIT: 사용자가 저장소 값을 직접 바꾸면 맞지 않는 화면으로 갈 수 있지만, 그 화면의 API가 403 FORBIDDEN이라 데이터는 보이지 않는다
const KIND_KEY = 'chagok.accountKind'

/** staff: 01 로그인(사장·정비사) · admin: 02 로그인(서비스 관리자) */
export type AccountKind = 'staff' | 'admin'

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null // 저장소를 막아 둔 브라우저: 로그인 상태를 유지하지 못할 뿐 앱은 동작한다
  }
}

export function getToken(): string | null {
  return storage()?.getItem(KEY) ?? null
}

/** 계정 종류를 먼저 쓰고 토큰을 나중에 쓴다 — 다른 탭은 토큰 키의 storage 이벤트로 새로 불러오므로(D-90) 그때 종류가 이미 있다 */
export function setToken(token: string, kind: AccountKind = 'staff'): void {
  const s = storage()
  s?.setItem(KIND_KEY, kind)
  s?.setItem(KEY, token)
  notifyLocal()
}

export function clearToken(): void {
  const s = storage()
  s?.removeItem(KEY)
  s?.removeItem(KIND_KEY)
  notifyLocal()
}

// 토큰이 바뀔 때(로그인·로그아웃·계정 전환) 부른다 — 서버 상태 캐시(shared/api/queryClient)가 앞 계정의 데이터를 지우는 데 쓴다.
// 다른 탭의 변경도 받는다: 다른 탭이 로그아웃한 뒤 다른 계정으로 로그인하면(oldValue null) onTokenChangedElsewhere는 반응하지 않으므로,
// 여기서는 토큰 키의 storage 이벤트를 이전 값과 관계없이 모두 알린다(앞 계정 캐시가 이 탭에 남지 않게, 05 POL-12·D-90)
const localListeners = new Set<() => void>()

function notifyLocal(): void {
  localListeners.forEach((listener) => {
    try {
      listener()
    } catch {
      // 알림 실패는 무시한다 — 로그인·로그아웃 자체는 이미 끝났다
    }
  })
}

/** 이 탭의 setToken·clearToken, 그리고 다른 탭의 토큰 변경(저장소 비움 포함)마다 부른다. 반환값을 부르면 구독을 끊는다 */
export function onTokenChange(listener: () => void): () => void {
  localListeners.add(listener)
  const handle = (event: StorageEvent) => {
    if (event.storageArea !== null && event.storageArea !== storage()) return
    if (event.key === null || event.key === KEY) listener()
  }
  if (typeof window !== 'undefined') window.addEventListener('storage', handle)
  return () => {
    localListeners.delete(listener)
    if (typeof window !== 'undefined') window.removeEventListener('storage', handle)
  }
}

/** 로그인한 계정의 종류. 토큰이 없으면 null. 종류 값이 없으면(이 값을 저장하기 전에 받은 토큰) 사장·정비사로 본다 */
export function getAccountKind(): AccountKind | null {
  if (getToken() === null) return null
  return storage()?.getItem(KIND_KEY) === 'admin' ? 'admin' : 'staff'
}

// ---- 다른 탭에서 바뀐 토큰 (D-90, 05 POL-12, 09 S-01) ----
// storage 이벤트는 같은 저장소를 쓰는 「다른」 탭이 값을 바꿀 때만 온다. 이 탭의 setToken·clearToken으로는 오지 않는다.

/** cleared: 다른 탭에서 로그아웃(토큰 지움) · switched: 다른 탭에서 다른 토큰으로 바뀜(다른 계정으로 로그인) */
export type TokenChange = 'cleared' | 'switched'

/** storage 이벤트 하나를 판정한다. 이 탭이 반응할 일이 아니면 null. 화면 없이 테스트할 수 있게 순수 함수로 둔다. */
export function classifyTokenChange(event: Pick<StorageEvent, 'key' | 'oldValue' | 'newValue'>): TokenChange | null {
  // key가 null이면 다른 탭이 localStorage.clear()를 부른 것 — 토큰도 지워졌다(이전 값은 알려 주지 않는다)
  if (event.key === null) return 'cleared'
  if (event.key !== KEY) return null
  // 이 탭이 로그인하지 않은 상태에서 다른 탭이 로그인한 경우는 다루지 않는다(#136 범위 밖, S-01은 그대로)
  if (event.oldValue === null) return null
  // LIMIT: 다른 탭의 401 만료·403 비활성으로 client가 지운 경우도 'cleared'(「다른 탭에서 로그아웃했습니다.」)로 본다.
  //        storage 이벤트로는 지운 이유를 알 수 없다 / 구분이 필요해지면 지우기 전에 이유를 함께 저장하는 방식을 결정 이슈로 정한다
  if (event.newValue === null) return 'cleared'
  // 같은 토큰이면 아무것도 하지 않는다. 같은 계정의 새 토큰도 「바뀜」으로 본다(토큰 내용을 풀지 않는다)
  return event.newValue === event.oldValue ? null : 'switched'
}

/**
 * 다른 탭에서 토큰이 지워지거나 바뀌면 부른다. 반환값을 부르면 구독을 끊는다.
 * LIMIT: 다른 탭이 계정을 바꾼 순간부터 이 탭이 새로 불러올 때까지 이 탭이 보낸 요청은 새 계정 토큰으로 나간다(client가 요청마다 getToken).
 *        새로 불러오기 전 아주 짧은 틈이고 서버가 정비소 격리로 막는다 / 막으려면 탭마다 처음 토큰을 기억해 다르면 보내지 않는 방식을 결정 이슈로 정한다
 */
export function onTokenChangedElsewhere(listener: (change: TokenChange) => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const handle = (event: StorageEvent) => {
    if (event.storageArea !== null && event.storageArea !== storage()) return
    const change = classifyTokenChange(event)
    if (change !== null) listener(change)
  }
  window.addEventListener('storage', handle)
  return () => window.removeEventListener('storage', handle)
}
