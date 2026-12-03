import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadVehicleModelIndex, resetVehicleModelIndex } from './vehicleModelData'

// 차종 추천 데이터 불러오기 (P1-보완 02-2 A): 실패하면 null(평범한 칸), 다음 호출에서 다시 시도, 성공한 색인은 다시 씀

const tiny = { default: { meta: { version: 't', maxName: 50, sources: [] }, makers: [['기아']], fuels: [], kinds: [], groups: [], models: [{ n: '쏘렌토', s: 1, m: 0 }] } }

afterEach(() => resetVehicleModelIndex())

describe('loadVehicleModelIndex', () => {
  it('불러오기 실패 → null, 다음 호출은 다시 시도해 색인을 만든다', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('chunk load failed')).mockResolvedValueOnce(tiny)
    await expect(loadVehicleModelIndex(load)).resolves.toBeNull()
    const index = await loadVehicleModelIndex(load)
    expect(index?.models.map((m) => m.name)).toEqual(['쏘렌토'])
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('성공한 색인은 다시 쓰고 다시 불러오지 않는다', async () => {
    const load = vi.fn().mockResolvedValue(tiny)
    const a = await loadVehicleModelIndex(load)
    const b = await loadVehicleModelIndex(load)
    expect(a).toBe(b)
    expect(load).toHaveBeenCalledTimes(1)
  })
})
