// @vitest-environment jsdom
import { act, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import FormField from '@/shared/ui/FormField.jsx'
import Modal from '@/shared/ui/Modal.jsx'
import { resetVehicleModelIndex } from '../vehicleModelData'
import VehicleModelInput from './VehicleModelInput.jsx'

// 차종 칸 추천 목록 (P1-보완 02-2 A): 실제 생성 데이터로 입력→추천→고르기, 키보드(↓↑ Enter Esc Tab), 한글 조합 중 Enter,
// 기본 모델 펼치기·더 보기, 결과 없음 안내, 지우기, 부모 폼 저장·모달 닫기와의 관계, 데이터 불러오기 실패 때 평범한 칸.

const loader = vi.hoisted(() => ({ fail: false }))
vi.mock('../vehicleModelData', async (importOriginal) => {
  const real = await importOriginal()
  return {
    ...real,
    loadVehicleModelIndex: () => (loader.fail ? Promise.resolve(null) : real.loadVehicleModelIndex()),
  }
})

// (08 61) 우리 정비소 등록 차종: 기본은 없음(null = 61 실패·로그인 전과 같음). 영역 시험만 값을 넣는다
const shopLoader = vi.hoisted(() => ({ value: null }))
vi.mock('../shopVehicleModels', async (importOriginal) => {
  const real = await importOriginal()
  return { ...real, loadShopVehicleModels: () => Promise.resolve(shopLoader.value) }
})

const submit = vi.fn()
const modalClose = vi.fn()

beforeEach(() => {
  loader.fail = false
  shopLoader.value = null
  submit.mockClear()
  modalClose.mockClear()
})
afterEach(() => {
  cleanup()
  resetVehicleModelIndex()
})

function Harness({ initial = '', inModal = false }) {
  const [model, setModel] = useState(initial)
  const field = (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        submit(model)
      }}
    >
      <FormField id="vm" label="차종" required>
        <VehicleModelInput value={model} onChange={setModel} onBlur={() => {}} placeholder="예) 아반떼" />
      </FormField>
      <output data-testid="value">{model}</output>
    </form>
  )
  return inModal ? (
    <Modal open title="차량 추가" onClose={modalClose}>
      {field}
    </Modal>
  ) : (
    field
  )
}

const input = () => document.getElementById('vm')
const options = () => Array.from(document.querySelectorAll('[role="option"]'))
const valueText = () => document.querySelector('[data-testid="value"]').textContent
const wait = (ms) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

function type(value) {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input(), value)
    input().dispatchEvent(new Event('input', { bubbles: true }))
  })
}
function key(k, extra = {}) {
  act(() => {
    input().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra }))
  })
}
async function focusAndType(value) {
  act(() => input().focus())
  await wait(0)
  type(value)
  // 데이터 불러오기 + 색인(jsdom에서 수백 ms) + 0.12초 멈춤 — 목록이나 결과 없음 안내가 뜰 때까지(최대 5초)
  for (let i = 0; i < 100; i++) {
    await wait(50)
    if (document.querySelector('.vm-combo__popup') || loader.fail) break
  }
  await wait(20)
}

