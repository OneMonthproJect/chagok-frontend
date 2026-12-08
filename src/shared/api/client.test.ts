import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  DEFAULT_MESSAGES,
  NETWORK_ERROR,
  READ_FAILURE_MESSAGES,
  REQUEST_TIMEOUT_MS,
  getServerHealth,
  isMockEnabled,
  onUnauthorized,
  onWriteSuccess,
  parseResponse,
  request,
} from '@/shared/api/client'
import { createSubmitGuard } from '@/shared/lib/submitGuard'
import { getToken, setToken } from '@/shared/lib/tokenStore'

// 08 0.2 공통 응답과 05 POL-120~129 처리를 실제 fetch 없이 확인한다 (fetch·localStorage 대역)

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

function errorBody(code: string, message: string, fieldErrors: unknown[] = [], details: unknown = null) {
  return { success: false, data: null, error: { code, message, fieldErrors, details } }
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

describe('request — 성공', () => {
  it('success면 data를 그대로 돌려주고, 일시 문자열을 바꾸지 않는다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { success: true, data: { reservedAt: '2026-11-24T10:00:00', date: '2026-11-24' }, error: null }))
    const data = await request<{ reservedAt: string; date: string }>('GET', '/api/home')
    expect(data).toEqual({ reservedAt: '2026-11-24T10:00:00', date: '2026-11-24' })
  })

  it('토큰이 있으면 Authorization: Bearer를 붙이고, 본문은 JSON으로 보낸다', async () => {
    setToken('token-abc')
    fetchMock.mockResolvedValue(jsonResponse(200, { success: true, data: { customerId: 5 }, error: null }))
    await request('POST', '/api/customers', { body: { name: '정우성' } })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/customers')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer token-abc')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual({ name: '정우성' })
  })

  it('토큰이 없으면 Authorization을 붙이지 않는다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { success: true, data: null, error: null }))
    await request('GET', '/api/me')
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined()
  })
})

// 서버 상태 캐시 무효화용 알림 (chagok-frontend#291): 성공한 쓰기만 알린다. 실패·409는 서버 값이 바뀌지 않았으므로 알리지 않는다
describe('onWriteSuccess', () => {
  it('성공한 쓰기만 알리고, GET·409·실패는 알리지 않으며, 구독을 끊으면 더 부르지 않는다', async () => {
    const listener = vi.fn()
    const off = onWriteSuccess(listener)
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data: { customerId: 5 }, error: null }))
    await request('POST', '/api/customers', { body: {} })
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data: [], error: null }))
    await request('GET', '/api/customers')
    fetchMock.mockResolvedValueOnce(jsonResponse(409, errorBody('RESERVATION_ACTIVE_EXISTS', '이미 예약이 있습니다.')))
    await caught(request('POST', '/api/reservations', { body: {} }))
    fetchMock.mockResolvedValueOnce(jsonResponse(500, errorBody('INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')))
    await caught(request('PATCH', '/api/customers/5', { body: {} }))
    expect(listener.mock.calls).toEqual([['POST', '/api/customers']])

    off()
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data: null, error: null }))
    await request('DELETE', '/api/customers/5')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('알림 처리기가 예외를 던져도 요청 결과는 그대로', async () => {
    const off = onWriteSuccess(() => {
      throw new Error('boom')
    })
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { success: true, data: { customerId: 5 }, error: null }))
    await expect(request('POST', '/api/customers', { body: {} })).resolves.toEqual({ customerId: 5 })
    off()
  })
})

