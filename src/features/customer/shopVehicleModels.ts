// 우리 정비소 등록 차종 추천 (08 61, P1-보완 02-2 A, chagok-docs#317 issuecomment-7364602686).
// - 로그인 세션 메모리에만 둔다: 브라우저 저장소에 쓰지 않는다(POL-148). 토큰마다 한 번만 부른다.
// - 토큰이 없거나(로그아웃) 다른 토큰이면(계정 전환·다른 탭에서 바뀜, D-90) 이전 값을 버리고 새로 부른다 — 이전 정비소 추천이 남지 않는다.
// - 실패하면 그 토큰 동안 null(추천 영역만 없음). 자동으로 다시 부르지 않는다(05 POL-125). 공공데이터 검색·직접 입력은 그대로.
// - 화면은 서버 순서·값을 그대로 쓰고 세기만 고른다(최근 5 · 자주 5, 2대 이상). 전국 순위 같은 다른 통계는 만들지 않는다.

import { getToken } from '@/shared/lib/tokenStore'
import { getVehicleModels } from './api'
import type { VehicleModelItem, VehicleModelListResponse } from './types'
import { toChosung, toJamo, toKey, toLoose } from './vehicleModelSearch'

/** 각 영역에 보이는 최대 개수 (계약 화면 규칙) */
export const SHOP_SECTION_MAX = 5

// LIMIT: 로그아웃 순간 바로 비우지 않고 다음 호출 때 토큰을 비교해 버린다(로그아웃은 features/auth라 여기서 부를 수 없음).
//        화면은 D-90(UnauthorizedRedirect)의 S-01 이동·새로 불러오기로 차종 칸이 사라진다는 전제다 /
//        토큰이 바뀌어도 차종 칸이 남는 화면이 생기면 컴포넌트도 토큰을 비교해 다시 부르게 바꾼다
let cache: { token: string; result: Promise<VehicleModelListResponse | null> } | null = null

export function loadShopVehicleModels(load: () => Promise<VehicleModelListResponse> = getVehicleModels): Promise<VehicleModelListResponse | null> {
  const token = getToken()
  if (token === null) {
    cache = null
    return Promise.resolve(null)
  }
  if (cache?.token !== token) cache = { token, result: load().catch(() => null) }
  return cache.result
}

/** 시험용: 모듈에 남은 값을 비운다 */
export function resetShopVehicleModels() {
  cache = null
}

/** 「최근 등록한 모델」: 서버 순서(최근 등록 내림차순) 그대로 앞 5개 */
export function recentShopModels(items: VehicleModelItem[]): VehicleModelItem[] {
  return items.slice(0, SHOP_SECTION_MAX)
}

/** 「자주 등록한 모델」: 2대 이상만, 대수 내림차순(같으면 서버 순서 = 최근 등록 먼저) 5개 */
export function frequentShopModels(items: VehicleModelItem[]): VehicleModelItem[] {
  return items
    .filter((item) => item.vehicleCount >= 2)
    .sort((a, b) => b.vehicleCount - a.vehicleCount)
    .slice(0, SHOP_SECTION_MAX)
}

/**
 * 입력 중 「우리 정비소 등록 모델」: 검색어가 이름 안에 있으면(대소문자·공백·기호 무시, 된소리·ㅐ/ㅔ 느슨한 자모, 초성) 서버 순서대로 5개.
 * 공공데이터 검색의 오타·영문·한영 자판 단계는 쓰지 않는다(우리 정비소 목록은 짧고 사람이 직접 친 값이라 그대로 보이는 것만).
 */
export function matchShopModels(items: VehicleModelItem[], query: string): VehicleModelItem[] {
  const key = toKey(query)
  if (!key) return []
  const loose = toLoose(toJamo(query))
  return items
    .filter((item) => toKey(item.model).includes(key) || toLoose(toJamo(item.model)).includes(loose) || toChosung(item.model).includes(key))
    .slice(0, SHOP_SECTION_MAX)
}
