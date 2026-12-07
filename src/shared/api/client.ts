// 모든 HTTP 요청은 이 파일에서만 보낸다 (CONVENTIONS 7장). 화면은 features/*/api.ts를 거친다.
// 응답 해석: 08 0.2 공통 응답 { success, data, error }. 오류 처리: 05 POL-120~129, 08 0.2 표.
// - 성공이면 data를 돌려주고, 실패면 ApiError를 던진다. 화면은 ApiError.code로 갈라 처리한다.
// - 401 AUTH_REQUIRED: 토큰을 지우고 onUnauthorized 구독자(app의 로그인 가드)에게 'expired'로 알린다. 라우터는 모른다.
//   아래 403 세 가지와 함께, 보낸 토큰이 지금 토큰과 같을 때만 지우고 알린다 — 늦게 온 응답이 새로 로그인한 계정의 토큰을 지우지 않게 (#285).
// - (P1) 계정 상태 403 세 가지 (08 0.2 표·0.6, 09 S-01 「단계 가드」). 공통 403 안내가 아니라 S-01로 보낸다:
//   ACCOUNT_INACTIVE → 토큰을 지우고 'inactive'. (P2 S6) SHOP_SUSPENDED(정지 정비소) → 토큰을 지우고 'suspended'. PASSWORD_CHANGE_REQUIRED·TERMS_AGREEMENT_REQUIRED·(P2-E1) SHOP_PROFILE_REQUIRED → 토큰은 그대로 두고 'onboarding'
//   (같은 토큰으로 03을 다시 불러 남은 단계를 보인다). 어느 경우든 ApiError는 그대로 던진다(화면의 입력값 유지, POL-122).
//   단, 03 자신(onboardingAllowed)의 단계 403은 보내지 않는다 — S-01↔03 반복 이동 방지(RequestOptions.onboardingAllowed).
// - 자동으로 다시 보내지 않는다 (POL-125). 재시도는 사람이 한다.
// - 응답 없음·시간 초과(REQUEST_TIMEOUT_MS)·본문 읽기 실패는 ApiError{status 0, NETWORK_ERROR} (POL-125, #14).
// - 일시 문자열("2026-11-24T10:00:00")은 바꾸지 않고 그대로 넘긴다 (08 0.1).
// - Mock(CONVENTIONS 7장 「Mock」): 판정은 isMockEnabled 한 곳. 실제 응답과 Mock 응답이 같은 해석(parseResponse)을 거친다.
//   Mock 응답은 호출하는 features/*/api.ts가 넘긴다(shared는 features를 import하지 않음).

import { clearToken, getToken } from '@/shared/lib/tokenStore'

const BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? ''

/** 08 0.2 error.fieldErrors 한 줄 */
export interface FieldError {
  field: string
  reason: string
}

/** 08 0.2 공통 응답 */
export interface ApiEnvelope<T> {
  success: boolean
  data: T | null
  error: {
    code: string
    message: string
    fieldErrors: FieldError[]
    details: Record<string, unknown> | null
  } | null
}

/** 08 0.3 코드 + 네트워크 오류(응답 없음, POL-125) */
export type ErrorCode = string
export const NETWORK_ERROR = 'NETWORK_ERROR'

/** 응답 본문에 message가 없을 때만 쓰는 기본 문구 (05 POL-121~129) */
export const DEFAULT_MESSAGES: Record<string, string> = {
  INVALID_INPUT: '입력값을 확인해 주세요.',
  AUTH_REQUIRED: '로그인이 필요합니다. 다시 로그인해 주세요.',
  FORBIDDEN: '권한이 없습니다.',
  NOT_FOUND: '찾을 수 없습니다.',
  INTERNAL_ERROR: '일시적인 오류가 발생했습니다. 입력한 내용은 그대로 있습니다.',
  [NETWORK_ERROR]: '서버에 연결하지 못했습니다. 저장됐는지 목록에서 확인한 뒤 다시 시도해 주세요.',
}

/**
 * 조회(GET)가 500·네트워크 오류로 실패했을 때의 문구 (chagok-frontend#280).
 * 「저장됐는지 확인」·「입력한 내용은 그대로」는 저장 요청의 처리라(05 POL-125·129, 08 0.2, 09 0장) 조회 실패에는 맞지 않는다.
 * 새 문구를 만들지 않고 위 기본 문구의 앞부분만 쓴다(RouteErrorPage·03 가드와 같은 방식).
 * 500은 서버 문구(ErrorCode.INTERNAL_ERROR, 「입력한 내용은 그대로」처럼 저장 화면 기준 — chagok-backend#280)도 조회에서는 이 문구로 바꾼다. 저장 요청은 그대로 둔다.
 */
