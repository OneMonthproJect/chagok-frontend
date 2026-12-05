// S-07 약식 도면 「상세도면」(차량 구조 참고도) — 패널·부위 이름·위치 (chagok-frontend#113 후속, chagok-docs#306).
// - 읽기 전용 참고 그림이다. 부위마다 상태·점검 결과·입력·주기가 없다(00 P2 「상세 점검」이 아님).
// - 정기 관리 6개 항목(08 0.4 code)이 놓인 부위는 managed(차콜 + 「정기 관리」), 나머지는 일반 구조 참고 부위(실버, 이름만).
//   일반 부위에 「점검 안 함」·「고장」·「정상」 같은 뜻을 붙이지 않는다.
// - 그림은 VehicleDetailDrawings(패널 id별 정적 SVG), 좌표는 패널 viewBox 기준. 데이터(API)를 쓰지 않는다.

import type { ItemCode } from './types'

export const DETAIL_TITLE = '차량 구조 참고도'
export const DETAIL_NOTE = '구조를 이해하기 위한 일반 승용차 참고 그림입니다. 부위별 상태나 점검 결과를 나타내지 않습니다.'
export const DETAIL_LEGEND = {
  managed: '정기 관리 항목 (점검 주기 상태는 기본점검에서)',
  general: '일반 구조 참고 부위',
} as const
export const MANAGED_TAG = '정기 관리'

export interface DetailPart {
  key: string
  label: string
  /** 정기 관리 6개 항목이면 그 code */
  itemCode: ItemCode | null
  anchor: { x: number; y: number }
  row: 'top' | 'bottom'
  slotX: number
}

export interface DetailPanel {
  id: 'exterior' | 'engine' | 'brake' | 'tire' | 'underbody'
  title: string
  imageLabel: string
  viewBox: { width: number; height: number }
  /** 작은 패널: 좁은 칸 목록 전환 기준이 440px */
  small: boolean
  wide: boolean
  captions: { x: number; text: string }[]
  parts: DetailPart[]
}

const part = (
  key: string,
  label: string,
  itemCode: ItemCode | null,
  anchor: [number, number],
  row: 'top' | 'bottom',
  slotX: number,
): DetailPart => ({ key, label, itemCode, anchor: { x: anchor[0], y: anchor[1] }, row, slotX })

export const DETAIL_PANELS: DetailPanel[] = [
  {
    id: 'exterior',
    title: '외관 4면도',
    imageLabel: '일반 승용차의 정면·측면·후면·상부 외관',
    viewBox: { width: 1000, height: 240 },
    small: false,
    wide: true,
    captions: [
      { x: 110, text: '정면도' },
      { x: 430, text: '측면도' },
      { x: 750, text: '후면도' },
      { x: 920, text: '상부도' },
    ],
    parts: [
      part('LIGHTS', '등화장치', null, [52, 131], 'top', 110),
      part('AC_FILTER', '에어컨필터', 'AC_FILTER', [352, 145], 'top', 390),
      part('CABIN', '실내', null, [470, 150], 'top', 660),
    ],
  },
  {
    id: 'engine',
    title: '엔진룸',
    imageLabel: '보닛을 연 엔진룸을 앞에서 본 그림',
    viewBox: { width: 600, height: 300 },
    small: true,
    wide: false,
    captions: [],
    parts: [
      part('BRAKE_FLUID', '브레이크액', null, [130, 84], 'top', 100),
      part('ENGINE_OIL', '엔진오일', 'ENGINE_OIL', [244, 133], 'top', 300),
      part('BATTERY', '배터리', 'BATTERY', [485, 110], 'top', 500),
      part('AIR_CLEANER', '에어클리너', 'AIR_CLEANER', [112, 154], 'bottom', 100),
      part('COOLING', '냉각계통', null, [300, 232], 'bottom', 300),
      part('WASHER', '워셔액', null, [505, 186], 'bottom', 500),
    ],
  },
  {
    id: 'brake',
    title: '브레이크',
    imageLabel: '바퀴를 뗀 브레이크(디스크·캘리퍼·패드)를 옆에서 본 그림',
    viewBox: { width: 600, height: 300 },
    small: true,
    wide: false,
    captions: [],
    parts: [
      part('CALIPER', '브레이크 캘리퍼', null, [299, 52], 'top', 140),
      part('BRAKE_PAD', '브레이크패드', 'BRAKE_PAD', [336, 94], 'top', 450),
      part('DISC', '브레이크 디스크', null, [196, 226], 'bottom', 220),
    ],
  },
  {
    id: 'tire',
    title: '타이어',
    imageLabel: '타이어와 휠을 옆에서 본 그림',
    viewBox: { width: 600, height: 300 },
    small: true,
    wide: false,
    captions: [],
    parts: [
      part('SIDEWALL', '사이드월', null, [212, 108], 'top', 140),
      part('TIRE', '타이어(트레드)', 'TIRE', [392, 83], 'top', 450),
      part('WHEEL', '휠', null, [318, 214], 'bottom', 300),
    ],
  },
  {
    id: 'underbody',
    title: '차량 하부',
    imageLabel: '차량 하부를 아래에서 본 그림(앞이 왼쪽)',
    viewBox: { width: 600, height: 300 },
    small: true,
    wide: false,
    captions: [],
    parts: [
      part('FRAME', '차체 프레임', null, [300, 98], 'top', 180),
      part('SUSPENSION', '서스펜션', null, [490, 90], 'top', 450),
      part('DRIVESHAFT', '구동축', null, [140, 214], 'bottom', 150),
      part('EXHAUST', '배기계통', null, [350, 150], 'bottom', 420),
    ],
  },
]
