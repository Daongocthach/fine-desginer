import { useRef } from 'react'
import { Check } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { PopoverContent } from '@/common/components/ui/popover'

export function NumberFieldPresets({
  id,
  label,
  values,
  value,
  unit,
  onSelect,
}: {
  id: string
  label: string
  values: readonly number[]
  value: number
  unit?: string
  onSelect: (value: number) => void
}) {
  const { t } = useTranslation()
  const selectedRef = useRef<HTMLButtonElement>(null)
  const theme = {
    '--popover': '#ffffff',
    '--popover-foreground': '#202124',
    '--foreground': '#202124',
    '--border': '#e5e7eb',
    '--accent': '#f7f7fa',
    '--accent-foreground': '#202124',
    '--secondary': '#f1f0ff',
    '--secondary-foreground': '#635beb',
    '--ring': '#635beb',
  } as CSSProperties
  return (
    <PopoverContent
      style={theme}
      side="bottom"
      align="start"
      className="w-[max(10rem,var(--radix-popover-trigger-width))] max-h-56 overflow-y-auto p-1"
      onOpenAutoFocus={(event) => {
        event.preventDefault()
        selectedRef.current?.scrollIntoView?.({ block: 'nearest' })
      }}
      onCloseAutoFocus={(event) => event.preventDefault()}
    >
      <div id={id} role="listbox" aria-label={t('designer.inspector.numberPresets', { name: label })}>
        {values.map((preset) => (
          <Button
            key={preset}
            ref={value === preset ? selectedRef : undefined}
            type="button"
            variant={value === preset ? 'secondary' : 'ghost'}
            size="sm"
            role="option"
            aria-selected={value === preset}
            className="w-full justify-start font-mono text-xs"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelect(preset)}
          >
            {preset}
            {unit ? ` ${unit}` : ''}
            {value === preset && <Check size={12} className="ml-auto" aria-hidden="true" />}
          </Button>
        ))}
      </div>
    </PopoverContent>
  )
}
