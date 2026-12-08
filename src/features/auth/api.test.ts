import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, NETWORK_ERROR, onUnauthorized, parseResponse } from '@/shared/api/client'
import { getAccountKind, getToken, setToken } from '@/shared/lib/tokenStore'
import { ROLE_LABEL, adminLogin, agreeTerms, changePassword, getMe, login, loginAnyAccount, logout } from './api'
import {
  EXPIRED_MESSAGE, LOGIN_FAILED_MESSAGE, LOGIN_NETWORK_MESSAGE, SUSPENDED_MESSAGE,
  emptyFieldErrors, isExpired, loginErrorMessage, loginNotice, returnPath,
} from './loginFlow'
import { mockAdminLogin, mockLogin, mockMe } from './mocks'
import adminLoginOk from './mocks/admin-login.json'
import loginOk from './mocks/login.json'
import meOk from './mocks/me.json'

// S-01 로그인 (08 01·03, 09 S-01, D-68): 실제 fetch 없이 확인한다 (fetch·localStorage 대역, client.test.ts와 같은 방식)

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() { return map.size },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => { map.delete(k) },
    setItem: (k: string, v: string) => { map.set(k, String(v)) },
  }
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function errorBody(code: string, message: string) {
  return { success: false, data: null, error: { code, message, fieldErrors: [], details: null } }
}

async function caught(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise
  } catch (e) {
    return e as ApiError
  }
  throw new Error('should have thrown')
}

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('login (08 01)', () => {
  it('성공하면 토큰을 저장하고 08 응답 그대로 돌려준다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, loginOk))
    const res = await login({ loginId: 'owner_a', password: '1234' })

    expect(res).toEqual(loginOk.data)
    expect(getToken()).toBe(loginOk.data.accessToken)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/auth/login')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ loginId: 'owner_a', password: '1234' })
  })

  it('LOGIN_FAILED(401)는 토큰을 저장하지 않고, 로그인 화면으로 보내는 401 알림도 하지 않는다', async () => {
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    fetchMock.mockResolvedValue(jsonResponse(401, errorBody('LOGIN_FAILED', '아이디 또는 비밀번호를 확인해 주세요.')))

    const error = await caught(login({ loginId: 'owner_a', password: 'wrong' }))
    unsubscribe()

    expect(error.code).toBe('LOGIN_FAILED')
    expect(getToken()).toBeNull()
    expect(listener).not.toHaveBeenCalled()
  })

  it('응답이 없으면 NETWORK_ERROR, 토큰 없음', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const error = await caught(login({ loginId: 'owner_a', password: '1234' }))
    expect(error.code).toBe(NETWORK_ERROR)
    expect(getToken()).toBeNull()
  })
})

