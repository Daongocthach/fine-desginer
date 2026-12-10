import { useState } from 'react'
import { Button } from '@/common/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { SolidColorPanel } from '@/common/components/ui/solid-color-panel'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

/** A colour dot that opens the solid colour panel (hex, eyedropper, swatches) on click. */
export function ColorSwatchButton({
  color,
  label,
  disabled,
  onChange,
  className,
}: {
  color: string
  label: string
  disabled?: boolean
  onChange: (color: string) => void
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <SimpleTooltip content={`${label}: ${color}`}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={disabled}
            aria-label={label}
            className={cn(
              'size-6 shrink-0 rounded-md border border-border p-0 shadow-xs transition-transform hover:scale-110 active:scale-100',
              className,
            )}
            style={{ backgroundColor: color || 'transparent' }}
          />
        </PopoverTrigger>
      </SimpleTooltip>
      <PopoverContent className="w-68 space-y-3 p-3 text-xs" align="start">
        <SolidColorPanel value={color} onColorChange={onChange} disabled={disabled} />
      </PopoverContent>
    </Popover>
  )
}
