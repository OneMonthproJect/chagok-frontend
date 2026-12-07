// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import ShopProfileTab from './ShopProfileTab.jsx'
import ShopTodayInfo from './ShopTodayInfo.jsx'

// S-09 「사업장정보」 탭 (P2-E1 67~72, 계약 chagok-docs#335 issuecomment-7382745373): 관리자 값을 기본으로, 누락 안내(서버 그대로),
// 저장 성공·400 칸 오류·409 다시 불러오기(입력값 유지·자동 재전송 없음), 운영시간 저장 뒤 충돌 예약은 안내만, BRN 조회 불가 안내.

let fetchMock
let routes
let profile
let hours

const jsonResponse = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
const ok = (data) => jsonResponse(200, { success: true, data, error: null })
const fail = (status, code, message, fieldErrors = []) => jsonResponse(status, { success: false, data: null, error: { code, message, fieldErrors, details: null } })
const settle = async () => { for (let i = 0; i < 4; i += 1) await act(() => new Promise((r) => setTimeout(r, 0))) }
const byText = (sel, text) => Array.from(document.querySelectorAll(sel)).find((el) => el.textContent.includes(text))
const inputByLabel = (text) => {
  const label = Array.from(document.querySelectorAll('label')).find((l) => l.textContent.startsWith(text))
  return document.getElementById(label.getAttribute('for'))
}
function type(el, value) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const calls = (method, path) => fetchMock.mock.calls.filter(([p, init]) => p.split('?')[0] === path && (init?.method ?? 'GET') === method)

