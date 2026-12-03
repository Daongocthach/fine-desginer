import { ArrowDown, ArrowUp, BringToFront, SendToBack, Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { DesignerWidget } from '@/features/widgets/types'
import type { LayerOrder } from '../../utils/widget-arrange.utils'

interface LayersSearchHeaderProps {
  search: string
  onSearchChange: (value: string) => void
  singleSelected?: DesignerWidget
  orderAvailable: Record<LayerOrder, boolean>
  onArrange: (order: LayerOrder) => void
}

export function LayersSearchHeader({
  search,
  onSearchChange,
  singleSelected,
  orderAvailable,
  onArrange,
}: LayersSearchHeaderProps) {
  const { t } = useTranslation()
  return (
    <div className="shrink-0 border-b border-border p-2.5">
      <div className="relative">
        <Input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t('designer.layers.searchPlaceholder')}
          aria-label={t('designer.layers.searchPlaceholder')}
          startIcon={<Search size={14} className="text-muted-foreground" />}
          className="h-8 pl-8 pr-8 text-xs"
        />
        {search && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onSearchChange('')}
            aria-label={t('designer.sidebar.clearSearch')}
            className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <X size={12} aria-hidden="true" />
          </Button>
        )}
      </div>
      {singleSelected && (
        <div
          role="toolbar"
          aria-label={t('designer.layers.orderToolbar', {
            name: singleSelected.name || t(`designer.palette.items.${singleSelected.type}`, singleSelected.type),
          })}
          className="mt-2 flex items-center justify-between gap-2"
        >
          <span className="truncate text-2xs font-medium text-muted-foreground">{t('designer.layers.order')}</span>
          <div className="flex shrink-0 items-center gap-0.5">
            {(
              [
                { order: 'front', label: t('designer.canvas.bringToFront'), icon: BringToFront },
                { order: 'forward', label: t('designer.tools.bringForward'), icon: ArrowUp },
                { order: 'backward', label: t('designer.tools.sendBackward'), icon: ArrowDown },
                { order: 'back', label: t('designer.canvas.sendToBack'), icon: SendToBack },
              ] as const
            ).map(({ order, label, icon: Icon }) => (
              <SimpleTooltip key={order} content={label}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={label}
                  disabled={!orderAvailable[order]}
                  onClick={() => onArrange(order)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <Icon size={14} />
                </Button>
              </SimpleTooltip>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
