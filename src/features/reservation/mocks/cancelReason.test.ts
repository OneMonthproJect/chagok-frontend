import { describe, expect, it } from 'vitest'
import { mockCancel } from './index'

// P2-E2 3단계: Mock 20 취소 사유 — 서버와 같은 순서(형식 → 소유)
describe('Mock 20 cancelReason', () => {
  it('Mock 20: 모르는 사유는 400 cancelReason(서버와 같은 순서 — 소유 확인보다 먼저)', () => {
    const res = mockCancel(999999, { version: 0, cancelReason: 'BAD' as never })
    expect(res.status).toBe(400)
    expect((res.body as { error: { fieldErrors: { field: string }[] } }).error.fieldErrors[0].field).toBe('cancelReason')
  })
})