beforeEach(() => {
  profile = { shopId: 1, name: '차곡카센터', phone: '02-555-0101', ownerName: null, ownerPhone: null, brn: '1234567890', shopAddress: '',
    profileCompleted: false, missingFields: ['ownerName', 'ownerPhone', 'shopAddress', 'businessHours'], version: 0, today: null }
  hours = { configured: false, weekdays: [], closures: [], version: 0, effectiveFrom: null }
  routes = {
    'GET /api/shop/profile': () => ok(profile),
    'GET /api/shop/business-hours': () => ok(hours),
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

async function renderTab() {
  render(<ShopProfileTab />)
  await settle()
}

function fillOwner() {
  type(inputByLabel('대표자 성명'), '박사장')
  type(inputByLabel('대표자 전화번호'), '010-1111-2222')
  type(inputByLabel('정비소 주소'), '서울특별시 중구 세종대로 110')
}

describe('S-09 사업장정보 탭 (P2-E1)', () => {
  it('관리자 값을 기본으로 채우고 빈 칸은 비워 둔다, 누락 안내는 서버 missingFields 그대로', async () => {
    await renderTab()
    expect(inputByLabel('정비소 이름').value).toBe('차곡카센터')
    expect(inputByLabel('사업자등록번호').value).toBe('1234567890')
    expect(inputByLabel('대표자 성명').value).toBe('')
    expect(byText('p', '아직 입력하지 않은 필수 정보가 있습니다').textContent).toContain('대표자 성명, 대표자 전화번호, 정비소 주소, 운영시간')
  })

  it('저장: 68에 여섯 칸 + version, 성공하면 응답으로 바꾸고 「저장했습니다.」 / BRN 조회 불가면 그 안내', async () => {
    routes['PUT /api/shop/profile'] = (_, init) => {
      const body = JSON.parse(init.body)
      profile = { ...profile, ...body, version: 1, missingFields: ['businessHours'], brnCheck: { status: 'UNCHECKED', checkedAt: null } }
      return ok(profile)
    }
    await renderTab()
    fillOwner()
    click(byText('button[type="submit"]', '저장'))
    await settle()
    expect(JSON.parse(calls('PUT', '/api/shop/profile')[0][1].body)).toEqual({
      name: '차곡카센터', phone: '02-555-0101', ownerName: '박사장', ownerPhone: '010-1111-2222', brn: '1234567890',
      shopAddress: '서울특별시 중구 세종대로 110', version: 0,
    })
    expect(byText('p', '국세청 사업자 상태를 확인하지 못했습니다')).toBeTruthy()
  })

  it('필수 칸이 비면 보내지 않는다 / 400 fieldErrors는 그 칸에', async () => {
    routes['PUT /api/shop/profile'] = () => fail(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [{ field: 'brn', reason: '휴업·폐업했거나 등록되지 않은 사업자입니다.' }])
    await renderTab()
    click(byText('button[type="submit"]', '저장'))
    await settle()
    expect(calls('PUT', '/api/shop/profile')).toHaveLength(0)
    fillOwner()
    click(byText('button[type="submit"]', '저장'))
    await settle()
    expect(byText('.form-field', '사업자등록번호').textContent).toContain('휴업·폐업했거나 등록되지 않은 사업자입니다.')
  })

  it('409 CONCURRENT_MODIFICATION: 입력값을 둔 채 안내 + 「다시 불러오기」(자동 재전송 없음)', async () => {
    routes['PUT /api/shop/profile'] = () => fail(409, 'CONCURRENT_MODIFICATION', '다른 곳에서 먼저 바뀌었습니다.')
    await renderTab()
    fillOwner()
    click(byText('button[type="submit"]', '저장'))
    await settle()
    expect(calls('PUT', '/api/shop/profile')).toHaveLength(1)
    expect(byText('p', '다른 곳에서 먼저 바뀌었습니다. 다시 불러와 확인해 주세요.')).toBeTruthy()
    expect(inputByLabel('대표자 성명').value).toBe('박사장')
    const before = calls('GET', '/api/shop/profile').length
    click(byText('button', '다시 불러오기'))
    await settle()
    expect(calls('GET', '/api/shop/profile').length).toBe(before + 1)
  })

  it('409 CONFLICT(사업자등록번호 중복, D-104): fieldErrors brn 문구를 BRN 칸에 + 서비스 관리자 문의 안내, 입력 유지, 다시 보내지 않음', async () => {
    let puts = 0
    routes['PUT /api/shop/profile'] = () => {
      puts += 1
      return fail(409, 'CONFLICT', '이미 사용 중인 값입니다.', [{ field: 'brn', reason: '다른 정비소에 등록된 사업자등록번호입니다.' }])
    }
    await renderTab()
    fillOwner()
    click(byText('button[type="submit"]', '저장'))
    await settle()
    expect(byText('.form-field', '사업자등록번호').textContent).toContain('다른 정비소에 등록된 사업자등록번호입니다.')
    expect(document.body.textContent).toContain('서비스 관리자에게 문의해 주세요.')
    expect(inputByLabel('대표자 성명').value).toBe('박사장')
    expect(puts).toBe(1)
  })

  it('409 CONFLICT인데 fieldErrors가 없으면(옛 서버) 서버 문구를 BRN 칸에', async () => {
    routes['PUT /api/shop/profile'] = () => fail(409, 'CONFLICT', '이미 사용 중인 값입니다.')
    await renderTab()
    fillOwner()
    click(byText('button[type="submit"]', '저장'))
    await settle()
    expect(byText('.form-field', '사업자등록번호').textContent).toContain('이미 사용 중인 값입니다.')
  })

  it('운영시간: 처음엔 빈 칸(지어 저장하지 않음), 칸 오류면 보내지 않고, 저장 뒤 충돌 예약은 안내만', async () => {
    routes['PUT /api/shop/business-hours'] = (_, init) => {
      const body = JSON.parse(init.body)
      hours = { configured: true, weekdays: body.weekdays, closures: [], version: 1, effectiveFrom: '2026-12-04' }
      return ok({ ...hours, conflicts: [{ reservationId: 101, reservedAt: '2026-12-05T08:30:00', vehicleId: 1, plateNumber: '12가3456', customerName: '김민수',
        assigneeName: '김정비', reason: 'OUTSIDE_HOURS' }], conflictCount: 1 })
    }
    await renderTab()
    const form = document.querySelector('form[aria-label="운영시간"]')
    expect(form.querySelectorAll('select')[0].value).toBe('')
    click(byText('form[aria-label="운영시간"] button[type="submit"]', '저장'))
    await settle()
    expect(calls('PUT', '/api/shop/business-hours')).toHaveLength(0) // 빈 칸 → 필수
    // 모든 요일을 휴무로 정하면 통과
    for (const box of form.querySelectorAll('tbody input[type="checkbox"]')) if (!box.closest('.shop-hours__range')) click(box)
    click(byText('form[aria-label="운영시간"] button[type="submit"]', '저장'))
    await settle()
    expect(JSON.parse(calls('PUT', '/api/shop/business-hours')[0][1].body).weekdays).toHaveLength(7)
    const conflicts = document.querySelector('.shop-conflicts')
    expect(conflicts.textContent).toContain('새 운영시간에 걸리는 예약 1건')
    expect(conflicts.textContent).toContain('예약은 자동으로 취소·변경되지 않습니다')
    expect(conflicts.textContent).toContain('영업시간 밖')
  })
})

describe('홈 오늘 운영 정보 (P2-E1 67 today)', () => {
  it('서버 today 그대로 — 휴게 포함·대표 전화(사장만 값이 옴), 운영시간이 없으면 시간 칸 없음', () => {
    render(<ShopTodayInfo profile={{ phone: '02-555-0101', ownerPhone: '010-1111-2222',
      today: { date: '2026-12-04', closed: false, closedReason: null, openTime: '09:00', closeTime: '18:00', breakStart: '12:00', breakEnd: '13:00' } }} />)
    expect(document.querySelector('.shop-today').textContent).toBe('오늘 09:00~18:00 · 휴게 12:00~13:00전화 02-555-0101대표 010-1111-2222')
    cleanup()
    render(<ShopTodayInfo profile={{ phone: '02-555-0101', ownerPhone: null, today: null }} />)
    expect(document.querySelector('.shop-today').textContent).toBe('전화 02-555-0101') // 정비사: 대표 전화 없음
  })
})
