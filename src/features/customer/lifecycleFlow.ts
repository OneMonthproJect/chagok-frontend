// 고객·차량 비활성화·활성화·삭제(F-CUS-10, 08 8.5 43~47, 09 S-05·S-06·S-07)의 버튼·문구·판단. 화면 없이 테스트하도록 순수 함수로 둔다.
// - 사장만 버튼을 본다(06 2장). 역할은 pages가 03(useMe)으로 정해 넘긴다(features끼리 import하지 않음).
// - 버튼 종류는 서버가 준 상태(07 status·vehicles[].active, 09 active)만 보고 정한다. 이력 유무·유효 예약은 화면이 판단하지 않고 서버 409로 안다.
// - 409는 서버 문구(08 0.3 ErrorCode message)를 그대로 보이고 최신 상태를 다시 불러온다(09 S-06 「409는 08 8.5의 문구를 그대로」).
// 💡 확인 대화상자 제목·설명, 완료 안내는 09에 원문이 없어 04 F-CUS-10·08 8.5 내용으로 만든 제안값이다(#134).

import { NETWORK_ERROR } from '@/shared/api/client'
import type { CustomerStatus } from './types'

export type LifecycleAction = 'deactivateCustomer' | 'activateCustomer' | 'deleteCustomer' | 'deactivateVehicle' | 'activateVehicle'

/** 09 0장 보조 표시 「비활성」(P1) 꼬리표, 09 S-05 「비활성 포함」 토글 */
export const INACTIVE_TAG = '비활성'
export const INCLUDE_INACTIVE_LABEL = '비활성 포함'
/** 09 S-07 「비활성 고객·차량에는 예약·방문 기록 버튼을 막는다」의 안내 💡 */
export const INACTIVE_VEHICLE_NOTE = '비활성 차량은 예약·방문 기록을 할 수 없습니다. 먼저 활성화해 주세요.'

interface ActionText {
  label: string
  title: string
  description: string
  confirmLabel: string
  done: string
  /** 되돌릴 수 없는 일(삭제)만 위험 색 */
  danger: boolean
}

export const LIFECYCLE_TEXT: Record<LifecycleAction, ActionText> = {
  deactivateCustomer: {
    label: '비활성화',
    title: '이 고객을 비활성화할까요?',
    description: '고객 목록 기본 화면과 재점검 대상에서 빠지고, 새 예약·방문 기록·차량 추가를 할 수 없습니다. 정비 이력은 그대로 남고 다시 활성화할 수 있습니다.',
    confirmLabel: '비활성화',
    done: '고객을 비활성화했습니다.',
    danger: false,
  },
  activateCustomer: {
    label: '활성화',
    title: '이 고객을 다시 활성화할까요?',
    description: '고객 목록과 재점검 대상에 다시 나옵니다. 따로 비활성화한 차량은 비활성으로 남습니다.',
    confirmLabel: '활성화',
    done: '고객을 활성화했습니다.',
    danger: false,
  },
  deleteCustomer: {
    label: '삭제',
    title: '이 고객을 삭제할까요?',
    description: '삭제는 되돌릴 수 없습니다. 정비 기록·예약·연락 기록이 하나라도 있으면 삭제되지 않으니 비활성화를 사용해 주세요.',
    confirmLabel: '삭제',
    done: '고객을 삭제했습니다.',
    danger: true,
  },
  deactivateVehicle: {
    label: '비활성화',
    title: '이 차량을 비활성화할까요?',
    description: '재점검 대상에서 빠지고, 새 예약·방문 기록을 할 수 없습니다. 정비 이력은 그대로 남고 다시 활성화할 수 있습니다.',
    confirmLabel: '비활성화',
    done: '차량을 비활성화했습니다.',
    danger: false,
  },
  activateVehicle: {
    label: '활성화',
    title: '이 차량을 다시 활성화할까요?',
    description: '재점검 대상에 다시 나오고 예약·방문 기록을 할 수 있습니다.',
    confirmLabel: '활성화',
    done: '차량을 활성화했습니다.',
    danger: false,
  },
}

