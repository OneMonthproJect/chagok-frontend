// 차종 추천 데이터 불러오기 (P1-보완 02-2 A). 차종 칸에 처음 들어갈 때만 동적 import()로 받아 첫 화면 번들을 키우지 않는다.
// 한 번 만든 색인은 모듈 안에 두고 다시 쓴다(정비소·고객 데이터가 아닌 공공 자료라 로그아웃해도 지울 것이 없음).
// 불러오기에 실패하면 null — 차종 칸은 추천 없이 지금처럼 직접 입력한다(자동완성은 등록의 필수 조건이 아님). 다음에 칸에 들어가면 다시 시도한다.

import { buildIndex } from './vehicleModelSearch'
import type { VehicleModelData, VehicleModelIndex } from './vehicleModelSearch'

let pending: Promise<VehicleModelIndex | null> | null = null

export function loadVehicleModelIndex(
  load: () => Promise<{ default: unknown }> = () => import('./data/vehicle-models.json'),
): Promise<VehicleModelIndex | null> {
  if (!pending) {
    pending = load()
      .then((mod) => buildIndex(mod.default as VehicleModelData))
      .catch(() => {
        pending = null
        return null
      })
  }
  return pending
}

/** 시험용: 모듈에 남은 색인을 비운다 */
export function resetVehicleModelIndex() {
  pending = null
}
