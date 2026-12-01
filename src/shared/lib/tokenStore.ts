// 로그인 토큰을 두는 유일한 곳. 화면·client는 이 함수들만 쓴다.
// 저장 위치는 localStorage로 확정(D-68, chagok-docs#79): 새로 고침·다른 탭에서도 로그인이 유지된다. 바꿀 때는 이 파일 안에서만.
// 로그아웃은 화면에서 토큰을 지우는 것뿐이다 (05 POL-12, 서버 강제 로그아웃은 P2).

const KEY = 'chagok.accessToken'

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

export function setToken(token: string): void {
  storage()?.setItem(KEY, token)
}

export function clearToken(): void {
  storage()?.removeItem(KEY)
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