/** 09 S-06: 활성 고객은 「비활성화」·「삭제」, 비활성 고객은 「활성화」, 익명화 고객은 버튼 없음 */
export function customerActions(status: CustomerStatus): LifecycleAction[] {
  if (status === 'ACTIVE') return ['deactivateCustomer', 'deleteCustomer']
  if (status === 'INACTIVE') return ['activateCustomer']
  return []
}

/** 09 S-07: 활성 차량은 「비활성화」, 비활성 차량은 「활성화」. active가 false일 때만 비활성(값이 없으면 활성 — vehicleShownInactive와 같게) */
export function vehicleAction(active: boolean | undefined): LifecycleAction {
  return active === false ? 'activateVehicle' : 'deactivateVehicle'
}

/**
 * 차량을 「비활성」으로 보일지 — S-05 차량 보기·S-06 차량 카드가 이 한 곳을 쓴다(CONVENTIONS 11장, chagok-frontend#287 m5).
 * 고객이 ACTIVE가 아니면(INACTIVE·ANONYMIZED) 차량 자신의 active와 관계없이 비활성으로 보인다
 * (04 F-CUS-10 「비활성(또는 익명화) 고객의 차량은 … 고객 상태를 따르므로 이미 비활성으로 보인다」, 08 8.5 46행).
 * active가 false일 때만 차량 비활성, 값이 없으면 활성으로 둔다. 고객 상태를 모르면(undefined) 차량 값만 본다.
 */
export function vehicleShownInactive(active: boolean | undefined, customerStatus?: CustomerStatus): boolean {
  return active === false || (customerStatus !== undefined && customerStatus !== 'ACTIVE')
}

export interface LifecycleNotice {
  title: string
  /** undefined면 ErrorNotice가 서버 문구(error.message)를 아래 줄에 보인다 */
  body?: string
  tone: 'warn' | 'error'
  /** 07·09를 다시 불러 최신 상태를 보일지. 요청은 자동으로 다시 보내지 않는다(POL-125) */
  reload: boolean
}

const isVehicle = (action: LifecycleAction) => action === 'deactivateVehicle' || action === 'activateVehicle'

/** 43~47 실패 → 안내. 409·404는 최신 상태를 다시 불러오고, 응답 없음은 처리 여부를 모르므로 사람이 확인하게 한다 */
export function lifecycleErrorNotice(code: string, action: LifecycleAction): LifecycleNotice {
  switch (code) {
    case 'HAS_HISTORY': // 45, 09 S-06 「비활성화를 사용해 주세요」 — 서버 문구에 들어 있다
      return { title: '이력이 있어 삭제할 수 없습니다.', tone: 'warn', reload: true }
    case 'HAS_ACTIVE_RESERVATION': // 43·46
      return { title: '유효한 예약이 있어 비활성화할 수 없습니다.', tone: 'warn', reload: true }
    case 'INVALID_STATUS_TRANSITION':
      // 46·47은 고객이 ACTIVE가 아닐 때도 이 코드다. 09 응답에 고객 상태가 없어 미리 막지 못하므로 여기서 안내한다(09 S-07)
      return isVehicle(action)
        ? { title: '차량 상태를 바꿀 수 없습니다.', body: '고객이 비활성이면 고객을 먼저 활성화해 주세요. 최신 상태를 다시 불러옵니다.', tone: 'warn', reload: true }
        : { title: '고객 상태를 바꿀 수 없습니다.', tone: 'warn', reload: true } // body 없음 → 서버 문구가 아래 줄에
    case 'NOT_FOUND':
      return { title: '찾을 수 없습니다.', tone: 'error', reload: true }
    case NETWORK_ERROR:
      return { title: '처리됐는지 확인하지 못했습니다.', body: '화면을 다시 불러와 상태를 확인한 뒤 필요하면 다시 시도해 주세요.', tone: 'error', reload: false }
    default:
      return { title: '처리하지 못했습니다.', tone: 'error', reload: false }
  }
}
