// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@/shared/lib/domTest'
import VehicleDiagram from './VehicleDiagram.jsx'

// S-07 약식 도면 (04 F-CUS-08, D-33, 09 S-07, chagok-frontend#113):
// 6개 항목 위치에 StatusBadge 기준 상태, 색만으로 구분하지 않음(항목명 + 상태 글자), 읽기 전용(누르기·입력·초점 없음),
// 10에 없는 항목은 그리지 않음, 그림에 고객·차량·상태·제원 값을 넣지 않음.

afterEach(cleanup)

const item = (itemId, code, name, status) => ({
  itemId, code, name, status, dueReason: null, baseRecord: null, nextDueDate: null, nextDueMileage: null, lastDecline: null, lastCaution: null,
})

const ITEMS = [
  item(1, 'ENGINE_OIL', '엔진오일', 'DUE'),
  item(2, 'AIR_CLEANER', '에어클리너', 'SOON'),
  item(3, 'AC_FILTER', '에어컨필터', 'AHEAD'),
  item(4, 'BRAKE_PAD', '브레이크패드', 'UNKNOWN'),
  item(5, 'TIRE', '타이어 상태 점검', 'AHEAD'),
  item(6, 'BATTERY', '배터리', 'UNKNOWN'),
]

const callouts = () => Array.from(document.querySelectorAll('.vd__callout'))
const markers = () => Array.from(document.querySelectorAll('.vd__marker'))

describe('VehicleDiagram', () => {
  it('6개 항목: 받은 순서대로 번호 · 항목명 · StatusBadge(서버 상태 그대로)', () => {
    render(<VehicleDiagram items={ITEMS} />)
    const rows = callouts()
    expect(rows.map((li) => li.dataset.code)).toEqual(['ENGINE_OIL', 'AIR_CLEANER', 'AC_FILTER', 'BRAKE_PAD', 'TIRE', 'BATTERY'])
    expect(rows.map((li) => li.querySelector('.vd__number').textContent)).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(rows.map((li) => li.querySelector('.vd__name').textContent)).toEqual([
      '엔진오일', '에어클리너', '에어컨필터', '브레이크패드', '타이어 상태 점검', '배터리',
    ])
    expect(rows.map((li) => li.querySelector('.status-badge').className)).toEqual([
      'status-badge status-badge--DUE',
      'status-badge status-badge--SOON',
      'status-badge status-badge--AHEAD',
      'status-badge status-badge--UNKNOWN',
      'status-badge status-badge--AHEAD',
      'status-badge status-badge--UNKNOWN',
    ])
    expect(rows.map((li) => li.querySelector('.status-badge').textContent)).toEqual(['도래', '임박', '여유', '미확인', '여유', '미확인'])
  })

  it('부품 위치의 번호 점은 StatusBadge와 같은 상태 이름으로 색을 고르고, 설명과 같은 번호', () => {
    render(<VehicleDiagram items={ITEMS} />)
    expect(markers().map((m) => [m.dataset.code, m.textContent, m.className])).toEqual([
      ['ENGINE_OIL', '1', 'vd__marker vd__marker--DUE'],
      ['AIR_CLEANER', '2', 'vd__marker vd__marker--SOON'],
      ['AC_FILTER', '3', 'vd__marker vd__marker--AHEAD'],
      ['BRAKE_PAD', '4', 'vd__marker vd__marker--UNKNOWN'],
      ['TIRE', '5', 'vd__marker vd__marker--AHEAD'],
      ['BATTERY', '6', 'vd__marker vd__marker--UNKNOWN'],
    ])
    // 엔진오일 위치(그림 좌표 196,186 / 1000×480)
    expect(markers()[0].style.left).toBe('19.6%')
    expect(markers()[0].style.top).toBe('38.75%')
    expect(document.querySelectorAll('.vd__leader')).toHaveLength(6)
  })

  it('타이어·브레이크패드는 한 항목 — 바퀴마다 상태를 따로 만들지 않는다', () => {
    render(<VehicleDiagram items={ITEMS} />)
    expect(markers().filter((m) => m.dataset.code === 'TIRE')).toHaveLength(1)
    expect(markers().filter((m) => m.dataset.code === 'BRAKE_PAD')).toHaveLength(1)
    expect(document.querySelectorAll('.status-badge')).toHaveLength(6)
  })

  it('10에 없는 항목(정비소가 끈 항목)은 점·선·설명 모두 그리지 않고, 새 문구도 만들지 않는다', () => {
    render(<VehicleDiagram items={ITEMS.filter((i) => i.code !== 'BATTERY')} />)
    expect(callouts().map((li) => li.dataset.code)).not.toContain('BATTERY')
    expect(markers()).toHaveLength(5)
    expect(document.querySelectorAll('.vd__leader')).toHaveLength(5)
    expect(document.body.textContent).not.toMatch(/관리 제외|정보 없음|배터리/)
  })

  it('전부 미확인인 차량(이력 없음)은 6개 모두 미확인', () => {
    render(<VehicleDiagram items={ITEMS.map((i) => ({ ...i, status: 'UNKNOWN' }))} />)
    expect(callouts().map((li) => li.querySelector('.status-badge').textContent)).toEqual(Array(6).fill('미확인'))
  })

  it('읽기 전용: 버튼·링크·입력·tabindex·누르기 처리가 없다', () => {
    const { container } = render(<VehicleDiagram items={ITEMS} />)
    expect(container.querySelectorAll('button, a, input, select, textarea, [tabindex], [role="button"]')).toHaveLength(0)
    expect(container.querySelector('svg').getAttribute('focusable')).toBe('false')
  })

  it('접근성: 그림 이름 + 항목 목록(색만으로 구분하지 않음), 번호·점은 화면 읽기에서 뺀다', () => {
    render(<VehicleDiagram items={ITEMS} />)
    const svg = document.querySelector('svg.vd__svg')
    expect(svg.getAttribute('role')).toBe('img')
    expect(svg.getAttribute('aria-label')).toBe('일반 승용차를 위에서 본 약식 도면')
    expect(document.querySelector('ol.vd__callouts').getAttribute('aria-label')).toBe('항목별 점검 주기 상태')
    expect(markers().every((m) => m.getAttribute('aria-hidden') === 'true')).toBe(true)
    expect(callouts().every((li) => li.querySelector('.vd__number').getAttribute('aria-hidden') === 'true')).toBe(true)
  })

  it('그림에는 고객·차량번호·상태 글자·제원 수치가 없다(정적 그림과 상태 표시 분리)', () => {
    render(<VehicleDiagram items={ITEMS} />)
    const drawing = document.querySelector('.vd-drawing')
    expect(drawing.textContent).toBe('')
    expect(drawing.querySelectorAll('text, image, use')).toHaveLength(0)
    expect(document.body.textContent).not.toMatch(/mm|정상|불량|양호/)
  })

  it('다시 불러오는 중이면 이전 상태를 흐리게 두고 aria-busy', () => {
    const { container } = render(<VehicleDiagram items={ITEMS} loading />)
    expect(container.querySelector('.vd').getAttribute('aria-busy')).toBe('true')
    expect(container.querySelector('.vd__stage').classList.contains('is-loading')).toBe(true)
  })
})