describe('adminLogin (08 02, P1 #128 31-b)', () => {
  it('성공하면 토큰을 서비스 관리자 종류로 저장하고 08 02 응답 그대로 돌려준다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, adminLoginOk))
    const res = await adminLogin({ loginId: 'admin', password: '1234' })

    expect(res).toEqual(adminLoginOk.data)
    expect(res.admin).toEqual({ adminId: 1, name: '운영관리자', role: 'ADMIN' })
    expect(getToken()).toBe(adminLoginOk.data.accessToken)
    expect(getAccountKind()).toBe('admin')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/admin/auth/login')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ loginId: 'admin', password: '1234' })
  })

  it('01 login은 사장·정비사 종류로 저장한다 — 앞서 관리자로 로그인했어도 바뀐다', async () => {
    setToken('admin-token', 'admin')
    fetchMock.mockResolvedValue(jsonResponse(200, loginOk))
    await login({ loginId: 'owner_a', password: '1234' })
    expect(getAccountKind()).toBe('staff')
  })

  it('LOGIN_FAILED(401)는 토큰을 저장하지 않고 로그인 화면 이동 알림도 없다 (01과 같음)', async () => {
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    fetchMock.mockResolvedValue(jsonResponse(401, errorBody('LOGIN_FAILED', '아이디 또는 비밀번호를 확인해 주세요.')))

    const error = await caught(adminLogin({ loginId: 'admin', password: 'wrong' }))
    unsubscribe()

    expect(error.code).toBe('LOGIN_FAILED')
    expect(loginErrorMessage(error)).toBe(LOGIN_FAILED_MESSAGE)
    expect(getToken()).toBeNull()
    expect(getAccountKind()).toBeNull()
    expect(listener).not.toHaveBeenCalled()
  })

  it('Mock: 시드 admin + 1234만 성공(08 02 예시), 정비소 계정은 LOGIN_FAILED, 빈 칸은 INVALID_INPUT', () => {
    const ok = mockAdminLogin({ loginId: 'admin', password: '1234' })
    expect(ok).toEqual({ status: 200, body: adminLoginOk })
    expect(mockAdminLogin({ loginId: 'ADMIN', password: '1234' }).status).toBe(200) // 아이디 대소문자 무시(08 0.1 D-72)
    const owner = mockAdminLogin({ loginId: 'owner_a', password: '1234' })
    expect(owner.status).toBe(401)
    expect(owner).toEqual(mockAdminLogin({ loginId: 'admin', password: 'x' }))
    expect((mockAdminLogin({ loginId: '', password: '' }).body as { error: { code: string } }).error.code).toBe('INVALID_INPUT')
    // 01 Mock은 관리자 아이디를 받지 않는다(다른 표)
    expect(mockLogin({ loginId: 'admin', password: '1234' }).status).toBe(401)
  })

  describe('loginAnyAccount — S-01 한 카드, 01 먼저 → 실패면 02', () => {
    const failed = () => jsonResponse(401, errorBody('LOGIN_FAILED', '아이디 또는 비밀번호를 확인해 주세요.'))
    const tooMany = () => jsonResponse(429, errorBody('LOGIN_TOO_MANY_ATTEMPTS', '로그인 시도가 너무 많습니다. 잠시 뒤 다시 시도해 주세요.'))
    const urls = () => fetchMock.mock.calls.map(([u]) => u)

    it('정비소 계정: 01만 부르고 staff 종류', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, loginOk))
      const res = await loginAnyAccount({ loginId: 'owner_a', password: '1234' })
      expect(res).toEqual({ kind: 'staff', data: loginOk.data })
      expect(urls()).toEqual(['/api/auth/login'])
      expect(getAccountKind()).toBe('staff')
    })

    it('관리자 계정: 01 LOGIN_FAILED → 같은 값으로 02 → admin 종류', async () => {
      fetchMock.mockResolvedValueOnce(failed()).mockResolvedValueOnce(jsonResponse(200, adminLoginOk))
      const res = await loginAnyAccount({ loginId: 'admin', password: '1234' })
      expect(res).toEqual({ kind: 'admin', data: adminLoginOk.data })
      expect(urls()).toEqual(['/api/auth/login', '/api/admin/auth/login'])
      expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ loginId: 'admin', password: '1234' })
      expect(getAccountKind()).toBe('admin')
    })

    it('01이 429여도 02를 부른다 — 서버가 관리자 아이디의 01 실패를 세어 잠가도 관리자는 들어간다(D-97)', async () => {
      fetchMock.mockResolvedValueOnce(tooMany()).mockResolvedValueOnce(jsonResponse(200, adminLoginOk))
      const res = await loginAnyAccount({ loginId: 'admin', password: '1234' })
      expect(res.kind).toBe('admin')
    })

    it('둘 다 LOGIN_FAILED → 01 오류, 토큰 없음', async () => {
      fetchMock.mockResolvedValueOnce(failed()).mockResolvedValueOnce(failed())
      const error = await caught(loginAnyAccount({ loginId: 'nobody', password: 'x' }))
      expect(error.code).toBe('LOGIN_FAILED')
      expect(getToken()).toBeNull()
    })

    it('정비소 계정이 잠김(01 429) + 02 LOGIN_FAILED → 01의 429를 보인다', async () => {
      fetchMock.mockResolvedValueOnce(tooMany()).mockResolvedValueOnce(failed())
      const error = await caught(loginAnyAccount({ loginId: 'owner_a', password: 'x' }))
      expect(error.code).toBe('LOGIN_TOO_MANY_ATTEMPTS')
    })

    it('01 LOGIN_FAILED + 02 429 → 02의 429', async () => {
      fetchMock.mockResolvedValueOnce(failed()).mockResolvedValueOnce(tooMany())
      const error = await caught(loginAnyAccount({ loginId: 'admin', password: 'x' }))
      expect(error.code).toBe('LOGIN_TOO_MANY_ATTEMPTS')
    })

    it('01 LOGIN_FAILED + 02 응답 없음 → 02의 오류, 연결 확인 문구 (09 S-01)', async () => {
      fetchMock.mockResolvedValueOnce(failed()).mockRejectedValueOnce(new TypeError('Failed to fetch'))
      const error = await caught(loginAnyAccount({ loginId: 'admin', password: '1234' }))
      expect(error.code).toBe(NETWORK_ERROR)
      expect(loginErrorMessage(error)).toBe(LOGIN_NETWORK_MESSAGE)
      expect(urls()).toEqual(['/api/auth/login', '/api/admin/auth/login'])
    })

    it('01 LOGIN_FAILED + 02 500 → 02의 오류(아이디·비밀번호 문구로 바꾸지 않음)', async () => {
      fetchMock.mockResolvedValueOnce(failed()).mockResolvedValueOnce(jsonResponse(500, errorBody('INTERNAL_ERROR', '서버 오류')))
      const error = await caught(loginAnyAccount({ loginId: 'admin', password: '1234' }))
      expect(error.status).toBe(500)
      expect(loginErrorMessage(error)).not.toBe(LOGIN_FAILED_MESSAGE)
    })

    it.each([
      ['INVALID_INPUT', 400],
      ['ACCOUNT_INACTIVE', 403],
      ['SHOP_SUSPENDED', 403],
    ])('01이 %s면 02를 부르지 않는다(비밀번호가 맞은 정비소 계정이거나 입력 오류)', async (code, status) => {
      fetchMock.mockResolvedValueOnce(jsonResponse(status, errorBody(code, '오류')))
      const error = await caught(loginAnyAccount({ loginId: 'mech', password: '1234' }))
      expect(error.code).toBe(code)
      expect(urls()).toEqual(['/api/auth/login'])
    })

    it('01 응답 없음이면 02를 부르지 않는다(자동 재전송 금지, POL-125)', async () => {
      fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
      const error = await caught(loginAnyAccount({ loginId: 'admin', password: '1234' }))
      expect(error.code).toBe(NETWORK_ERROR)
      expect(urls()).toEqual(['/api/auth/login'])
    })
  })
})

