// 43~47을 부르고 결과를 안내로 바꾸는 훅 (S-06·S-07, F-CUS-10). 화면은 notice를 ErrorNotice로 보이고, onSuccess·onReload로 07·09를 다시 부른다.
// 요청은 사람이 확인 대화상자에서 누를 때 한 번만 보낸다. 실패해도 자동으로 다시 보내지 않는다(POL-125).

import { useState } from 'react'
import type { ApiError } from '@/shared/api/client'
import { activateCustomer, activateVehicle, deactivateCustomer, deactivateVehicle, deleteCustomer } from './api'
import { LIFECYCLE_TEXT, lifecycleErrorNotice } from './lifecycleFlow'
import type { LifecycleAction, LifecycleNotice } from './lifecycleFlow'

const CALL: Record<LifecycleAction, (id: number) => Promise<unknown>> = {
  deactivateCustomer,
  activateCustomer,
  deleteCustomer,
  deactivateVehicle,
  activateVehicle,
}

export type LifecycleResultNotice =
  | { tone: 'success'; title: string }
  | (Omit<LifecycleNotice, 'reload'> & { error: ApiError })

interface Options {
  /** 성공한 뒤 (삭제면 화면을 떠나고, 나머지는 07·09를 다시 부른다) */
  onSuccess: (action: LifecycleAction) => void
  /** 409·404 뒤 최신 상태를 다시 부른다 */
  onReload: () => void
}

export function useLifecycleAction({ onSuccess, onReload }: Options) {
  const [notice, setNotice] = useState<LifecycleResultNotice | null>(null)

  async function run(action: LifecycleAction, id: number): Promise<void> {
    setNotice(null)
    try {
      await CALL[action](id)
      setNotice({ tone: 'success', title: LIFECYCLE_TEXT[action].done })
      onSuccess(action)
    } catch (caught) {
      const error = caught as ApiError
      const { reload, ...rest } = lifecycleErrorNotice(error.code, action)
      setNotice({ ...rest, error })
      if (reload) onReload()
    }
  }

  return { notice, run, clear: () => setNotice(null) }
}
