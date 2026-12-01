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

  it('(P1) 403 ACCOUNT_INACTIVE는 from 없이 reason inactive (쓸 수 없는 계정, 09 S-01)', () => {
    expect(unauthorizedState({ pathname: '/customers/3', search: '?tab=car' }, '/login', 'inactive')).toEqual({ reason: 'inactive' })
  })

  it('(P1) 403 단계 코드는 from 없이 reason onboarding (단계를 마치면 S-02, 09 S-01)', () => {
    expect(unauthorizedState({ pathname: '/customers/3', search: '' }, '/login', 'onboarding')).toEqual({ reason: 'onboarding' })
  })
})

describe('otherTabLogoutState (D-90)', () => {
  it('다른 탭 로그아웃: reason other-tab-logout, from = 지금 화면(쿼리 포함). 로그인 화면이면 from 없음', () => {
    expect(otherTabLogoutState({ pathname: '/customers', search: '?q=kim' }, '/login'))
      .toEqual({ reason: 'other-tab-logout', from: '/customers?q=kim' })
    expect(otherTabLogoutState({ pathname: '/login' }, '/login')).toEqual({ reason: 'other-tab-logout' })
  })
})