describe('getMe (08 03)', () => {
  it('토큰을 붙여 부르고 08 응답 data를 돌려준다', async () => {
    setToken('token-abc')
    fetchMock.mockResolvedValue(jsonResponse(200, meOk))
    expect(await getMe()).toEqual(meOk.data)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/me')
    expect(init.headers.Authorization).toBe('Bearer token-abc')
  })

  it('401 AUTH_REQUIRED면 토큰을 지우고 로그인 화면으로 보내도록 알린다', async () => {
    setToken('expired-token')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    fetchMock.mockResolvedValue(jsonResponse(401, errorBody('AUTH_REQUIRED', '로그인이 필요합니다.')))

    await caught(getMe())
    unsubscribe()

    expect(getToken()).toBeNull()
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('(P1) 단계 403을 받아도 S-01로 보내지 않는 것은 03(getMe)뿐 — 24·52는 그대로 onboarding으로 알린다 (08 0.6 순서 3·4)', async () => {
    setToken('step-token')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(403, errorBody('PASSWORD_CHANGE_REQUIRED', '비밀번호를 먼저 변경해 주세요.'))))

    await caught(getMe())
    expect(listener).not.toHaveBeenCalled()
    await caught(changePassword({ currentPassword: 'temp!234', newPassword: 'newpass1!' }))
    await caught(agreeTerms({ termsVersion: '2026-11-23' }))
    unsubscribe()

    expect(listener.mock.calls).toEqual([['onboarding'], ['onboarding']])
    expect(getToken()).toBe('step-token')
  })
})

