// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { classifyTokenChange, clearToken, getAccountKind, getToken, onTokenChange, onTokenChangedElsewhere, setToken } from '@/shared/lib/tokenStore'

// D-90 (05 POL-12, 09 S-01, chagok-frontend#136): 다른 탭에서 바뀐 토큰을 판정한다.
const KEY = 'chagok.accessToken'
const ev = (key: string | null, oldValue: string | null, newValue: string | null) => ({ key, oldValue, newValue })

afterEach(() => clearToken())

describe('classifyTokenChange', () => {
  it('토큰이 지워지면 cleared', () => {
    expect(classifyTokenChange(ev(KEY, 'token-a', null))).toBe('cleared')
  })

  it('다른 탭이 localStorage.clear()를 부르면(key null) cleared', () => {
    expect(classifyTokenChange(ev(null, null, null))).toBe('cleared')
  })

  it('다른 토큰으로 바뀌면 switched', () => {
    expect(classifyTokenChange(ev(KEY, 'token-a', 'token-b'))).toBe('switched')
  })

  it('같은 토큰이면 아무것도 하지 않는다(null)', () => {
    expect(classifyTokenChange(ev(KEY, 'token-a', 'token-a'))).toBeNull()
  })

  it('이 탭에 토큰이 없던 상태에서 다른 탭이 로그인하면 다루지 않는다(null, #136 범위 밖)', () => {
    expect(classifyTokenChange(ev(KEY, null, 'token-a'))).toBeNull()
  })

  it('다른 키의 변경은 무시한다', () => {
    expect(classifyTokenChange(ev('other.key', 'x', null))).toBeNull()
  })
})

describe('onTokenChangedElsewhere', () => {
  const dispatch = (init: StorageEventInit) =>
    window.dispatchEvent(new StorageEvent('storage', { storageArea: localStorage, ...init }))

  it('storage 이벤트를 판정해 알리고, 구독을 끊으면 더 부르지 않는다', () => {
    const listener = vi.fn()
    const off = onTokenChangedElsewhere(listener)

    dispatch({ key: KEY, oldValue: 'token-a', newValue: null })
    dispatch({ key: KEY, oldValue: 'token-a', newValue: 'token-b' })
    dispatch({ key: KEY, oldValue: 'token-a', newValue: 'token-a' })
    expect(listener.mock.calls).toEqual([['cleared'], ['switched']])

    off()
    dispatch({ key: KEY, oldValue: 'token-a', newValue: null })
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('sessionStorage 변경은 무시한다', () => {
    const listener = vi.fn()
    const off = onTokenChangedElsewhere(listener)
    dispatch({ key: KEY, oldValue: 'token-a', newValue: null, storageArea: sessionStorage })
    off()
    expect(listener).not.toHaveBeenCalled()
  })
})

// 서버 상태 캐시 비우기용 알림 (chagok-frontend#291): 앞 계정의 데이터가 이 탭에 남지 않게, 이 탭·다른 탭의 토큰 변경을 모두 알린다
describe('onTokenChange', () => {
  const dispatch = (init: StorageEventInit) =>
    window.dispatchEvent(new StorageEvent('storage', { storageArea: localStorage, ...init }))

  it('이 탭의 setToken·clearToken마다 알리고, 구독을 끊으면 더 부르지 않는다', () => {
    const listener = vi.fn()
    const off = onTokenChange(listener)
    setToken('token-a')
    clearToken()
    expect(listener).toHaveBeenCalledTimes(2)
    off()
    setToken('token-b')
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('다른 탭이 로그아웃 뒤 다른 계정으로 로그인해도(oldValue null) 알린다 — onTokenChangedElsewhere는 반응하지 않는 경우', () => {
    const listener = vi.fn()
    const off = onTokenChange(listener)
    dispatch({ key: KEY, oldValue: null, newValue: 'token-b' })
    dispatch({ key: null, oldValue: null, newValue: null })
    dispatch({ key: 'other.key', oldValue: 'x', newValue: null })
    dispatch({ key: KEY, oldValue: 'token-a', newValue: null, storageArea: sessionStorage })
    off()
    dispatch({ key: KEY, oldValue: 'token-b', newValue: null })
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('알림 처리기가 예외를 던져도 로그인·로그아웃은 끝난다', () => {
    const off = onTokenChange(() => {
      throw new Error('boom')
    })
    expect(() => setToken('token-a')).not.toThrow()
    expect(getToken()).toBe('token-a')
    expect(() => clearToken()).not.toThrow()
    expect(getToken()).toBeNull()
    off()
  })
})

// (P1) 계정 종류 (chagok-frontend#128 31-b): 01 사장·정비사 / 02 서비스 관리자. 화면 이동에만 쓴다(막는 것은 서버).
describe('계정 종류 (setToken·getAccountKind·clearToken)', () => {
  const KIND_KEY = 'chagok.accountKind'

  it('토큰이 없으면 null', () => {
    expect(getAccountKind()).toBeNull()
  })

  it('setToken 기본은 사장·정비사(staff), admin을 주면 서비스 관리자', () => {
    setToken('staff-token')
    expect(getAccountKind()).toBe('staff')
    setToken('admin-token', 'admin')
    expect(getToken()).toBe('admin-token')
    expect(getAccountKind()).toBe('admin')
  })

  it('clearToken은 토큰과 종류를 함께 지운다', () => {
    setToken('admin-token', 'admin')
    clearToken()
    expect(getToken()).toBeNull()
    expect(localStorage.getItem(KIND_KEY)).toBeNull()
    expect(getAccountKind()).toBeNull()
  })

  it('종류 값이 없는 토큰(이 값을 저장하기 전에 받은 토큰)은 사장·정비사로 본다', () => {
    localStorage.setItem(KEY, 'old-token')
    expect(getAccountKind()).toBe('staff')
  })

  it('종류를 먼저 쓰고 토큰을 나중에 쓴다 — 다른 탭은 토큰 키 이벤트로 새로 불러오므로 그때 종류가 이미 있다 (D-90)', () => {
    const order: string[] = []
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string) {
      order.push(key)
    })
    try {
      setToken('admin-token', 'admin')
    } finally {
      spy.mockRestore()
    }
    expect(order).toEqual([KIND_KEY, KEY])
  })
})