export const READ_FAILURE_MESSAGES: Record<string, string> = {
  INTERNAL_ERROR: '일시적인 오류가 발생했습니다.',
  [NETWORK_ERROR]: '서버에 연결하지 못했습니다.',
}

/** 본문이 08 모양이 아닐 때 HTTP 상태로 정하는 코드 */
const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: 'INVALID_INPUT',
  401: 'AUTH_REQUIRED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
}

export class ApiError extends Error {
  readonly status: number // 응답 없음(네트워크 오류)은 0
  readonly code: ErrorCode
  readonly fieldErrors: FieldError[] // INVALID_INPUT일 때만 채워짐, 그 밖에는 []
  readonly details: Record<string, unknown> | null // 예: RESERVATION_ACTIVE_EXISTS의 { reservationId }

  constructor(status: number, code: ErrorCode, message: string, fieldErrors: FieldError[] = [], details: Record<string, unknown> | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
    this.details = details
  }
}

// ---- 로그인 화면(S-01)으로 보내는 알림 (app의 로그인 가드가 구독) ----
/** expired: 401 AUTH_REQUIRED · inactive: 403 ACCOUNT_INACTIVE · suspended: 403 SHOP_SUSPENDED · onboarding: 403 PASSWORD_CHANGE_REQUIRED·TERMS_AGREEMENT_REQUIRED·SHOP_PROFILE_REQUIRED */
export type AuthRedirectReason = 'expired' | 'inactive' | 'suspended' | 'onboarding'
type UnauthorizedListener = (reason: AuthRedirectReason) => void
const unauthorizedListeners = new Set<UnauthorizedListener>()

/** 08 0.6 계정 상태 확인에서 남은 단계를 알리는 403 코드 */
// (P2-E1) SHOP_PROFILE_REQUIRED = 08 0.6 새 5번(사장 사업장 필수정보 미완료, chagok-docs#335 issuecomment-7382745373) — 같은 방식으로 S-01 단계로
//   S-01 5번 단계가 부르는 67~70·73에는 onboardingAllowed를 주지 않는다 — 단계 도중 PASSWORD_CHANGE_REQUIRED 같은 403이 오면 S-01로 가야 해서다.
//   그 API들이 SHOP_PROFILE_REQUIRED를 내지 않는 근거는 서버 허용 목록(03·67·68·69·70·73, chagok-backend AccountStatusFilterTest·X23)이고,
//   화면 쪽은 LoginPage.test 「허용 6개 안」 단언이 지킨다. 허용 목록은 FE·BE 한쪽만 바꾸지 않는다(어긋나면 S-01 재이동이 반복된다, dyk816 FE#236 사후 리뷰, #275).
const ONBOARDING_CODES: ReadonlySet<string> = new Set(['PASSWORD_CHANGE_REQUIRED', 'TERMS_AGREEMENT_REQUIRED', 'SHOP_PROFILE_REQUIRED'])

/** S-01로 보낼 응답이면 그 이유, 아니면 null. LOGIN_FAILED(401)·FORBIDDEN(403)은 화면이 직접 보여 준다 (08 0.3) */
function authRedirectReason(status: number, code: ErrorCode): AuthRedirectReason | null {
  if (status === 401 && code === 'AUTH_REQUIRED') return 'expired'
  if (status === 403 && code === 'ACCOUNT_INACTIVE') return 'inactive'
  if (status === 403 && code === 'SHOP_SUSPENDED') return 'suspended'
  if (status === 403 && ONBOARDING_CODES.has(code)) return 'onboarding'
  return null
}

/** 401 AUTH_REQUIRED·(P1) 계정 상태 403 세 가지가 오면 이유와 함께 부른다. 반환값을 부르면 구독을 끊는다. */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener)
  return () => {
    unauthorizedListeners.delete(listener)
  }
}

// ---- Mock 판정 (한 곳) ----
interface MockEnv {
  DEV: boolean
  VITE_USE_MOCK?: string
}

