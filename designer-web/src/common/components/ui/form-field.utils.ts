import * as React from 'react'
import type { ReactNode } from 'react'

export type FieldLabelPlacement = 'top' | 'left'

/**
 * Props dùng chung cho các control có nhãn tích hợp
 * (`Input`, `Textarea`, `NumberInput`, `SelectTrigger`).
 */
export interface FieldChromeProps {
  /** Nhãn hiển thị. Khi có, control được bọc trong `FormField` và tự liên kết `htmlFor`. */
  label?: ReactNode
  /** Dòng mô tả phụ bên dưới control (liên kết qua `aria-describedby`). */
  hint?: ReactNode
  /** Thông báo lỗi bên dưới control; đồng thời đặt `aria-invalid` cho control. */
  error?: ReactNode
  /** Vị trí nhãn: phía trên (mặc định) hoặc bên trái cùng hàng. */
  labelPlacement?: FieldLabelPlacement
  /** Class cho wrapper ngoài cùng (độ rộng, grid span, margin...). */
  containerClassName?: string
  /** Class bổ sung cho nhãn. */
  labelClassName?: string
}

/**
 * Bề mặt chung của control dạng ô nhập: bo góc lớn, nền đặc theo theme (`bg-field`:
 * trắng ở theme sáng, navy ở theme tối) và viền dịu. Trạng thái focus do từng control bổ sung.
 */
export const fieldSurfaceClassName =
  'rounded-lg border border-input bg-field text-foreground shadow-2xs transition-[color,background-color,border-color,box-shadow] duration-150 hover:border-muted-foreground/40 hover:bg-field-hover focus-visible:ring-[3px] focus-visible:ring-ring/20'

export function isRenderable(node: ReactNode) {
  return node !== undefined && node !== null && node !== false && node !== ''
}

export function hasFieldChrome({ label, hint, error }: Pick<FieldChromeProps, 'label' | 'hint' | 'error'>) {
  return isRenderable(label) || isRenderable(hint) || isRenderable(error)
}

/** Sinh id ổn định cho control cùng id của hint/error để liên kết ARIA. */
export function useFieldIds(id: string | undefined, { hint, error }: Pick<FieldChromeProps, 'hint' | 'error'>) {
  const generatedId = React.useId()
  const controlId = id ?? generatedId
  return {
    controlId,
    hintId: isRenderable(hint) ? `${controlId}-hint` : undefined,
    errorId: isRenderable(error) ? `${controlId}-error` : undefined,
  }
}

export function joinIds(...ids: Array<string | undefined>) {
  const value = ids.filter(Boolean).join(' ')
  return value || undefined
}
