import { Button } from '@/common/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { paintToCss } from '@/common/utils/color-paint.utils'
import { DEFAULT_SERIES_COLORS } from '@/features/widgets/utils/chart-series.utils'
import { cn } from '@/utils/cn'
import { ColorControl } from './InspectorControls'

/** Colour swatch of a series: opens the usual colours and a hex field. */
export function SeriesColorButton({
  label,
  color,
  onChange,
}: {
  label: string
  color: string
  onChange: (color: string) => void
}) {
  return (
    <Popover>
      <SimpleTooltip content={label}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={label}
            className="h-8.5 w-7 shrink-0 p-0 hover:bg-accent/60"
          >
            <span
              className="size-4.5 rounded-md border border-foreground/20 shadow-2xs"
              style={paintToCss(color, 'background')}
            />
          </Button>
        </PopoverTrigger>
      </SimpleTooltip>
      <PopoverContent className="w-60 p-3" side="left" align="start">
        <div className="mb-3 grid grid-cols-8 gap-1.5">
          {DEFAULT_SERIES_COLORS.map((swatch) => (
            <SimpleTooltip key={swatch} content={swatch}>
              <Button
                type="button"
                variant={null}
                size={null}
                aria-label={swatch}
                onClick={() => onChange(swatch)}
                className={cn(
                  'size-5 rounded-md border border-border p-0 transition-transform hover:scale-110',
                  swatch.toLowerCase() === color.toLowerCase() &&
                    'ring-2 ring-primary ring-offset-1 ring-offset-background',
                )}
                style={{ backgroundColor: swatch }}
              />
            </SimpleTooltip>
          ))}
        </div>
        <ColorControl label={label} value={color} onChange={onChange} />
      </PopoverContent>
    </Popover>
  )
}
