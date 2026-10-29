import { useRef, type KeyboardEvent } from 'react'
import type { WidgetComponentProps } from '../types'

/** Selection and arrow-key navigation of a writable radio group. */
export function useRadioGroupNavigation(
  options: Array<{ label: string; value: string }>,
  selected: string,
  onValueChange: WidgetComponentProps['onValueChange'],
) {
  const optionRefs = useRef<Array<HTMLSpanElement | null>>([])
  const selectedIndex = options.findIndex((option) => option.value === selected)
  const choose = (index: number) => {
    const option = options[index]
    if (!option) return
    optionRefs.current[index]?.focus()
    if (option.value !== selected) void onValueChange?.(option.value)
  }
  // Arrow keys move the selection (and write it), like a native radio group.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>, index: number) => {
    const step =
      event.key === 'ArrowDown' || event.key === 'ArrowRight'
        ? 1
        : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
          ? -1
          : 0
    if (step !== 0) {
      event.preventDefault()
      choose((index + step + options.length) % options.length)
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      choose(index)
    }
  }
  return { optionRefs, selectedIndex, choose, onKeyDown }
}
