// 사장 아침 알림 (F-NTF-01, 04 9장, D-59, 09 S-09, chagok-frontend#115).
// - 알림 시각과 켜짐 여부는 이 브라우저(localStorage)에만 저장한다. 서버·DB·API가 없다(다른 기기에서는 다시 설정).
// - 탭이 열려 있는 동안 하루 1회, 서울 기준 설정 시각이 지나면 「오늘 연락할 고객 N명」(API 04 todayContactCount). 0명이면 생략.
// - 저장소를 쓸 수 없는 브라우저(사생활 보호 모드 등)에서도 화면이 깨지지 않는다: 읽기는 기본값, 쓰기는 false를 돌려준다.
// 판단은 순수 함수로 두고(아래), 브라우저 API(Notification·localStorage)는 이 파일 안의 얇은 함수만 만진다.

/** 저장 키 — 로그인 토큰(tokenStore)과 다른 키. 토큰·개인정보는 넣지 않는다 */
export const MORNING_ALERT_KEY = 'chagok.morningAlert'
/** 기본 알림 시각 💡 — 04·09에 기본값이 없다 ❓ (영업 시작 전 확인용으로 08:00) */
export const DEFAULT_ALERT_TIME = '08:00'

export interface MorningAlertSettings {
  enabled: boolean
  /** 서울 기준 HH:MM (24시간) */
  time: string
  /** 마지막으로 알림을 판단한(보냈거나 0명이라 생략한) 서울 날짜 YYYY-MM-DD */
  lastCheckedDate: string | null
}

export const DEFAULT_SETTINGS: MorningAlertSettings = { enabled: false, time: DEFAULT_ALERT_TIME, lastCheckedDate: null }

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

export function isValidAlertTime(value: unknown): value is string {
  return typeof value === 'string' && TIME.test(value)
}

/** 저장된 글자 → 설정. 깨졌거나 모양이 다르면 그 칸만 기본값 */
export function parseSettings(raw: string | null): MorningAlertSettings {
  if (!raw) return { ...DEFAULT_SETTINGS }
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof MorningAlertSettings, unknown>>
    return {
      enabled: v.enabled === true,
      time: isValidAlertTime(v.time) ? v.time : DEFAULT_ALERT_TIME,
      lastCheckedDate: typeof v.lastCheckedDate === 'string' && DATE.test(v.lastCheckedDate) ? v.lastCheckedDate : null,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

/**
 * 지금 알림을 판단할 차례인가: 켜짐 + 알림 허용 + 오늘 아직 판단 안 함 + 서울 시각이 설정 시각 이후.
 * 탭을 설정 시각 뒤에 열었어도 그날 한 번은 알린다(「탭이 열려 있는 동안 하루 1회」).
 */
export function isAlertDue(settings: MorningAlertSettings, permission: NotificationPermission | 'unsupported', today: string, nowTime: string): boolean {
  return settings.enabled && permission === 'granted' && settings.lastCheckedDate !== today && nowTime >= settings.time
}

/** 알림 문구 (04 F-NTF-01). 0명이면 null(알리지 않음) */
export function alertMessage(todayContactCount: number): string | null {
  return todayContactCount > 0 ? `오늘 연락할 고객 ${todayContactCount}명` : null
}

// ---- 브라우저 API (얇게) ----

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function loadSettings(): MorningAlertSettings {
  try {
    return parseSettings(storage()?.getItem(MORNING_ALERT_KEY) ?? null)
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

/** 저장했으면 true. 저장소를 쓸 수 없으면 false(화면이 안내) */
export function saveSettings(settings: MorningAlertSettings): boolean {
  try {
    const s = storage()
    if (!s) return false
    s.setItem(MORNING_ALERT_KEY, JSON.stringify(settings))
    return true
  } catch {
    return false
  }
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

/** 브라우저에 알림 허용을 묻는다. 지원하지 않으면 'unsupported' */
export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof Notification === 'undefined') return 'unsupported'
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission
  }
}