describe('request — 오류 (05 POL-121~129, 08 0.2)', () => {
  it('400 INVALID_INPUT: fieldErrors를 전달한다 (POL-121)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, errorBody('INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'reservedAt', reason: '30분 단위로 입력해 주세요.' }])))
    const e = await caught(request('POST', '/api/reservations', { body: {} }))
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(400)
    expect(e.code).toBe('INVALID_INPUT')
    expect(e.fieldErrors).toEqual([{ field: 'reservedAt', reason: '30분 단위로 입력해 주세요.' }])
  })

  it('401 AUTH_REQUIRED: 토큰을 지우고 로그인 이동 신호를 보낸다 (POL-126)', async () => {
    setToken('expired-token')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    fetchMock.mockResolvedValue(jsonResponse(401, errorBody('AUTH_REQUIRED', '로그인이 필요합니다.')))
    const e = await caught(request('GET', '/api/home'))
    unsubscribe()
    expect(e.code).toBe('AUTH_REQUIRED')
    expect(getToken()).toBeNull()
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith('expired')
  })

  it('(P1) 403 ACCOUNT_INACTIVE: 토큰을 지우고 inactive로 알린다, 오류는 그대로 던진다 (08 0.2 표·0.6)', async () => {
    setToken('inactive-token')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    fetchMock.mockResolvedValue(jsonResponse(403, errorBody('ACCOUNT_INACTIVE', '사용할 수 없는 계정입니다.')))
    const e = await caught(request('GET', '/api/customers'))
    unsubscribe()
    expect([e.status, e.code]).toEqual([403, 'ACCOUNT_INACTIVE'])
    expect(getToken()).toBeNull()
    expect(listener.mock.calls).toEqual([['inactive']])
  })

  it('(P2 S6) 403 SHOP_SUSPENDED: 토큰을 지우고 suspended로 한 번만 알린다, 오류는 그대로 던진다 (08 0.6 1b)', async () => {
    setToken('suspended-token')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    fetchMock.mockResolvedValue(jsonResponse(403, errorBody('SHOP_SUSPENDED', '정지된 정비소입니다. 서비스 관리자에게 문의해 주세요.')))
    const e = await caught(request('GET', '/api/customers'))
    unsubscribe()
    expect([e.status, e.code]).toEqual([403, 'SHOP_SUSPENDED'])
    expect(getToken()).toBeNull()
    expect(listener.mock.calls).toEqual([['suspended']])
    expect(fetchMock).toHaveBeenCalledTimes(1) // 자동 재시도 없음 (POL-125)
  })

  it.each(['PASSWORD_CHANGE_REQUIRED', 'TERMS_AGREEMENT_REQUIRED', 'SHOP_PROFILE_REQUIRED'])(
    '(P1) 403 %s: 토큰은 그대로 두고 onboarding으로 알린다 — 같은 토큰으로 03·24·52를 부른다 (08 0.6)',
    async (code) => {
      setToken('step-token')
      const listener = vi.fn()
      const unsubscribe = onUnauthorized(listener)
      fetchMock.mockResolvedValue(jsonResponse(403, errorBody(code, '먼저 마칠 단계가 있습니다.')))
      const e = await caught(request('POST', '/api/customers', { body: { name: '정우성' } }))
      unsubscribe()
      expect([e.status, e.code]).toEqual([403, code])
      expect(getToken()).toBe('step-token')
      expect(listener.mock.calls).toEqual([['onboarding']])
      expect(fetchMock).toHaveBeenCalledTimes(1) // 다시 보내지 않는다 (POL-125)
    },
  )

  it.each(['PASSWORD_CHANGE_REQUIRED', 'TERMS_AGREEMENT_REQUIRED', 'SHOP_PROFILE_REQUIRED'])(
    '(P1) onboardingAllowed(03)의 403 %s: 알리지 않고 토큰 유지, 오류만 던진다 — S-01↔03 반복 이동 방지 (08 0.6)',
    async (code) => {
      setToken('step-token')
      const listener = vi.fn()
      const unsubscribe = onUnauthorized(listener)
      fetchMock.mockResolvedValue(jsonResponse(403, errorBody(code, '먼저 마칠 단계가 있습니다.')))
      const e = await caught(request('GET', '/api/me', { onboardingAllowed: true }))
      unsubscribe()
      expect([e.status, e.code]).toEqual([403, code])
      expect(getToken()).toBe('step-token')
      expect(listener).not.toHaveBeenCalled()
      expect(fetchMock).toHaveBeenCalledTimes(1)
    },
  )

  it.each([
    [401, 'AUTH_REQUIRED', 'expired'],
    [403, 'ACCOUNT_INACTIVE', 'inactive'],
    [403, 'SHOP_SUSPENDED', 'suspended'],
  ])('(P1) onboardingAllowed여도 %i %s는 그대로 토큰을 지우고 %s로 알린다 (인증·비활성 처리는 바꾸지 않음)', async (status, code, reason) => {
    setToken('some-token')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    fetchMock.mockResolvedValue(jsonResponse(status, errorBody(code, '오류')))
    const e = await caught(request('GET', '/api/me', { onboardingAllowed: true }))
    unsubscribe()
    expect(e.code).toBe(code)
    expect(getToken()).toBeNull()
    expect(listener.mock.calls).toEqual([[reason]])
  })

  it.each([
    [401, 'AUTH_REQUIRED'],
    [403, 'ACCOUNT_INACTIVE'],
    [403, 'SHOP_SUSPENDED'],
  ])('(#285) 응답을 기다리는 사이 다른 계정으로 로그인했으면 늦게 온 %i %s는 새 토큰을 지우지 않고 알리지도 않는다', async (status, code) => {
    setToken('token-old')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    let respond: (r: Response) => void = () => {}
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => { respond = resolve }))
    const pending = caught(request('GET', '/api/home'))
    setToken('token-new') // 로그아웃 뒤 다른 계정으로 로그인
    respond(jsonResponse(status, errorBody(code, '오류')))
    const e = await pending
    unsubscribe()
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer token-old')
    expect(e.code).toBe(code) // 오류는 그대로 던진다
    expect(getToken()).toBe('token-new')
    expect(listener).not.toHaveBeenCalled()
  })

  it('(#285) 토큰 없이 보낸 요청의 401이 로그인한 뒤 와도 새 토큰을 지우지 않는다', async () => {
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    let respond: (r: Response) => void = () => {}
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => { respond = resolve }))
    const pending = caught(request('GET', '/api/home'))
    setToken('token-new')
    respond(jsonResponse(401, errorBody('AUTH_REQUIRED', '로그인이 필요합니다.')))
    await pending
    unsubscribe()
    expect(getToken()).toBe('token-new')
    expect(listener).not.toHaveBeenCalled()
  })

  it('(#285) 토큰 없이 보낸 요청의 401은 지금도 토큰이 없으면 예전처럼 알린다', async () => {
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    fetchMock.mockResolvedValue(jsonResponse(401, errorBody('AUTH_REQUIRED', '로그인이 필요합니다.')))
    await caught(request('GET', '/api/home'))
    unsubscribe()
    expect(listener.mock.calls).toEqual([['expired']])
  })

  it('(#285) Mock 응답은 보낸 토큰을 모르므로 예전처럼 401에 토큰을 지우고 알린다', async () => {
    setToken('mock-token')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    const mock = () => ({ status: 401, body: errorBody('AUTH_REQUIRED', '로그인이 필요합니다.') })
    const e = await caught(request('GET', '/api/home', { mock }, { mockEnabled: true }))
    unsubscribe()
    expect(e.code).toBe('AUTH_REQUIRED')
    expect(getToken()).toBeNull()
    expect(listener.mock.calls).toEqual([['expired']])
  })

  it('(P1) Mock 응답도 onboardingAllowed를 따른다 (실제 응답과 같은 해석)', async () => {
    setToken('step-token')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    const mock = () => ({ status: 403, body: errorBody('PASSWORD_CHANGE_REQUIRED', '먼저 마칠 단계가 있습니다.') })
    const allowed = await caught(request('GET', '/api/me', { mock, onboardingAllowed: true }, { mockEnabled: true }))
    expect(listener).not.toHaveBeenCalled()
    const other = await caught(request('GET', '/api/customers', { mock }, { mockEnabled: true }))
    unsubscribe()
    expect([allowed.code, other.code]).toEqual(['PASSWORD_CHANGE_REQUIRED', 'PASSWORD_CHANGE_REQUIRED'])
    expect(listener.mock.calls).toEqual([['onboarding']])
    expect(getToken()).toBe('step-token')
  })

  it('403 FORBIDDEN·그 밖의 403은 알리지 않고 토큰도 그대로 (공통 403 안내, POL-127)', async () => {
    setToken('keep')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    fetchMock.mockResolvedValueOnce(jsonResponse(403, errorBody('FORBIDDEN', '권한이 없습니다.')))
    fetchMock.mockResolvedValueOnce(jsonResponse(403, errorBody('EDIT_PERIOD_EXPIRED', '수정 기간이 지났습니다.')))
    await caught(request('GET', '/api/customers'))
    await caught(request('PATCH', '/api/records/1', { body: {} }))
    unsubscribe()
    expect(getToken()).toBe('keep')
    expect(listener).not.toHaveBeenCalled()
  })

  it('계정 상태 코드라도 상태가 403이 아니면(예: 400 PASSWORD_CHANGE_REQUIRED) 알리지 않는다 — 08 0.3의 상태·코드 짝만', async () => {
    setToken('keep')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    fetchMock.mockResolvedValue(jsonResponse(400, errorBody('PASSWORD_CHANGE_REQUIRED', 'x')))
    await caught(request('GET', '/api/x'))
    unsubscribe()
    expect(getToken()).toBe('keep')
    expect(listener).not.toHaveBeenCalled()
  })

  it('401 LOGIN_FAILED: 토큰·이동 신호를 건드리지 않고 화면에 넘긴다 (08 0.3)', async () => {
    setToken('keep')
    const listener = vi.fn()
    const unsubscribe = onUnauthorized(listener)
    fetchMock.mockResolvedValue(jsonResponse(401, errorBody('LOGIN_FAILED', '아이디 또는 비밀번호를 확인해 주세요.')))
    const e = await caught(request('POST', '/api/auth/login', { body: {} }))
    unsubscribe()
    expect(e.code).toBe('LOGIN_FAILED')
    expect(getToken()).toBe('keep')
    expect(listener).not.toHaveBeenCalled()
  })

  it('403 FORBIDDEN: 권한 안내로 전달 (POL-127)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(403, errorBody('FORBIDDEN', '권한이 없습니다.')))
    const e = await caught(request('GET', '/api/customers'))
    expect([e.status, e.code, e.message]).toEqual([403, 'FORBIDDEN', '권한이 없습니다.'])
  })

  it('404 NOT_FOUND: 찾을 수 없음으로 전달 (POL-128)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(404, errorBody('NOT_FOUND', '찾을 수 없습니다.')))
    const e = await caught(request('GET', '/api/customers/11'))
    expect([e.status, e.code]).toEqual([404, 'NOT_FOUND'])
  })

  it('409: 코드와 details(reservationId)를 그대로 전달 (POL-123)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(409, errorBody('RESERVATION_ACTIVE_EXISTS', '이미 예약이 있습니다.', [], { reservationId: 3 })))
    const e = await caught(request('POST', '/api/reservations', { body: {} }))
    expect(e.code).toBe('RESERVATION_ACTIVE_EXISTS')
    expect(e.details).toEqual({ reservationId: 3 })
    expect(e.fieldErrors).toEqual([])
  })

  it('500 INTERNAL_ERROR: 공통 오류로 전달 (POL-129)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, errorBody('INTERNAL_ERROR', '일시적인 오류가 발생했습니다.')))
    const e = await caught(request('POST', '/api/vehicles/1/visits', { body: {} }))
    expect([e.status, e.code]).toEqual([500, 'INTERNAL_ERROR'])
  })

  it('JSON이 아닌 오류 응답(프록시 502 등)은 상태로 판단하고 기본 문구를 쓴다', async () => {
    fetchMock.mockResolvedValue(new Response('<html>Bad Gateway</html>', { status: 502 }))
    const e = await caught(request('GET', '/api/home'))
    expect([e.status, e.code]).toEqual([502, 'INTERNAL_ERROR'])
    expect(e.message.length).toBeGreaterThan(0)
  })

  it('네트워크 오류: NETWORK_ERROR(status 0)로 구분하고 다시 보내지 않는다 (POL-125)', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const e = await caught(request('POST', '/api/reservations', { body: {} }))
    expect([e.status, e.code]).toEqual([0, NETWORK_ERROR])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  // #280: 조회 실패에는 저장 확인 문장(「저장됐는지 확인」·「입력한 내용은 그대로」)을 쓰지 않는다 (09 0장, 05 POL-125·129)
  it('(#280) GET 네트워크 오류는 조회 문구, 저장(POST) 네트워크 오류는 저장 확인 문구', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const read = await caught(request('GET', '/api/customers'))
    expect([read.status, read.code, read.message]).toEqual([0, NETWORK_ERROR, READ_FAILURE_MESSAGES[NETWORK_ERROR]])
    expect(read.message).not.toContain('저장')
    const save = await caught(request('POST', '/api/customers', { body: {} }))
    expect(save.message).toBe(DEFAULT_MESSAGES[NETWORK_ERROR])
  })

  it('(#280) GET 500은 서버 문구 대신 조회 문구, 저장 500은 서버 문구 그대로', async () => {
    const serverMessage = '처리 중 오류가 발생했습니다. 저장되었는지 확인한 뒤 다시 시도해 주세요.'
    fetchMock.mockImplementation(async () => jsonResponse(500, errorBody('INTERNAL_ERROR', serverMessage)))
    const read = await caught(request('GET', '/api/customers'))
    expect([read.status, read.code, read.message]).toEqual([500, 'INTERNAL_ERROR', READ_FAILURE_MESSAGES.INTERNAL_ERROR])
    const save = await caught(request('PUT', '/api/customers/1', { body: {} }))
    expect(save.message).toBe(serverMessage)
  })

  it.each([
    [403, 'FORBIDDEN', '권한이 없습니다.'],
    [404, 'NOT_FOUND', '찾을 수 없습니다.'],
    [409, 'CONFLICT', '이미 있는 항목 이름입니다.'],
  ])('(#280) GET이라도 500·네트워크 밖의 오류(%i)는 서버 문구 그대로', async (status, code, message) => {
    fetchMock.mockResolvedValue(jsonResponse(status, errorBody(code, message)))
    const e = await caught(request('GET', '/api/customers/11'))
    expect([e.status, e.code, e.message]).toEqual([status, code, message])
  })

  it('(#280) GET의 본문 없는 5xx(프록시 502 등)도 INTERNAL_ERROR 조회 문구', async () => {
    fetchMock.mockResolvedValue(new Response('<html>Bad Gateway</html>', { status: 502 }))
    const e = await caught(request('GET', '/api/home'))
    expect([e.status, e.code, e.message]).toEqual([502, 'INTERNAL_ERROR', READ_FAILURE_MESSAGES.INTERNAL_ERROR])
  })

  it('(#280) Mock 응답도 같은 해석 — GET 500은 조회 문구', async () => {
    const e = await caught(
      request('GET', '/api/home', { mock: () => ({ status: 500, body: errorBody('INTERNAL_ERROR', '서버 문구') }) }, { mockEnabled: true }),
    )
    expect(e.message).toBe(READ_FAILURE_MESSAGES.INTERNAL_ERROR)
  })

  it('오류 응답에도 다시 보내지 않는다 (fetch 1회)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, errorBody('INTERNAL_ERROR', '오류')))
    await caught(request('POST', '/api/reservations', { body: {} }))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('request — 시간 초과·본문 읽기 실패 (05 POL-125, #14)', () => {
  /** 응답하지 않는 서버 대역: signal이 끊길 때만 실제 fetch처럼 AbortError로 거절된다 (signal이 없으면 끝나지 않음) */
  function rejectOnAbort(signal: AbortSignal | null | undefined): Promise<never> {
    return new Promise((_, reject) => {
      signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
    })
  }

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('시간 초과는 10초다 (05 POL-125, 08 0.2, chagok-docs#120)', () => {
    expect(REQUEST_TIMEOUT_MS).toBe(10_000)
  })

  it('응답이 오지 않으면 REQUEST_TIMEOUT_MS 뒤에 NETWORK_ERROR(status 0)로 끝내고 다시 보내지 않는다', async () => {
    fetchMock.mockImplementation((_url: string, init: RequestInit) => rejectOnAbort(init.signal))
    let settled = false
    const result = caught(request('POST', '/api/customers', { body: { name: '정우성' } })).finally(() => { settled = true })

    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1)
    expect(settled).toBe(false)
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    const e = await result
    expect(e).toBeInstanceOf(ApiError)
    expect([e.status, e.code, e.message]).toEqual([0, NETWORK_ERROR, DEFAULT_MESSAGES[NETWORK_ERROR]])
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('헤더만 오고 본문이 멈춰도 같은 시간 초과로 NETWORK_ERROR', async () => {
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => ({
      status: 200,
      text: () => rejectOnAbort(init.signal),
    }))
    const result = caught(request('GET', '/api/customers'))
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS)
    const e = await result
    expect([e.status, e.code]).toEqual([0, NETWORK_ERROR])
  })

  it('본문 읽기(response.text())가 실패하면 TypeError가 아니라 NETWORK_ERROR(status 0)', async () => {
    const broken = new ReadableStream({ start(c) { c.error(new TypeError('network error')) } })
    fetchMock.mockResolvedValue(new Response(broken, { status: 200 }))
    const e = await caught(request('POST', '/api/customers', { body: {} }))
    expect(e).toBeInstanceOf(ApiError)
    expect([e.status, e.code]).toEqual([0, NETWORK_ERROR])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('응답을 받으면 타이머를 지운다 (뒤늦게 끊지 않음)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { success: true, data: 1, error: null }))
    await request('GET', '/api/x')
    expect(vi.getTimerCount()).toBe(0)
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false)
  })

  it('시간 초과로 끝나면 저장 잠금(submitGuard)이 풀려 사람이 다시 누를 수 있다 (POL-120·125)', async () => {
    fetchMock.mockImplementation((_url: string, init: RequestInit) => rejectOnAbort(init.signal))
    const guard = createSubmitGuard()
    const result = caught(guard.run(() => request('POST', '/api/customers', { body: {} })))
    expect(guard.isPending()).toBe(true)
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS)
    expect((await result).code).toBe(NETWORK_ERROR)
    expect(guard.isPending()).toBe(false)
  })

  it('getServerHealth도 시간 초과면 NETWORK_ERROR', async () => {
    fetchMock.mockImplementation((_url: string, init: RequestInit) => rejectOnAbort(init.signal))
    const result = caught(getServerHealth())
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS)
    expect((await result).code).toBe(NETWORK_ERROR)
  })

  it('Mock 응답은 fetch·타이머를 거치지 않는다', async () => {
    const mock = () => ({ status: 200, body: { success: true, data: 'mock', error: null } })
    expect(await request<string>('GET', '/api/x', { mock }, { mockEnabled: true })).toBe('mock')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('Mock 전환 (CONVENTIONS 7장 「Mock」)', () => {
  it('판정: 개발 모드 + VITE_USE_MOCK=true일 때만 켜진다', () => {
    expect(isMockEnabled({ DEV: true, VITE_USE_MOCK: 'true' })).toBe(true)
    expect(isMockEnabled({ DEV: false, VITE_USE_MOCK: 'true' })).toBe(false) // 운영 빌드
    expect(isMockEnabled({ DEV: true, VITE_USE_MOCK: 'false' })).toBe(false)
    expect(isMockEnabled({ DEV: true })).toBe(false)
  })

  it('켜지면 fetch 대신 Mock 응답을 같은 해석으로 처리한다 (오류도 같은 ApiError)', async () => {
    const mock = () => ({ status: 404, body: errorBody('NOT_FOUND', '찾을 수 없습니다.') })
    const e = await caught(request('GET', '/api/customers/11', { mock }, { mockEnabled: true }))
    expect(e.code).toBe('NOT_FOUND')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('꺼져 있으면 mock이 있어도 실제 fetch를 쓴다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { success: true, data: 1, error: null }))
    const mock = vi.fn(() => ({ status: 200, body: { success: true, data: 2, error: null } }))
    const data = await request<number>('GET', '/api/x', { mock }, { mockEnabled: false })
    expect(data).toBe(1)
    expect(mock).not.toHaveBeenCalled()
  })

  it('테스트 환경(vitest)의 기본 판정은 VITE_USE_MOCK이 없으므로 꺼져 있다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { success: true, data: 'real', error: null }))
    const data = await request<string>('GET', '/api/x', { mock: () => ({ status: 200, body: { success: true, data: 'mock', error: null } }) })
    expect(data).toBe('real')
  })
})

describe('parseResponse', () => {
  it('2xx라도 success가 true가 아니면 오류로 본다', () => {
    expect(() => parseResponse(200, { success: false, data: null, error: { code: 'CONFLICT', message: '중복', fieldErrors: [], details: null } }))
      .toThrowError(ApiError)
  })
})
