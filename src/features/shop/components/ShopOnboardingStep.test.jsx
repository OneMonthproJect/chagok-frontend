// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import ShopOnboardingStep from './ShopOnboardingStep.jsx'

// S-01 「사업장정보 확인」 단계 (P2-E1): 운영시간 저장 뒤 배경 67 재조회(FE1-3) — 성공하면 서버 profileCompleted대로 [시작하기]가 풀리고,
// 실패하면 폼은 그대로 두고 안내만, 저절로 다시 부르지 않는다(POL-125). 사람이 [다시 확인]을 누를 때만.

let fetchMock
let routes
let profile
let hours

const jsonResponse = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message) => jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors: [], details: null } })
const settle = async () => { for (let i = 0; i < 4; i += 1) await act(() => new Promise((r) => setTimeout(r, 0))) }
const byText = (sel, text) => Array.from(document.querySelectorAll(sel)).find((el) => el.textContent.includes(text))
const calls = (method, path) => fetchMock.mock.calls.filter(([p, init]) => p.split('?')[0] === path && (init?.method ?? 'GET') === method)
const startButton = () => byText('button', '시작하기')
const allClosed = (form) => {
  for (const box of form.querySelectorAll('tbody input[type="checkbox"]')) if (!box.closest('.shop-hours__range')) click(box)
}

beforeEach(() => {
  // 사업장정보는 다 채웠고 운영시간만 남은 사장
  profile = { shopId: 1, name: '차곡카센터', phone: '02-555-0101', ownerName: '박사장', ownerPhone: '010-1111-2222', brn: '1234567890',
    shopAddress: '서울특별시 중구 세종대로 110', profileCompleted: false, missingFields: ['businessHours'], version: 2, today: null }
  hours = { configured: false, weekdays: [], closures: [], version: 0, effectiveFrom: null }
  routes = {
    'GET /api/shop/profile': () => ok(profile),
    'GET /api/shop/business-hours': () => ok(hours),
    'PUT /api/shop/business-hours': (_, init) => {
      const body = JSON.parse(init.body)
      hours = { configured: true, weekdays: body.weekdays, closures: [], version: hours.version + 1, effectiveFrom: '2026-12-08' }
      profile = { ...profile, profileCompleted: true, missingFields: [] }
      return ok({ ...hours, conflicts: [], conflictCount: 0 })
    },
  }
  fetchMock = vi.fn((path, init) => {
    const handler = routes[`${init?.method ?? 'GET'} ${path.split('?')[0]}`]
    return handler ? handler(path, init) : fail(404, 'NOT_FOUND', '없음')
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function saveHours() {
  allClosed(document.querySelector('form[aria-label="운영시간"]'))
  click(byText('form[aria-label="운영시간"] button[type="submit"]', '저장'))
  await settle()
}

describe('S-01 사업장정보 확인 단계 — 운영시간 저장 뒤 배경 재조회 (FE1-3)', () => {
  it('재조회가 성공하면 서버 profileCompleted대로 [시작하기]가 풀린다', async () => {
    const onDone = vi.fn()
    render(<ShopOnboardingStep onDone={onDone} />)
    await settle()
    expect(startButton().disabled).toBe(true)
    await saveHours()
    expect(calls('GET', '/api/shop/profile')).toHaveLength(2) // 처음 + 저장 뒤 한 번
    expect(startButton().disabled).toBe(false)
    click(startButton())
    await settle()
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('재조회가 실패하면 폼은 그대로, 안내만 — 저절로 다시 부르지 않고 [다시 확인]을 누를 때만', async () => {
    render(<ShopOnboardingStep onDone={() => {}} />)
    await settle()
    routes['GET /api/shop/profile'] = () => Promise.reject(new TypeError('Failed to fetch'))
    await saveHours()
    expect(byText('p', '최신 사업장정보를 확인하지 못했습니다')).toBeTruthy()
    expect(document.querySelector('form[aria-label="사업장 기본 정보"]')).toBeTruthy() // 폼 유지
    expect(startButton().disabled).toBe(true)
    await settle()
    expect(calls('GET', '/api/shop/profile')).toHaveLength(2) // 자동 재전송 없음

    routes['GET /api/shop/profile'] = () => ok(profile)
    click(byText('button', '다시 확인'))
    await settle()
    expect(calls('GET', '/api/shop/profile')).toHaveLength(3)
    expect(byText('p', '최신 사업장정보를 확인하지 못했습니다')).toBeFalsy()
    expect(startButton().disabled).toBe(false)
  })
})
