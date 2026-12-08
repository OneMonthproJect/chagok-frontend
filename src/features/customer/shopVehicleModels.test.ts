import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  frequentShopModels,
  loadShopVehicleModels,
  matchShopModels,
  recentShopModels,
  resetShopVehicleModels,
} from './shopVehicleModels'
import type { VehicleModelItem, VehicleModelListResponse } from './types'

// 우리 정비소 등록 차종(08 61) 세션 메모리와 영역 고르기 (chagok-docs#317 issuecomment-7364602686 화면 규칙)

const token = vi.hoisted(() => ({ value: null as string | null }))
vi.mock('@/shared/lib/tokenStore', () => ({ getToken: () => token.value }))

afterEach(() => {
  token.value = null
  resetShopVehicleModels()
})

const item = (model: string, vehicleCount: number, day: number): VehicleModelItem => ({
  model,
  vehicleCount,
  lastRegisteredAt: `2026-11-${String(day).padStart(2, '0')}T10:00:00`,
})
const response = (items: VehicleModelItem[]): VehicleModelListResponse => ({ items, totalModels: items.length })

describe('loadShopVehicleModels — 세션 메모리', () => {
  it('같은 토큰이면 한 번만 부르고 같은 값을 다시 쓴다', async () => {
    token.value = 'token-a'
    const load = vi.fn(() => Promise.resolve(response([item('K5', 1, 1)])))
    const first = await loadShopVehicleModels(load)
    const second = await loadShopVehicleModels(load)
    expect(load).toHaveBeenCalledTimes(1)
    expect(second).toBe(first)
  })

  it('로그아웃(토큰 없음)이면 부르지 않고 null, 이전 값을 버린다', async () => {
    token.value = 'token-a'
    const load = vi.fn(() => Promise.resolve(response([item('K5', 1, 1)])))
    await loadShopVehicleModels(load)
    token.value = null
    expect(await loadShopVehicleModels(load)).toBeNull()
    token.value = 'token-a'
    await loadShopVehicleModels(load)
    expect(load).toHaveBeenCalledTimes(2) // 다시 로그인하면 새로 부른다(이전 값이 남지 않음)
  })

  it('계정 전환(다른 토큰)이면 이전 정비소 값을 버리고 새로 부른다', async () => {
    token.value = 'token-a'
    await loadShopVehicleModels(() => Promise.resolve(response([item('A정비소차', 1, 1)])))
    token.value = 'token-b'
    const b = await loadShopVehicleModels(() => Promise.resolve(response([item('B정비소차', 1, 2)])))
    expect(b?.items.map((i) => i.model)).toEqual(['B정비소차'])
  })

  it('토큰 A 요청이 끝나기 전에 B로 바뀌면 B는 새로 부르고 A 값을 받지 않는다', async () => {
    token.value = 'token-a'
    let releaseA = () => {}
    const a = loadShopVehicleModels(() => new Promise((resolve) => (releaseA = () => resolve(response([item('A정비소차', 1, 1)])))))
    token.value = 'token-b'
    const b = loadShopVehicleModels(() => Promise.resolve(response([item('B정비소차', 1, 2)])))
    releaseA()
    expect((await a)?.items[0].model).toBe('A정비소차')
    expect((await b)?.items[0].model).toBe('B정비소차')
    expect((await loadShopVehicleModels(() => Promise.reject(new Error('다시 부르면 안 됨'))))?.items[0].model).toBe('B정비소차')
  })

  it('실패하면 null이고, 같은 토큰 동안 자동으로 다시 부르지 않는다 (POL-125)', async () => {
    token.value = 'token-a'
    const load = vi.fn(() => Promise.reject(new Error('500')))
    expect(await loadShopVehicleModels(load)).toBeNull()
    expect(await loadShopVehicleModels(load)).toBeNull()
    expect(load).toHaveBeenCalledTimes(1)
  })
})

describe('영역 고르기', () => {
  // 서버 순서 = 최근 등록 내림차순
  const items = [
    item('쏘렌토', 1, 20),
    item('아반떼', 3, 19),
    item('K5', 2, 18),
    item('그랜저', 1, 17),
    item('쏘나타', 2, 16),
    item('투싼', 1, 15),
    item('모닝', 4, 1),
  ]

  it('최근 등록한 모델: 서버 순서 그대로 5개', () => {
    expect(recentShopModels(items).map((i) => i.model)).toEqual(['쏘렌토', '아반떼', 'K5', '그랜저', '쏘나타'])
  })

  it('자주 등록한 모델: 2대 이상만, 대수 내림차순(같으면 최근 등록 먼저), 5개까지', () => {
    expect(frequentShopModels(items).map((i) => i.model)).toEqual(['모닝', '아반떼', 'K5', '쏘나타'])
    expect(frequentShopModels([item('a', 1, 1)])).toEqual([])
  })

  it('입력 중: 대소문자·공백 무시, 된소리·ㅐ/ㅔ 느슨, 초성으로 맞는 것을 서버 순서대로', () => {
    expect(matchShopModels(items, 'k5').map((i) => i.model)).toEqual(['K5'])
    expect(matchShopModels(items, '소렌').map((i) => i.model)).toEqual(['쏘렌토'])
    expect(matchShopModels(items, '아반데').map((i) => i.model)).toEqual(['아반떼'])
    expect(matchShopModels(items, 'ㄱㄹㅈ').map((i) => i.model)).toEqual(['그랜저'])
    expect(matchShopModels(items, '   ')).toEqual([])
    expect(matchShopModels(items, '없는차')).toEqual([])
  })
})
