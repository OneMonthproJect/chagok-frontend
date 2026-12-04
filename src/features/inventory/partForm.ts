// 부품 등록(77)·수정(78) 폼의 값·검사·본문 (S-14, 계약 chagok-docs#335 issuecomment-7396500191). 화면은 PartFormModal.
import type { Part, PartCategory, PartCreateRequest, PartUpdateRequest, PartUnit } from './types'
import { optionalText, parseQuantity, textError, type TextField } from './inventoryRules'

export interface PartFormValues {
  partNo: string
  name: string
  category: PartCategory
  manufacturer: string
  spec: string
  location: string
  supplierName: string
  unit: PartUnit
  initialQuantity: string
  safetyQuantity: string
}
export type PartFormField = keyof PartFormValues

export const TEXT_FIELDS = ['partNo', 'name', 'manufacturer', 'spec', 'location', 'supplierName'] as const satisfies readonly TextField[]
export const ALL_FIELDS: PartFormField[] = [...TEXT_FIELDS, 'category', 'unit', 'initialQuantity', 'safetyQuantity']
export const PART_LABEL: Record<TextField, string> = {
  memo: '메모',
  partNo: '품번(내부 코드)',
  name: '부품 이름',
  manufacturer: '제조사',
  spec: '규격',
  location: '보관 위치',
  supplierName: '공급업체',
}

export function initialValues(part: Part | null): PartFormValues {
  if (!part) {
    return { partNo: '', name: '', category: 'ETC', manufacturer: '', spec: '', location: '', supplierName: '', unit: 'EA', initialQuantity: '0', safetyQuantity: '0' }
  }
  const text = (v: string | null) => v ?? ''
  return {
    partNo: part.partNo,
    name: part.name,
    category: part.category,
    manufacturer: text(part.manufacturer),
    spec: text(part.spec),
    location: text(part.location),
    supplierName: text(part.supplierName),
    unit: part.unit,
    initialQuantity: '',
    safetyQuantity: String(part.safetyQuantity),
  }
}

/** 칸 하나의 화면 검사. 수정 때 최초 재고 칸은 없다 */
export function partFieldError(field: PartFormField, values: PartFormValues, editing: boolean): string | undefined {
  if ((TEXT_FIELDS as readonly string[]).includes(field)) return textError(field as TextField, values[field])
  if (field === 'initialQuantity') return editing ? undefined : parseQuantity(values.initialQuantity, values.unit).error
  if (field === 'safetyQuantity') return parseQuantity(values.safetyQuantity, values.unit).error
  return undefined
}

/** 77 본문 */
export function partCreateBody(values: PartFormValues): PartCreateRequest {
  return {
    partNo: values.partNo.trim(),
    name: values.name.trim(),
    category: values.category,
    manufacturer: optionalText(values.manufacturer),
    spec: optionalText(values.spec),
    unit: values.unit,
    initialQuantity: parseQuantity(values.initialQuantity, values.unit).value as number,
    safetyQuantity: parseQuantity(values.safetyQuantity, values.unit).value as number,
    location: optionalText(values.location),
    supplierName: optionalText(values.supplierName),
  }
}

/** 78 본문: 바뀐 칸만 + version. 바뀐 것이 없으면 null. 선택 칸을 비우면 ""를 보낸다(null은 「그대로」 — #335 빈칸 확정 8) */
export function partUpdateBody(part: Part, values: PartFormValues): PartUpdateRequest | null {
  const body: Record<string, string | number | null> = {}
  for (const field of TEXT_FIELDS) {
    const trimmed = values[field].trim()
    const required = field === 'partNo' || field === 'name'
    const next = required ? trimmed : optionalText(values[field])
    const before = part[field] ?? null
    if (next !== before) body[field] = trimmed
  }
  if (values.category !== part.category) body.category = values.category
  const safety = parseQuantity(values.safetyQuantity, part.unit).value
  if (safety !== undefined && safety !== part.safetyQuantity) body.safetyQuantity = safety
  return Object.keys(body).length === 0 ? null : ({ ...body, version: part.version } as PartUpdateRequest)
}
