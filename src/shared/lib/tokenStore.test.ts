// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { classifyTokenChange, clearToken, onTokenChangedElsewhere } from '@/shared/lib/tokenStore'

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
