// 예약 소요 칸 (D-21 개정 제안 — 30분 칸 여러 개). 계약 전 임시: 필드 이름 slotCount·상한은 PM·DB 답에 따라 바뀔 수 있다
// (chagok-docs#315 issuecomment-7467942299, chagok-backend#259 issuecomment-7467942667). 상한·칸 길이는 이 파일 한 곳.
// 서버가 slotCount를 주지 않으면(이전 서버) 1칸으로 본다. 순수 함수 — 날짜·시각 문자열만 다루고 시간대 변환은 하지 않는다.

/** 한 칸 길이(분) — D-21 30분 단위 */
export const SLOT_MINUTES = 30
/** 소요 칸 상한 (제안값 4칸 = 2시간, ❓ PM 답 대기) */
export const SLOT_COUNT_MAX = 4
/** 하루 끝(분) — 예약은 그날 24:00을 넘을 수 없다 */
const DAY_MINUTES = 24 * 60

/** 고를 수 있는 칸 수 1~SLOT_COUNT_MAX */
export const SLOT_COUNTS: number[] = Array.from({ length: SLOT_COUNT_MAX }, (_, i) => i + 1)

/** 받은 값의 칸 수 (없거나 이상하면 1) */
export function slotCountOf(value: { slotCount?: number | null } | null | undefined): number {
  const n = value?.slotCount
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 ? n : 1
}

/** 칸 수가 허용 범위(정수 1~상한)인지 */
export function isValidSlotCount(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= SLOT_COUNT_MAX
}

function toMinutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

function toTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** "30분"·"1시간"·"1시간 30분" */
export function durationLabel(slotCount: number): string {
  const minutes = slotCount * SLOT_MINUTES
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest}분`
  return rest === 0 ? `${hours}시간` : `${hours}시간 ${rest}분`
}

/** 시작 시각 "HH:mm"에서 칸 수만큼 지난 끝 시각. 24:00이면 "24:00" */
export function endTimeOf(startTime: string, slotCount: number): string {
  return toTime(toMinutes(startTime) + slotCount * SLOT_MINUTES)
}

/** 끝 시각이 그날 24:00을 넘는지 */
export function crossesMidnight(startTime: string, slotCount: number): boolean {
  return toMinutes(startTime) + slotCount * SLOT_MINUTES > DAY_MINUTES
}

/** 시작 시각부터 차지하는 칸들의 시작 시각 ["10:00", "10:30", …] (24:00을 넘는 칸은 넣지 않는다) */
export function slotStarts(startTime: string, slotCount: number): string[] {
  const start = toMinutes(startTime)
  const starts: string[] = []
  for (let i = 0; i < slotCount; i += 1) {
    const m = start + i * SLOT_MINUTES
    if (m >= DAY_MINUTES) break
    starts.push(toTime(m))
  }
  return starts
}

/** 예약 일시("YYYY-MM-DDTHH:mm[:ss]")의 시각 표시. 1칸이면 "10:00", 여러 칸이면 "10:00~11:30" */
export function timeRangeText(reservedAt: string, slotCount: number): string {
  const start = reservedAt.slice(11, 16)
  return slotCount > 1 ? `${start}~${endTimeOf(start, slotCount)}` : start
}

/** 같은 날 두 예약의 시간이 겹치는지 (끝이 다른 쪽 시작과 같으면 겹치지 않음). 날짜가 다르면 false */
export function overlaps(aAt: string, aCount: number, bAt: string, bCount: number): boolean {
  if (aAt.slice(0, 10) !== bAt.slice(0, 10)) return false
  const aStart = toMinutes(aAt.slice(11, 16))
  const bStart = toMinutes(bAt.slice(11, 16))
  return aStart < bStart + bCount * SLOT_MINUTES && bStart < aStart + aCount * SLOT_MINUTES
}