/** 판정 규칙: 개발 서버에서 VITE_USE_MOCK=true일 때만 켜진다. 운영 빌드(vite build)는 DEV가 false라 항상 꺼진다. */
export function isMockEnabled(env: MockEnv): boolean {
  return env.DEV === true && env.VITE_USE_MOCK === 'true'
}

/**
 * 이 앱에서 Mock을 쓰는지. `import.meta.env.DEV`는 빌드 때 상수로 바뀌므로 운영 빌드에서는 false로 고정된다.
 * features/<도메인>/api.ts는 `mock: MOCK_ENABLED ? () => import('./mocks').then(...) : undefined`처럼 써서
 * 운영 번들에 mocks/가 들어가지 않게 한다.
 */
export const MOCK_ENABLED: boolean = isMockEnabled({
  DEV: import.meta.env.DEV,
  VITE_USE_MOCK: import.meta.env.VITE_USE_MOCK,
})

/** features/<도메인>/api.ts가 넘기는 Mock 응답: HTTP 상태와 08 0.2 본문 */
export interface MockResponse {
  status: number
  body: unknown
}

export interface RequestOptions {
  body?: unknown
  /** 개발용 Mock 응답. MOCK_ENABLED일 때만 쓰인다 (CONVENTIONS 7장) */
  mock?: () => MockResponse | Promise<MockResponse>
  /**
   * (P1) 08 0.6에서 남은 단계가 있어도 부를 수 있는 03 `GET /api/me`만 켠다(features/auth의 getMe).
   * 켜면 403 PASSWORD_CHANGE_REQUIRED·TERMS_AGREEMENT_REQUIRED·SHOP_PROFILE_REQUIRED가 와도 S-01로 보내지 않고 ApiError만 던진다.
   * 03은 단계를 읽는 API라 여기서 단계 403이 오면 서버 응답이 엇갈린 것이고, S-01로 보내면 S-01이 03을 다시 불러
   * 이동이 끝없이 반복된다. 401 AUTH_REQUIRED·403 ACCOUNT_INACTIVE·SHOP_SUSPENDED는 켜도 그대로 처리한다.
   */
  onboardingAllowed?: boolean
}

/** parseResponse가 쓰는 요청 정보 (RequestOptions 중 응답 해석에 필요한 것만 + 조회인지 가르는 method, #280) */
export type ParseOptions = Pick<RequestOptions, 'onboardingAllowed'> & { method?: HttpMethod }

interface RequestConfig {
  /** 테스트에서만 바꾼다. 기본은 MOCK_ENABLED */
  mockEnabled?: boolean
}

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

/**
 * 응답 하나를 해석한다. 실제 응답과 Mock 응답이 모두 이 함수를 거친다.
 * sentToken: 이 요청에 실어 보낸 토큰(없이 보냈으면 null). 모르면(Mock 응답) 넘기지 않는다
 */
export function parseResponse<T>(status: number, body: unknown, options: ParseOptions = {}, sentToken?: string | null): T {
  const envelope = isEnvelope(body) ? body : null

  if (status >= 200 && status < 300 && envelope?.success === true) {
    return envelope.data as T
  }

  const error = envelope?.error ?? null
  const code: ErrorCode = error?.code ?? CODE_BY_STATUS[status] ?? 'INTERNAL_ERROR'
  // 조회 실패 문구(#280)는 method가 GET일 때만. request()는 늘 method를 넘긴다.
  // 직접 부르며 method를 빼면 서버 문구를 그대로 쓴다(send()는 fetch 기본값을 따라 method 없음 = GET, getServerHealth만 해당).
  const readFailure = options.method === 'GET' ? READ_FAILURE_MESSAGES[code] : undefined
  const message = readFailure || error?.message || DEFAULT_MESSAGES[code] || DEFAULT_MESSAGES.INTERNAL_ERROR
  const fieldErrors = Array.isArray(error?.fieldErrors) ? error.fieldErrors : []
  const details = error?.details ?? null

  // 토큰 없음·만료·위조, (P1) 계정 상태 403만 로그인 화면으로. 남은 단계(onboarding)는 같은 토큰을 계속 쓰므로 지우지 않는다 (08 0.6)
  // 03(onboardingAllowed)의 단계 403은 알리지 않는다 — 위 RequestOptions.onboardingAllowed 설명(반복 이동 방지)
  // 보낸 토큰이 지금 토큰과 다르면(응답을 기다리는 사이 로그아웃·다른 계정 로그인) 앞 토큰의 응답이므로 지우지도 알리지도 않는다 (#285).
  // sentToken이 undefined(Mock 응답·직접 호출)면 보낸 토큰을 모르므로 예전처럼 처리한다
  const redirect = authRedirectReason(status, code)
  const stale = sentToken !== undefined && getToken() !== sentToken
  if (redirect !== null && !stale && !(redirect === 'onboarding' && options.onboardingAllowed === true)) {
    if (redirect !== 'onboarding') clearToken()
    unauthorizedListeners.forEach((listener) => listener(redirect))
  }

  throw new ApiError(status, code, message, fieldErrors, details)
}

