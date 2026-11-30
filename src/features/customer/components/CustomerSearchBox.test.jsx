// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import CustomerSearchBox from './CustomerSearchBox.jsx'

// chagok-frontend#135: 검색창 50자 (09 S-05, D-84 — 08 05 `q` 서버 상한과 같음)

afterEach(cleanup)

describe('CustomerSearchBox', () => {
  it('검색창은 50자까지 받는다', () => {
    render(<CustomerSearchBox value="" onChange={() => {}} />)
    expect(document.querySelector('input[type="search"]').maxLength).toBe(50)
  })
})
