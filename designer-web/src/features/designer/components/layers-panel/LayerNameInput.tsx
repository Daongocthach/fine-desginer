import { useCallback, useEffect, useRef, useState } from 'react'

/** Inline rename of a layer: Enter, blur or click outside saves, Escape cancels (`null`). */
export function LayerNameInput({
  initial,
  placeholder,
  label,
  onDone,
}: {
  initial: string
  placeholder: string
  label: string
  onDone: (name: string | null) => void
}) {
  const [value, setValue] = useState(initial)
  const inputRef = useRef<HTMLInputElement>(null)
  const doneRef = useRef(false)

  const finish = useCallback(
    (name: string | null) => {
      if (doneRef.current) return
      doneRef.current = true
      onDone(name)
    },
    [onDone],
  )

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (inputRef.current && !inputRef.current.contains(event.target as Node)) {
        finish(inputRef.current.value)
      }
    }
    window.addEventListener('pointerdown', handlePointerDown, { capture: true })
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, { capture: true })
    }
  }, [finish])

  return (
    <input
      ref={inputRef}
      autoFocus
      aria-label={label}
      value={value}
      placeholder={placeholder}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setValue(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter') finish(value)
        if (event.key === 'Escape') finish(null)
      }}
      onBlur={() => finish(inputRef.current ? inputRef.current.value : value)}
      className="h-6 min-w-0 flex-1 rounded-md border border-primary bg-field px-1.5 text-2xs font-semibold text-foreground outline-none"
    />
  )
}