describe('loginFlow (09 S-01)', () => {
  it('실패 문구: 아이디·비밀번호 문제는 하나로, 응답 없음은 연결 확인 문구, 그 밖은 서버 문구', () => {
    expect(loginErrorMessage(new ApiError(401, 'LOGIN_FAILED', '서버 문구'))).toBe(LOGIN_FAILED_MESSAGE)
    expect(loginErrorMessage(new ApiError(400, 'INVALID_INPUT', '입력값을 확인해 주세요.'))).toBe(LOGIN_FAILED_MESSAGE)
    expect(loginErrorMessage(new ApiError(0, NETWORK_ERROR, '서버에 연결하지 못했습니다.'))).toBe(LOGIN_NETWORK_MESSAGE)
    expect(loginErrorMessage(new ApiError(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.'))).toBe('일시적인 오류가 발생했습니다.')
    expect(loginErrorMessage(null)).toContain('일시적인 오류')
    // (P1) 비활성 계정은 폼 문구 없이 — 로그인 화면 위 안내로 한 번만 (08 0.2 표)
    expect(loginErrorMessage(new ApiError(403, 'ACCOUNT_INACTIVE', '사용할 수 없는 계정입니다.'))).toBeNull()
    // (P2 S6) 정지 정비소도 같다 — 인라인 문구를 비우고 notice 한 곳으로 (계약 확정본 ⓔ)
    expect(loginErrorMessage(new ApiError(403, 'SHOP_SUSPENDED', '정지된 정비소입니다.'))).toBeNull()
  })

  it('빈 칸: 칸별 문구, 로그인 칸에는 신규 아이디·비밀번호 규칙을 적용하지 않는다(1234 허용)', () => {
    expect(emptyFieldErrors('', '')).toEqual({ loginId: '아이디를 입력해 주세요.', password: '비밀번호를 입력해 주세요.' })
    expect(emptyFieldErrors('  ', '1234')).toEqual({ loginId: '아이디를 입력해 주세요.' })
    expect(emptyFieldErrors('owner_a', '1234')).toEqual({})
  })

  it('안내: 401 만료 또는 로그아웃', () => {
    expect(loginNotice({ reason: 'expired' })).toEqual({ kind: 'expired', message: EXPIRED_MESSAGE })
    expect(loginNotice({ reason: 'logout' })?.message).toBe('로그아웃했습니다.')
    expect(loginNotice({ reason: 'other-tab-logout' })).toEqual({ kind: 'logout', message: '다른 탭에서 로그아웃했습니다.' }) // D-90
    expect(loginNotice({ reason: 'inactive' })).toEqual({ kind: 'inactive', message: '사용할 수 없는 계정입니다. 사장에게 문의해 주세요.' })
    expect(loginNotice({ reason: 'suspended' })).toEqual({ kind: 'suspended', message: SUSPENDED_MESSAGE })
    expect(SUSPENDED_MESSAGE).toBe('정지된 정비소입니다. 서비스 관리자에게 문의해 주세요.')
    expect(loginNotice({ reason: 'onboarding' })).toBeNull()
    expect(loginNotice({})).toBeNull()
    expect(loginNotice(null)).toBeNull()
  })

  it('logout: 토큰만 지우고 서버는 부르지 않는다 (POL-12), 역할 이름', () => {
    setToken('token-abc')
    logout()
    expect(getToken()).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ROLE_LABEL).toEqual({ OWNER: '사장', MECHANIC: '정비사' })
  })

  it('돌아갈 경로: 앱 안 경로만, 로그인 화면 자신과 외부 주소는 제외', () => {
    expect(returnPath({ from: '/customers/3?tab=car' }, '/login')).toBe('/customers/3?tab=car')
    expect(returnPath({ from: '/login' }, '/login')).toBeNull()
    expect(returnPath({ from: '/login?x=1' }, '/login')).toBeNull()
    expect(returnPath({ from: '//evil.example' }, '/login')).toBeNull()
    expect(returnPath({ from: 'https://evil.example' }, '/login')).toBeNull()
    expect(returnPath({}, '/login')).toBeNull()
    expect(returnPath(null, '/login')).toBeNull()
  })

  it('401로 이동해 왔으면(reason=expired) 다시 로그인 안내', () => {
    expect(isExpired({ reason: 'expired' })).toBe(true)
    expect(isExpired({})).toBe(false)
    expect(EXPIRED_MESSAGE).toContain('다시 로그인해 주세요.')
  })
})

describe('mocks (CONVENTIONS 7장 Mock) — client의 같은 해석을 거친다', () => {
  it('시드 계정 + 1234는 성공, 그 계정으로 03도 돌려준다', () => {
    const res = parseResponse<{ staff: { name: string; shopName: string } }>(
      ...Object.values(mockLogin({ loginId: 'mech_a', password: '1234' })) as [number, unknown],
    )
    expect(res.staff).toMatchObject({ name: '김정비', shopName: '차곡카센터' })
    const me = mockMe()
    expect(parseResponse<{ name: string }>(me.status, me.body).name).toBe('김정비')
  })

  it('없는 아이디·틀린 비밀번호는 같은 LOGIN_FAILED, 빈 칸은 INVALID_INPUT', () => {
    const wrongPassword = mockLogin({ loginId: 'owner_a', password: 'x' })
    const unknownId = mockLogin({ loginId: 'nobody', password: '1234' })
    expect(wrongPassword).toEqual(unknownId)
    expect(wrongPassword.status).toBe(401)
    expect((wrongPassword.body as { error: { code: string } }).error.code).toBe('LOGIN_FAILED')
    expect((mockLogin({ loginId: '', password: '' }).body as { error: { code: string } }).error.code).toBe('INVALID_INPUT')
  })
})
