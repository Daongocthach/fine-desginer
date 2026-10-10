import { useRef, useImperativeHandle, type ForwardedRef } from 'react'

export function useSymbolInsertion<T extends HTMLInputElement | HTMLTextAreaElement>(ref: ForwardedRef<T>) {
  const fieldRef = useRef<T | null>(null)
  const selection = useRef<{ start: number; end: number } | null>(null)
  useImperativeHandle(ref, () => fieldRef.current as T)
  return {
    ref: fieldRef,
    insert: (symbol: string) => {
      const field = fieldRef.current
      if (!field || field.disabled || field.readOnly) return
      const start = field.selectionStart ?? field.value.length
      const end = field.selectionEnd ?? start
      const value = field.value.slice(0, start) + symbol + field.value.slice(end)
      if (field.maxLength >= 0 && value.length > field.maxLength) return
      const prototype =
        field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(field, value)
      field.dispatchEvent(new Event('input', { bubbles: true }))
      selection.current = { start: start + symbol.length, end: start + symbol.length }
    },
    restoreFocus: () => {
      const field = fieldRef.current
      field?.focus()
      if (field && selection.current) field.setSelectionRange(selection.current.start, selection.current.end)
      selection.current = null
    },
  }
}
