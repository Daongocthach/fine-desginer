import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ImageOff, RotateCcw } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { ColorInput } from '@/common/components/ui/color-input'
import { Label } from '@/common/components/ui/label'
import { Slider } from '@/common/components/ui/slider'
import { Switch } from '@/common/components/ui/switch'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { scadaSymbolUrl } from '@/features/widgets/utils/scada-symbols.utils'
import { cn } from '@/utils/cn'

/** Lucide look controls (color, stroke, size) shown in the picker's settings popover. */
export function IconCustomizerFields({
  color,
  onColorChange,
  strokeWidth,
  onStrokeWidthChange,
  size,
  onSizeChange,
  absoluteStrokeWidth,
  onAbsoluteStrokeWidthChange,
  onReset,
}: {
  color: string
  onColorChange: (color: string) => void
  strokeWidth: number
  onStrokeWidthChange: (value: number) => void
  size: number
  onSizeChange: (value: number) => void
  absoluteStrokeWidth: boolean
  onAbsoluteStrokeWidthChange: (value: boolean) => void
  onReset: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">{t('designer.palette.iconDialog.customizer')}</span>
        <SimpleTooltip content={t('designer.palette.iconDialog.reset')}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onReset}
            aria-label={t('designer.palette.iconDialog.reset')}
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            <RotateCcw size={14} />
          </Button>
        </SimpleTooltip>
      </div>
      <ColorInput
        label={t('designer.palette.iconDialog.color')}
        value={color}
        onValueChange={onColorChange}
        showOpacity={false}
        className="h-8 font-mono text-xs"
        swatchClassName="h-8 w-8"
      />
      <RangeField
        label={t('designer.palette.iconDialog.strokeWidth')}
        value={strokeWidth}
        min={0.5}
        max={3.5}
        step={0.25}
        onChange={onStrokeWidthChange}
      />
      <RangeField
        label={t('designer.palette.iconDialog.size')}
        value={size}
        min={16}
        max={64}
        step={2}
        onChange={onSizeChange}
      />
      <div className="flex items-center justify-between pt-1">
        <Label
          htmlFor="icon-absolute-stroke-switch"
          className="cursor-pointer select-none text-xs font-medium text-foreground"
        >
          {t('designer.palette.iconDialog.absoluteStrokeWidth')}
        </Label>
        <Switch
          id="icon-absolute-stroke-switch"
          checked={absoluteStrokeWidth}
          onCheckedChange={onAbsoluteStrokeWidthChange}
        />
      </div>
    </div>
  )
}

export function RangeField({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="font-mono text-2xs text-muted-foreground">{value}px</span>
      </div>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([next]) => onChange(next)}
        aria-label={label}
      />
    </div>
  )
}

/** Lazy SCADA preview with loading and error states; keeps the aspect ratio. */
export function ScadaThumbnail({ id }: { id: string }) {
  const { t } = useTranslation()
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const url = scadaSymbolUrl(id)
  return (
    <span
      className={cn(
        // Fixed-color symbols are drawn for light screens: preview them on white in both themes.
        'relative flex h-20 w-full items-center justify-center rounded-lg bg-hmi-surface p-1',
        state === 'loading' && 'animate-pulse',
      )}
    >
      {url && state !== 'error' ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          draggable={false}
          onLoad={() => setState('ready')}
          onError={() => setState('error')}
          className="h-full w-full object-contain"
        />
      ) : (
        <span className="flex flex-col items-center gap-1 text-3xs text-muted-foreground">
          <ImageOff size={16} aria-hidden="true" />
          {t('designer.palette.iconDialog.previewError')}
        </span>
      )}
    </span>
  )
}