describe('차종 칸 추천', () => {
  it('칸 이름·설명 연결은 FormField 그대로(라벨로 찾음), 콤보박스 역할', () => {
    render(<Harness />)
    expect(document.querySelector('label[for="vm"]').textContent).toContain('차종')
    expect(input().getAttribute('role')).toBe('combobox')
    expect(input().getAttribute('aria-required')).toBe('true')
  })

  it('입력하면 추천이 뜨고, 고르면 원천 이름이 칸에 들어간다', async () => {
    render(<Harness />)
    await focusAndType('쏘렌토')
    expect(input().getAttribute('aria-expanded')).toBe('true')
    expect(options()[0].textContent).toContain('쏘렌토')
    click(options()[0])
    expect(valueText()).toBe('쏘렌토')
    expect(options()).toHaveLength(0)
  })

  const valueRows = () => options().filter((o) => o.classList.contains('vm-combo__option--group') || o.classList.contains('vm-combo__option--model'))

  it('↓ ↓ Enter로 두 번째 값 항목을 고르고, ↑로 되돌아가며, 폼은 제출되지 않는다', async () => {
    render(<Harness />)
    await focusAndType('레이')
    const rows = valueRows()
    expect(rows.length).toBeGreaterThanOrEqual(2)
    const firstIndex = options().indexOf(rows[0])
    const secondIndex = options().indexOf(rows[1])
    for (let i = 0; i <= secondIndex; i++) key('ArrowDown')
    expect(input().getAttribute('aria-activedescendant')).toBe(options()[secondIndex].id)
    for (let i = secondIndex; i > firstIndex; i--) key('ArrowUp')
    expect(input().getAttribute('aria-activedescendant')).toBe(options()[firstIndex].id)
    for (let i = firstIndex; i < secondIndex; i++) key('ArrowDown')
    const expected = options()[secondIndex].querySelector('.vm-combo__name').textContent
    key('Enter')
    expect(submit).not.toHaveBeenCalled()
    expect(valueText()).toBe(expected)
  })

  it('세부 모델을 펼쳐 아래로 간 뒤 접어도 선택 위치가 목록 안에 남아, Enter가 폼 저장으로 새지 않는다', async () => {
    render(<Harness />)
    await focusAndType('쏘렌토')
    const toggleIndex = options().findIndex((o) => o.textContent.startsWith('세부 모델'))
    for (let i = 0; i <= toggleIndex; i++) key('ArrowDown')
    key('Enter') // 펼침
    const collapseIndex = options().findIndex((o) => o.textContent === '세부 모델 접기')
    while (input().getAttribute('aria-activedescendant') !== options()[collapseIndex].id) key('ArrowDown')
    key('Enter') // 접힘 → 목록이 짧아짐
    expect(options().length).toBeLessThan(collapseIndex + 1)
    const active = input().getAttribute('aria-activedescendant')
    expect(active).toBe(options().at(-1).id)
    key('Enter')
    expect(submit).not.toHaveBeenCalled()
  })

  it('한글 조합 중 Enter(isComposing)는 고르지 않는다', async () => {
    render(<Harness />)
    await focusAndType('쏘렌토')
    key('ArrowDown')
    key('Enter', { isComposing: true })
    expect(valueText()).toBe('쏘렌토')
    expect(options().length).toBeGreaterThan(0)
  })

  it('목록에서 아무것도 고르지 않은 Enter는 폼 저장으로 간다(직접 입력)', async () => {
    render(<Harness />)
    await focusAndType('우리동네특수차')
    act(() => input().form.requestSubmit())
    expect(submit).toHaveBeenCalledWith('우리동네특수차')
  })

  it('결과가 없으면 「입력한 그대로 저장할 수 있습니다」 안내', async () => {
    render(<Harness />)
    await focusAndType('qqqqzzzz')
    expect(document.body.textContent).toContain('입력한 그대로 저장할 수 있습니다')
  })

  it('기본 모델 「세부 모델 n개 보기」로 펼치고, 세부 모델을 고를 수 있다', async () => {
    render(<Harness />)
    await focusAndType('쏘렌토')
    const toggle = options().find((o) => o.textContent.startsWith('세부 모델'))
    expect(toggle).toBeTruthy()
    click(toggle)
    const child = options().find((o) => o.className.includes('--child'))
    expect(child).toBeTruthy()
    const name = child.querySelector('.vm-combo__name').textContent
    click(child)
    expect(valueText()).toBe(name)
    expect(name.length).toBeLessThanOrEqual(50)
  })

  it('결과가 10개를 넘으면 [결과 더 보기]로 10개씩', async () => {
    render(<Harness />)
    await focusAndType('현대')
    const before = options().filter((o) => o.className.includes('--group') || o.className.includes('--model')).length
    expect(before).toBe(10)
    click(options().find((o) => o.textContent.startsWith('결과 더 보기')))
    expect(options().filter((o) => o.className.includes('--group') || o.className.includes('--model')).length).toBe(20)
  })

  it('지우기 버튼은 값이 있을 때만, 누르면 칸을 비운다', async () => {
    render(<Harness initial="K5" />)
    click(document.querySelector('button[aria-label="차종 지우기"]'))
    expect(valueText()).toBe('')
    expect(document.querySelector('button[aria-label="차종 지우기"]')).toBeNull()
  })

  // A5 FE-1 (M4 통합검증 2회차, Medium): 목록이 열린 채 [등록]·[저장]을 마우스로 누르면 누르는 순간 목록이 닫혀 모달 높이가 줄고
  // 버튼이 움직여 첫 클릭이 사라졌다(M-01·S-06 차량 추가·S-07 차량 수정). 누르는 동안은 목록(=배치)을 두고 손을 뗀 뒤 닫는다.
  it('목록이 열린 채 바깥 버튼을 마우스로 누르면 손을 뗄 때까지 목록을 두고, 뗀 뒤 닫는다(A5 FE-1)', async () => {
    render(<Harness />)
    const outside = document.createElement('button')
    outside.textContent = '등록'
    document.body.appendChild(outside)
    await focusAndType('쏘렌토')
    expect(options().length).toBeGreaterThan(0)
    act(() => {
      outside.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      outside.focus() // mousedown 기본 동작 = 초점 이동(칸 blur)
    })
    expect(options().length).toBeGreaterThan(0) // 누르는 중에는 배치가 바뀌지 않는다
    act(() => {
      outside.dispatchEvent(new Event('pointerup', { bubbles: true }))
    })
    await wait(10)
    expect(options()).toHaveLength(0)
    outside.remove()
  })

  it('마우스를 누르지 않고 초점이 나가면(키보드·스크립트) 바로 닫는다', async () => {
    render(<Harness />)
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    await focusAndType('쏘렌토')
    act(() => outside.focus())
    expect(options()).toHaveLength(0)
    outside.remove()
  })

  it('Tab은 목록을 닫는다', async () => {
    render(<Harness />)
    await focusAndType('쏘렌토')
    key('Tab')
    expect(options()).toHaveLength(0)
  })

  it('모달 안: 목록이 열려 있을 때 Esc는 목록만 닫고 모달은 그대로, 다음 Esc는 모달을 닫는다', async () => {
    render(<Harness inModal />)
    await focusAndType('쏘렌토')
    expect(options().length).toBeGreaterThan(0)
    key('Escape')
    expect(options()).toHaveLength(0)
    expect(modalClose).not.toHaveBeenCalled()
    key('Escape')
    expect(modalClose).toHaveBeenCalledTimes(1)
  })

  it('데이터를 불러오지 못하면 추천 없이 평범한 칸으로 입력·저장된다', async () => {
    loader.fail = true
    render(<Harness />)
    await focusAndType('쏘렌토')
    expect(options()).toHaveLength(0)
    expect(input().getAttribute('aria-expanded')).toBe('false')
    act(() => input().form.requestSubmit())
    expect(submit).toHaveBeenCalledWith('쏘렌토')
  })
})

