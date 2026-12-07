import { describe, expect, it } from 'vitest'
import { otherTabLogoutState, unauthorizedState } from '@/app/unauthorizedState'

// 401 → 로그인 화면으로 넘기는 state (D-68): 다시 로그인하면 원래 화면으로 돌아가게 from을 넘긴다
describe('unauthorizedState', () => {
  it('401이 난 화면을 from으로(쿼리 포함), reason은 expired', () => {
    expect(unauthorizedState({ pathname: '/customers/3', search: '?tab=car' }, '/login'))
      .toEqual({ reason: 'expired', from: '/customers/3?tab=car' })
  })

  it('로그인 화면에서 난 401이면 from 없이', () => {
    expect(unauthorizedState({ pathname: '/login', search: '' }, '/login')).toEqual({ reason: 'expired' })
  })

  it('앞선 401·다른 탭 로그아웃으로 이미 로그인 화면이면 그 state(안내·from)를 그대로 둔다 (늦게 온 401)', () => {
    expect(unauthorizedState({ pathname: '/login', state: { reason: 'expired', from: '/customers?q=kim' } }, '/login'))
      .toEqual({ reason: 'expired', from: '/customers?q=kim' })
    expect(unauthorizedState({ pathname: '/login', state: { reason: 'other-tab-logout', from: '/vehicles/3' } }, '/login'))
      .toEqual({ reason: 'other-tab-logout', from: '/vehicles/3' })
    expect(unauthorizedState({ pathname: '/login', state: { reason: 'other-tab-logout' } }, '/login'))
      .toEqual({ reason: 'other-tab-logout' })
  })

  it('로그인 화면의 다른 state(단계 안내·이상한 값)는 이어받지 않고 from 없이 expired', () => {
    expect(unauthorizedState({ pathname: '/login', state: { reason: 'onboarding' } }, '/login')).toEqual({ reason: 'expired' })
    expect(unauthorizedState({ pathname: '/login', state: { reason: 'inactive' } }, '/login')).toEqual({ reason: 'expired' })
    expect(unauthorizedState({ pathname: '/login', state: { reason: 'suspended' } }, '/login')).toEqual({ reason: 'expired' })
    expect(unauthorizedState({ pathname: '/login', state: { reason: 'expired', from: 42 } }, '/login')).toEqual({ reason: 'expired' })
    expect(unauthorizedState({ pathname: '/login', state: 'x' }, '/login')).toEqual({ reason: 'expired' })
  })

  it('로그인 화면이 아니면 지금 화면의 state와 관계없이 from = 지금 화면', () => {
    expect(unauthorizedState({ pathname: '/customers', search: '', state: { reason: 'expired', from: '/old' } }, '/login'))
      .toEqual({ reason: 'expired', from: '/customers' })
  })

  it('(P1) 403 ACCOUNT_INACTIVE는 from 없이 reason inactive (쓸 수 없는 계정, 09 S-01)', () => {
    expect(unauthorizedState({ pathname: '/customers/3', search: '?tab=car' }, '/login', 'inactive')).toEqual({ reason: 'inactive' })
  })

  it('(P2 S6) 403 SHOP_SUSPENDED는 from 없이 reason suspended, 로그인 화면에서 난 것이어도 그대로 (09 S-01)', () => {
    expect(unauthorizedState({ pathname: '/customers/3', search: '?tab=car' }, '/login', 'suspended')).toEqual({ reason: 'suspended' })
    expect(unauthorizedState({ pathname: '/login' }, '/login', 'suspended')).toEqual({ reason: 'suspended' })
  })

  it('(P1) 403 단계 코드는 from 없이 reason onboarding (단계를 마치면 S-02, 09 S-01)', () => {
    expect(unauthorizedState({ pathname: '/customers/3', search: '' }, '/login', 'onboarding')).toEqual({ reason: 'onboarding' })
  })

  it('(#285) 이미 로그인 화면이면 단계 403은 null(이동하지 않음) — 새 이동이 입력 중인 단계 폼을 비우지 않게', () => {
    expect(unauthorizedState({ pathname: '/login', state: { reason: 'onboarding' } }, '/login', 'onboarding')).toBeNull()
    expect(unauthorizedState({ pathname: '/login' }, '/login', 'onboarding')).toBeNull()
  })
})

describe('otherTabLogoutState (D-90)', () => {
  it('다른 탭 로그아웃: reason other-tab-logout, from = 지금 화면(쿼리 포함). 로그인 화면이면 from 없음', () => {
    expect(otherTabLogoutState({ pathname: '/customers', search: '?q=kim' }, '/login'))
      .toEqual({ reason: 'other-tab-logout', from: '/customers?q=kim' })
    expect(otherTabLogoutState({ pathname: '/login' }, '/login')).toEqual({ reason: 'other-tab-logout' })
  })
})
