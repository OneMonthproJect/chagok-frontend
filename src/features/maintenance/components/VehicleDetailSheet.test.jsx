// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, render } from '@/shared/lib/domTest'
import DiagramViewToggle from './DiagramViewToggle.jsx'
import VehicleDetailSheet from './VehicleDetailSheet.jsx'
import VehicleDiagramViews from './VehicleDiagramViews.jsx'

// S-07 상세도면·보기 전환 (chagok-docs#306): 읽기 전용 참고 그림, 정기 관리 부위는 「정기 관리」 글자로도 구분,
// 상태 표시 없음, 보기 전환은 기본점검 / 상세도면 / 함께 보기.

afterEach(cleanup)

describe('VehicleDetailSheet', () => {
  it('패널 5개와 그림 이름, 범례·안내', () => {
    render(<VehicleDetailSheet />)
    const panels = Array.from(document.querySelectorAll('.vds-panel'))
    expect(panels.map((p) => p.querySelector('h3').textContent)).toEqual(['외관 4면도', '엔진룸', '브레이크', '타이어', '차량 하부'])
    expect(panels.every((p) => p.querySelector('svg[role="img"]').getAttribute('aria-label'))).toBe(true)
    expect(document.querySelector('.vds__legend').textContent).toContain('정기 관리 항목')
    expect(document.querySelector('.vds__legend').textContent).toContain('일반 구조 참고 부위')
    expect(document.querySelector('.vds__note').textContent).toContain('부위별 상태나 점검 결과를 나타내지 않습니다')
  })

  it('정기 관리 부위 6곳만 「정기 관리」 글자, 일반 부위는 이름만 — 색만으로 구분하지 않는다', () => {
    render(<VehicleDetailSheet />)
    const managed = Array.from(document.querySelectorAll('.vd__callout--managed'))
    expect(managed.map((li) => li.querySelector('.vd__name').textContent)).toEqual([
      '에어컨필터', '엔진오일', '배터리', '에어클리너', '브레이크패드', '타이어(트레드)',
    ])
    expect(managed.every((li) => li.querySelector('.vd__tag').textContent === '정기 관리')).toBe(true)
    const general = Array.from(document.querySelectorAll('.vd__callout--general'))
    expect(general).toHaveLength(13)
    expect(general.some((li) => li.querySelector('.vd__tag'))).toBe(false)
  })

  it('점검 주기 상태를 보이지 않는다(StatusBadge·상태 색 점 없음)', () => {
    render(<VehicleDetailSheet />)
    expect(document.querySelectorAll('.status-badge')).toHaveLength(0)
    expect(document.querySelectorAll('[class*="vd__marker--UNKNOWN"], [class*="vd__marker--DUE"], [class*="vd__marker--SOON"], [class*="vd__marker--AHEAD"]')).toHaveLength(0)
    expect(document.body.textContent).not.toMatch(/미확인|여유|임박|도래|고장|정상|불량|점검 안 함/)
  })

  it('읽기 전용: 버튼·링크·입력·tabindex가 없고, 그림에는 글자·외부 그림이 없다', () => {
    const { container } = render(<VehicleDetailSheet />)
    expect(container.querySelectorAll('button, a, input, select, textarea, [tabindex], [role="button"]')).toHaveLength(0)
    expect(container.querySelectorAll('svg text, svg image, svg use')).toHaveLength(0)
  })
})

describe('DiagramViewToggle', () => {
  it('세 보기 버튼, 고른 것만 aria-pressed, 누르면 그 값으로 알린다', () => {
    const onChange = vi.fn()
    render(<DiagramViewToggle value="basic" onChange={onChange} />)
    const group = document.querySelector('[role="group"]')
    expect(group.getAttribute('aria-label')).toBe('도면 보기')
    const buttons = Array.from(group.querySelectorAll('button'))
    expect(buttons.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['기본점검', 'true'],
      ['상세도면', 'false'],
      ['함께 보기', 'false'],
    ])
    click(buttons[2])
    expect(onChange).toHaveBeenCalledWith('both')
  })
})

describe('VehicleDiagramViews', () => {
  const basic = <p className="basic-probe">기본점검 내용</p>

  it('basic: 기본점검만', () => {
    render(<VehicleDiagramViews view="basic" basic={basic} />)
    expect(document.querySelector('.basic-probe')).not.toBeNull()
    expect(document.querySelector('.vds')).toBeNull()
  })

  it('detail: 상세도면만', () => {
    render(<VehicleDiagramViews view="detail" basic={basic} />)
    expect(document.querySelector('.basic-probe')).toBeNull()
    expect(document.querySelector('.vds')).not.toBeNull()
  })

  it('both: 기본점검과 차량 구조 참고도를 함께, 각 부분에 제목', () => {
    render(<VehicleDiagramViews view="both" basic={basic} />)
    expect(document.querySelector('.basic-probe')).not.toBeNull()
    expect(document.querySelector('.vds')).not.toBeNull()
    expect(Array.from(document.querySelectorAll('.vd-both__title')).map((h) => h.textContent)).toEqual(['기본점검', '차량 구조 참고도'])
  })
})