// 쓰기 요청(GET이 아닌 것)이 성공하면 부른다 — 서버 상태 캐시(shared/api/queryClient)가 "이제 오래된 값"으로 표시하는 데 쓴다.
// 실패한 쓰기는 알리지 않는다(서버 값이 바뀌지 않았으므로). 알림 처리기가 예외를 던져도 요청 결과에는 영향이 없다
const writeListeners = new Set<(method: HttpMethod, path: string) => void>()

/** 쓰기 요청이 성공할 때마다 부른다. 반환값을 부르면 구독을 끊는다 */
export function onWriteSuccess(listener: (method: HttpMethod, path: string) => void): () => void {
  writeListeners.add(listener)
  return () => {
    writeListeners.delete(listener)
  }
}

function notifyWrite(method: HttpMethod, path: string): void {
  if (method === 'GET') return
  writeListeners.forEach((listener) => {
    try {
      listener(method, path)
    } catch {
      // 알림 실패는 무시한다
    }
  })
}

/**
 * 08 API 하나를 부른다. 성공이면 data, 실패면 ApiError.
 * 예: request<Customer>('GET', '/api/customers/1', { mock: () => mockCustomer(1) })
 */
export async function request<T>(
  method: HttpMethod,
  path: string,
  options: RequestOptions = {},
  config: RequestConfig = {},
): Promise<T> {
  const mockEnabled = config.mockEnabled ?? MOCK_ENABLED
  if (options.mock && mockEnabled) {
    const { status, body } = await options.mock()
    const data = parseResponse<T>(status, body, { ...options, method })
    notifyWrite(method, path)
    return data
  }

  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  const { status, body } = await send(`${BASE_URL}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const data = parseResponse<T>(status, body, { ...options, method }, token)
  notifyWrite(method, path)
  return data
}

/** 서버 확인용 (`/actuator/health`는 08 공통 응답이 아니라 { status }만 준다). 인증 없이 부른다. */
export async function getServerHealth(): Promise<string> {
  const { status, body } = await send(`${BASE_URL}/actuator/health`, { headers: { Accept: 'application/json' } })
  return (body as { status?: string } | null)?.status ?? `HTTP ${status}`
}

/**
 * 요청 하나의 시간 초과(밀리초). 요청 시작부터 응답 본문 읽기 완료까지를 센다.
 * 근거: 05 POL-125, 08 0.2 「네트워크 오류·응답 없음」 — 10초 (chagok-docs#120)
 */
export const REQUEST_TIMEOUT_MS = 10_000

/**
 * fetch 한 번 + 본문 읽기. 응답 없음·시간 초과·본문 읽기 실패는 모두 ApiError{0, NETWORK_ERROR}로 끝낸다 (POL-125).
 * 서버가 받았는지 알 수 없으므로 다시 보내지 않는다. 저장됐는지는 사람이 목록·이력에서 확인한다.
 * 조회(GET, method를 주지 않으면 GET)는 저장 확인 문장이 없는 READ_FAILURE_MESSAGES 문구 (#280).
 */
async function send(url: string, init: RequestInit): Promise<{ status: number; body: unknown }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(url, { ...init, signal: controller.signal })
    return { status: response.status, body: await readJson(response) }
  } catch {
    const read = (init.method ?? 'GET') === 'GET'
    throw new ApiError(0, NETWORK_ERROR, read ? READ_FAILURE_MESSAGES[NETWORK_ERROR] : DEFAULT_MESSAGES[NETWORK_ERROR])
  } finally {
    clearTimeout(timer)
  }
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null // JSON이 아닌 응답(프록시 오류 페이지 등): 상태 코드로만 판단
  }
}

function isEnvelope(body: unknown): body is ApiEnvelope<unknown> {
  return typeof body === 'object' && body !== null && 'success' in body
}
