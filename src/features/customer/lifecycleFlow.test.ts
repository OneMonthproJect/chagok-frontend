import { describe, expect, it } from 'vitest'
import { NETWORK_ERROR } from '@/shared/api/client'
import { LIFECYCLE_TEXT, customerActions, lifecycleErrorNotice, vehicleAction, vehicleShownInactive } from './lifecycleFlow'

// F-CUS-10 버튼·안내 (09 S-06·S-07, 08 8.5) — 서버 상태만 보고 버튼을 정하고, 이력·예약은 서버 409로 안다
describe('lifecycleFlow', () => {
  it('S-06 버튼: 활성 고객은 비활성화·삭제, 비활성 고객은 활성화, 익명화 고객은 없음 (09 S-06)', () => {
    expect(customerActions('ACTIVE')).toEqual(['deactivateCustomer', 'deleteCustomer'])
    expect(customerActions('INACTIVE')).toEqual(['activateCustomer'])
    expect(customerActions('ANONYMIZED')).toEqual([])
  })

  it('S-07 버튼: 활성 차량은 비활성화, 비활성 차량은 활성화 (09 S-07)', () => {
    expect(vehicleAction(true)).toBe('deactivateVehicle')
    expect(vehicleAction(false)).toBe('activateVehicle')
    // 09 응답에 active가 아직 없는 서버(BE#154 전)에서도 활성으로 보고 「비활성화」 — vehicleShownInactive와 같은 판단
    expect(vehicleAction(undefined)).toBe('deactivateVehicle')
  })

  it('고객이 INACTIVE면 차량 자신의 active와 관계없이 비활성으로 보인다 (08 07)', () => {
    expect(vehicleShownInactive(true, 'ACTIVE')).toBe(false)
    expect(vehicleShownInactive(false, 'ACTIVE')).toBe(true)
    expect(vehicleShownInactive(true, 'INACTIVE')).toBe(true)
    expect(vehicleShownInactive(true)).toBe(false)
    // #287 m5: 익명화 고객의 차량도 비활성으로 보인다(04 F-CUS-10 「비활성(또는 익명화) 고객의 차량은 … 이미 비활성으로 보인다」)
    expect(vehicleShownInactive(true, 'ANONYMIZED')).toBe(true)
    // active 값이 없으면 활성으로 둔다(S-05 차량 보기도 같은 판단)
    expect(vehicleShownInactive(undefined, 'ACTIVE')).toBe(false)
  })

  it('삭제만 위험 색(되돌릴 수 없음), 버튼 글자는 09 그대로', () => {
    expect(LIFECYCLE_TEXT.deleteCustomer.danger).toBe(true)
    expect(Object.values(LIFECYCLE_TEXT).filter((t) => t.danger)).toHaveLength(1)
    expect([LIFECYCLE_TEXT.deactivateCustomer.label, LIFECYCLE_TEXT.activateCustomer.label, LIFECYCLE_TEXT.deleteCustomer.label]).toEqual([
      '비활성화',
      '활성화',
      '삭제',
    ])
  })

  it('409·404는 서버 문구를 보이고 최신 상태를 다시 부른다', () => {
    for (const code of ['HAS_HISTORY', 'HAS_ACTIVE_RESERVATION', 'INVALID_STATUS_TRANSITION', 'NOT_FOUND']) {
      expect(lifecycleErrorNotice(code, 'deactivateCustomer').reload).toBe(true)
    }
    // HAS_HISTORY·HAS_ACTIVE_RESERVATION은 body를 비워 서버 문구(「비활성화를 사용해 주세요」 포함)가 아래 줄에 보인다
    expect(lifecycleErrorNotice('HAS_HISTORY', 'deleteCustomer').body).toBeUndefined()
  })

  it('차량 409 INVALID_STATUS_TRANSITION은 「고객을 먼저 활성화해 주세요」 안내 (09 S-07, 09 응답에 고객 상태가 없음)', () => {
    expect(lifecycleErrorNotice('INVALID_STATUS_TRANSITION', 'activateVehicle').body).toContain('고객을 먼저 활성화해 주세요')
    // 고객 쪽은 body를 비워 서버 문구(「지금 상태에서는 할 수 없는 변경입니다.」)가 그대로 보인다(09 S-06)
    expect(lifecycleErrorNotice('INVALID_STATUS_TRANSITION', 'activateCustomer').body).toBeUndefined()
  })

  it('응답 없음은 처리 여부를 모르므로 다시 부르거나 보내지 않는다 (POL-125)', () => {
    expect(lifecycleErrorNotice(NETWORK_ERROR, 'deleteCustomer')).toMatchObject({ tone: 'error', reload: false })
    expect(lifecycleErrorNotice('INTERNAL_ERROR', 'deleteCustomer').reload).toBe(false)
  })
})