describe('우리 정비소 등록 차종 (08 61)', () => {
  // 서버 순서 = 최근 등록 내림차순 (chagok-docs#317 issuecomment-7364602686)
  const SHOP = {
    items: [
      { model: '쏘렌토', vehicleCount: 1, lastRegisteredAt: '2026-12-02T15:20:00' },
      { model: '아반떼', vehicleCount: 3, lastRegisteredAt: '2026-12-01T10:00:00' },
      { model: 'K5', vehicleCount: 2, lastRegisteredAt: '2026-11-28T09:10:00' },
    ],
    totalModels: 3,
  }
  const headings = () => Array.from(document.querySelectorAll('.vm-combo__heading')).map((h) => h.textContent)
  const optionNames = () => options().map((o) => o.querySelector('.vm-combo__name')?.textContent ?? o.textContent)

  async function until(check) {
    for (let i = 0; i < 100 && !check(); i++) await wait(50)
    await wait(20)
  }
  async function focusEmpty() {
    act(() => input().focus())
    await until(() => options().length > 0)
  }
  async function typeAndWaitPublic(value) {
    act(() => input().focus())
    await wait(0)
    type(value)
    await until(() => headings().includes('공공 차종 자료') || document.querySelector('.vm-combo__empty'))
  }

  it('빈 칸에 들어가면 「최근 등록한 모델」(최근순 5)·「자주 등록한 모델」(2대 이상, 대수순)', async () => {
    shopLoader.value = SHOP
    render(<Harness />)
    await focusEmpty()
    expect(headings()).toEqual(['최근 등록한 모델', '자주 등록한 모델'])
    expect(optionNames()).toEqual(['쏘렌토', '아반떼', 'K5', '아반떼', 'K5'])
    expect(options()[1].textContent).toContain('우리 정비소 3대')
    expect(document.body.textContent).toContain('우리 정비소 모델: 이 정비소에 등록된 차량 기준')
    expect(document.body.textContent).not.toContain('300개')
  })

  it('최근 영역에서 고르면 그 글자가 칸에 들어가고 폼은 제출되지 않는다', async () => {
    shopLoader.value = SHOP
    render(<Harness />)
    await focusEmpty()
    key('ArrowDown')
    key('ArrowDown')
    key('Enter')
    expect(valueText()).toBe('아반떼')
    expect(submit).not.toHaveBeenCalled()
  })

  it('값이 있는 칸에 들어갈 때는 목록을 열지 않는다(입력하면 연다)', async () => {
    shopLoader.value = SHOP
    render(<Harness initial="K5" />)
    act(() => input().focus())
    await wait(100)
    expect(options()).toHaveLength(0)
  })

  it('입력 중: 맞는 우리 정비소 모델을 「우리 정비소 등록 모델」로 공공 자료 위에 구분해 보인다', async () => {
    shopLoader.value = SHOP
    render(<Harness />)
    await typeAndWaitPublic('쏘렌토')
    expect(headings()).toEqual(['우리 정비소 등록 모델', '공공 차종 자료'])
    expect(options()[0].className).toContain('vm-combo__option--shop')
    expect(options()[0].textContent).toContain('우리 정비소 1대')
    expect(options()[1].className).not.toContain('--shop')
    click(options()[0])
    expect(valueText()).toBe('쏘렌토')
  })

  it('61이 없거나 실패하면 그 영역만 없고 공공데이터 검색은 그대로(제목도 붙이지 않음)', async () => {
    render(<Harness />)
    act(() => input().focus())
    await wait(100)
    expect(options()).toHaveLength(0)
    await focusAndType('쏘렌토')
    expect(headings()).toEqual([])
    expect(options()[0].textContent).toContain('쏘렌토')
    expect(document.body.textContent).not.toContain('우리 정비소 모델')
  })

  it('공공 데이터를 못 받아도 우리 정비소 모델은 보이고, 공공 자료 출처 줄은 없다', async () => {
    loader.fail = true
    shopLoader.value = SHOP
    render(<Harness />)
    act(() => input().focus())
    await wait(0)
    type('k5')
    await until(() => headings().includes('우리 정비소 등록 모델'))
    expect(optionNames()).toEqual(['K5'])
    expect(document.body.textContent).not.toContain('차종 자료: 한국에너지공단')
  })

  it('모달 안: 빈 칸 초점으로 연 우리 정비소 목록도 Esc는 목록만 닫고, 다음 Esc가 모달을 닫는다', async () => {
    shopLoader.value = SHOP
    render(<Harness inModal />)
    await focusEmpty()
    key('Escape')
    expect(options()).toHaveLength(0)
    expect(modalClose).not.toHaveBeenCalled()
    key('Escape')
    expect(modalClose).toHaveBeenCalledTimes(1)
  })

  it('×로 지우면 바로 최근·자주 등록한 모델이 열린다', async () => {
    shopLoader.value = SHOP
    render(<Harness initial="K5" />)
    act(() => input().focus())
    await wait(50)
    click(document.querySelector('button[aria-label="차종 지우기"]'))
    await until(() => options().length > 0)
    expect(valueText()).toBe('')
    expect(headings()).toEqual(['최근 등록한 모델', '자주 등록한 모델'])
  })

  it('화면 읽기: 영역 제목 줄은 숨기고, 같은 차종이 두 영역에 있어도 option 이름에 영역 이름이 들어가 구분된다', async () => {
    shopLoader.value = SHOP
    render(<Harness />)
    await focusEmpty()
    expect(Array.from(document.querySelectorAll('.vm-combo__heading')).every((h) => h.getAttribute('aria-hidden') === 'true')).toBe(true)
    const avante = options().filter((o) => o.querySelector('.vm-combo__name')?.textContent === '아반떼')
    expect(avante.map((o) => o.querySelector('.vm-combo__sr').textContent)).toEqual(['최근 등록한 모델: ', '자주 등록한 모델: '])
  })

  it('브라우저 저장소에 추천·검색어를 쓰지 않는다 (POL-148)', async () => {
    shopLoader.value = SHOP
    const before = [Object.keys(localStorage), Object.keys(sessionStorage)]
    render(<Harness />)
    await focusEmpty()
    click(options()[0])
    expect([Object.keys(localStorage), Object.keys(sessionStorage)]).toEqual(before)
  })

  it('totalModels가 받은 개수(300)보다 많으면 「오래된 차종부터 빠짐」 안내', async () => {
    shopLoader.value = { ...SHOP, totalModels: 301 }
    render(<Harness />)
    await focusEmpty()
    expect(document.body.textContent).toContain('최근 등록한 300개 차종까지만 봅니다(오래된 차종부터 빠짐)')
  })
})
