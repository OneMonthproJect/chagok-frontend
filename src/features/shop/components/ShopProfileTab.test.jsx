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

// FE1-1·FE1-3·FE1-4·FE1-6 (M4 통합검증 2회차, chagok-frontend#315): 폼은 값을 받은 시점의 version과 한 쌍으로 보낸다.
// 재현 순서(13_FE1-1 수정 전 로그): 사장이 S-09를 연다 → 관리자가 54로 이름을 바꾼다(version +1) → 사장이 운영시간 저장(67 배경 재조회)
// → 사장이 사업장정보 저장. 수정 전에는 옛 값 + 새 version이 나가 200으로 관리자 변경을 덮어썼다.
describe('S-09 사업장정보 동시 수정 (FE1-1)', () => {
  const allClosed = (form) => {
    for (const box of form.querySelectorAll('tbody input[type="checkbox"]')) if (!box.closest('.shop-hours__range')) click(box)
  }
  // 서버 흉내: 68은 version이 지금 값과 같을 때만 받는다(D-104 낙관적 잠금)
  function serverWithLock() {
    routes['PUT /api/shop/profile'] = (_, init) => {
      const body = JSON.parse(init.body)
      if (body.version !== profile.version) return fail(409, 'CONCURRENT_MODIFICATION', '다른 곳에서 먼저 바뀌었습니다.')
      profile = { ...profile, ...body, version: profile.version + 1, brnCheck: null }
      return ok(profile)
    }
    routes['PUT /api/shop/business-hours'] = (_, init) => {
      const body = JSON.parse(init.body)
      if (body.version !== hours.version) return fail(409, 'CONCURRENT_MODIFICATION', '다른 곳에서 먼저 바뀌었습니다.')
      hours = { configured: true, weekdays: body.weekdays, closures: [], version: hours.version + 1, effectiveFrom: '2026-12-08' }
      return ok({ ...hours, conflicts: [], conflictCount: 0 })
    }
  }

  it('운영시간 저장 사이에 관리자가 바꾸면: 받은 시점 version을 보내 409 → 관리자 값이 덮이지 않고 입력은 유지', async () => {
    profile = { ...profile, ownerName: '박사장', ownerPhone: '010-1111-2222', shopAddress: '서울특별시 중구 세종대로 110', version: 3 }
    serverWithLock()
    await renderTab()
    // 관리자 54: 이름 변경, 사업장정보 version 3 → 4
    profile = { ...profile, name: '관리자가바꾼이름', version: 4 }
    allClosed(document.querySelector('form[aria-label="운영시간"]'))
    click(byText('form[aria-label="운영시간"] button[type="submit"]', '저장'))
    await settle()
    // 배경 재조회로 서버 변경을 알아채고 안내한다(자동으로 덮어쓰거나 폼을 바꾸지 않음)
    expect(byText('p', '다른 곳에서 정비소 정보가 바뀌었습니다')).toBeTruthy()
    expect(inputByLabel('정비소 이름').value).toBe('차곡카센터')
    type(inputByLabel('대표자 성명'), '김사장')
    click(byText('form[aria-label="사업장 기본 정보"] button[type="submit"]', '저장'))
    await settle()
    const puts = calls('PUT', '/api/shop/profile')
    expect(puts).toHaveLength(1)
    expect(JSON.parse(puts[0][1].body).version).toBe(3) // 값과 같은 시점의 version
    expect(profile.name).toBe('관리자가바꾼이름') // 서버 값 유지
    expect(byText('p', '다른 곳에서 먼저 바뀌었습니다. 다시 불러와 확인해 주세요.')).toBeTruthy()
    expect(inputByLabel('대표자 성명').value).toBe('김사장') // 입력 유지
    // 사람이 누르면 최신 값으로 다시 그리고, 그다음 저장은 최신 version으로
    click(byText('form[aria-label="사업장 기본 정보"] button', '다시 불러오기'))
    await settle()
    expect(inputByLabel('정비소 이름').value).toBe('관리자가바꾼이름')
    click(byText('form[aria-label="사업장 기본 정보"] button[type="submit"]', '저장'))
    await settle()
    expect(JSON.parse(calls('PUT', '/api/shop/profile')[1][1].body).version).toBe(4)
    expect(profile.version).toBe(5)
  })

  it('변경이 없으면 운영시간 저장 뒤에도 사업장정보 저장은 그대로 성공(정상 흐름 유지), 반복 저장도 최신 version', async () => {
    serverWithLock()
    await renderTab()
    allClosed(document.querySelector('form[aria-label="운영시간"]'))
    click(byText('form[aria-label="운영시간"] button[type="submit"]', '저장'))
    await settle()
    expect(byText('p', '다른 곳에서 정비소 정보가 바뀌었습니다')).toBeFalsy()
    fillOwner()
    click(byText('form[aria-label="사업장 기본 정보"] button[type="submit"]', '저장'))
    await settle()
    expect(byText('form[aria-label="사업장 기본 정보"] p', '저장했습니다.')).toBeTruthy()
    type(inputByLabel('대표자 성명'), '박사장2')
    click(byText('form[aria-label="사업장 기본 정보"] button[type="submit"]', '저장'))
    await settle()
    expect(calls('PUT', '/api/shop/profile').map(([, init]) => JSON.parse(init.body).version)).toEqual([0, 1])
    expect(profile.ownerName).toBe('박사장2')
    // 운영시간도 두 번째 저장은 저장 응답의 version으로
    click(byText('form[aria-label="운영시간"] button[type="submit"]', '저장'))
    await settle()
    expect(calls('PUT', '/api/shop/business-hours').map(([, init]) => JSON.parse(init.body).version)).toEqual([0, 1])
  })

  it('다른 탭에서 운영시간을 먼저 저장했으면: 임시 휴무 뒤 재조회가 와도 옛 요일 값으로 덮지 않고 409', async () => {
    serverWithLock()
    routes['POST /api/shop/closures'] = () => ok({ date: '2099-12-20', reason: null, conflicts: [], conflictCount: 0 })
    await renderTab()
    const form = document.querySelector('form[aria-label="운영시간"]')
    allClosed(form)
    // 다른 탭이 운영시간을 저장(version 0 → 7, 모든 요일 영업)
    hours = { ...hours, configured: true, version: 7, weekdays: hours.weekdays }
    // 이 탭에서 임시 휴무 추가 → 69 배경 재조회가 version 7을 가져온다
    const closureForm = document.querySelector('form[aria-label="임시 휴무 추가"]')
    type(closureForm.querySelector('input'), '2099-12-20')
    click(closureForm.querySelector('button[type="submit"]'))
    await settle()
    expect(calls('POST', '/api/shop/closures')).toHaveLength(1)
    expect(calls('GET', '/api/shop/business-hours').length).toBeGreaterThan(1)
    expect(byText('form[aria-label="운영시간"] p', '다른 곳에서 운영시간이 바뀌었습니다')).toBeTruthy()
    // 편집 중이던 요일 값은 그대로 — 저장하면 옛 version으로 나가 409(다른 탭 값을 덮지 않음)
    expect(form.querySelector('tbody input[type="checkbox"]').checked).toBe(true)
    click(byText('form[aria-label="운영시간"] button[type="submit"]', '저장'))
    await settle()
    expect(JSON.parse(calls('PUT', '/api/shop/business-hours')[0][1].body).version).toBe(0)
    expect(byText('form[aria-label="운영시간"] p', '다른 곳에서 먼저 바뀌었습니다')).toBeTruthy()
  })

  it('배경 67 재조회가 실패해도 폼을 내리지 않고 입력을 지키며, 사람이 누르는 다시 확인만 둔다(FE1-3)', async () => {
    serverWithLock()
    await renderTab()
    type(inputByLabel('대표자 성명'), '작성중')
    routes['GET /api/shop/profile'] = () => fail(500, 'INTERNAL_ERROR', '잠시 후 다시 시도해 주세요.')
    allClosed(document.querySelector('form[aria-label="운영시간"]'))
    click(byText('form[aria-label="운영시간"] button[type="submit"]', '저장'))
    await settle()
    expect(inputByLabel('대표자 성명').value).toBe('작성중')
    const gets = calls('GET', '/api/shop/profile').length
    await settle()
    expect(calls('GET', '/api/shop/profile').length).toBe(gets) // 자동 재전송 없음
    expect(byText('p', '최신 사업장정보를 확인하지 못했습니다')).toBeTruthy()
  })

  it('늦게 온 배경 67 응답이 사업장정보 저장 응답(새 version)을 덮지 않는다(FE1-4)', async () => {
    serverWithLock()
    // 68 저장 뒤에는 서버 missingFields가 운영시간만 남는다 — 늦은 옛 67(대표자 성명 누락)이 덮으면 누락 안내가 되돌아간다
    const lockedPut = routes['PUT /api/shop/profile']
    routes['PUT /api/shop/profile'] = async (path, init) => {
      const res = await lockedPut(path, init)
      if (!res.ok) return res
      profile = { ...profile, missingFields: [] }
      return ok(profile)
    }
    await renderTab()
    let releaseLate
    const stale = { ...profile }
    routes['GET /api/shop/profile'] = () => new Promise((resolve) => { releaseLate = () => resolve(ok(stale).then((r) => r)) }).then((r) => r)
    allClosed(document.querySelector('form[aria-label="운영시간"]'))
    click(byText('form[aria-label="운영시간"] button[type="submit"]', '저장'))
    await settle()
    fillOwner()
    click(byText('form[aria-label="사업장 기본 정보"] button[type="submit"]', '저장'))
    await settle()
    await act(async () => { releaseLate() })
    await settle()
    expect(document.body.textContent).not.toContain('아직 입력하지 않은 필수 정보가 있습니다') // 저장 응답(누락 없음)이 남는다
    type(inputByLabel('대표자 성명'), '두번째')
    click(byText('form[aria-label="사업장 기본 정보"] button[type="submit"]', '저장'))
    await settle()
    expect(calls('PUT', '/api/shop/profile').map(([, init]) => JSON.parse(init.body).version)).toEqual([0, 1])
    expect(byText('p', '다른 곳에서 정비소 정보가 바뀌었습니다')).toBeFalsy()
  })

  it('저장 중에는 사업장정보·운영시간 입력이 잠긴다(FE1-6) — 보낸 값과 화면 값이 달라지지 않게', async () => {
    let releaseProfile
    let releaseHours
    routes['PUT /api/shop/profile'] = (_, init) => new Promise((resolve) => {
      releaseProfile = () => resolve(ok({ ...profile, ...JSON.parse(init.body), version: 1, brnCheck: null }))
    })
    routes['PUT /api/shop/business-hours'] = (_, init) => new Promise((resolve) => {
      releaseHours = () => resolve(ok({ configured: true, weekdays: JSON.parse(init.body).weekdays, closures: [], version: 1, effectiveFrom: null, conflicts: [], conflictCount: 0 }))
    })
    await renderTab()
    fillOwner()
    click(byText('form[aria-label="사업장 기본 정보"] button[type="submit"]', '저장'))
    await settle()
    expect(inputByLabel('대표자 성명').closest('fieldset').disabled).toBe(true)
    await act(async () => { releaseProfile() })
    await settle()
    expect(inputByLabel('대표자 성명').closest('fieldset').disabled).toBe(false)
    const form = document.querySelector('form[aria-label="운영시간"]')
    allClosed(form)
    click(byText('form[aria-label="운영시간"] button[type="submit"]', '저장'))
    await settle()
    expect(form.querySelector('fieldset').disabled).toBe(true)
    await act(async () => { releaseHours() })
    await settle()
    expect(form.querySelector('fieldset').disabled).toBe(false)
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
