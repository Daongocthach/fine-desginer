import { ChevronDown, ChevronRight, Monitor } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useDesignerActions } from '../../stores/designer.store'

interface LayerScreenRowProps {
  name?: string
  widgetCount: number
  collapsed: boolean
  onToggleCollapsed: () => void
}

export function LayerScreenRow({
  name,
  widgetCount,
  collapsed: isScreenRootCollapsed,
  onToggleCollapsed,
}: LayerScreenRowProps) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  return (
    <div
      className="group relative flex h-8 w-full cursor-pointer items-center justify-between gap-1 rounded-md pl-1 pr-2 text-left text-foreground transition-colors hover:bg-accent"
      onClick={actions.clearSelection}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <SimpleTooltip
          content={isScreenRootCollapsed ? t('designer.layers.expandScreen') : t('designer.layers.collapseScreen')}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={(e) => {
              e.stopPropagation()
              onToggleCollapsed()
            }}
            aria-expanded={!isScreenRootCollapsed}
            className="h-5 w-4 shrink-0 text-muted-foreground hover:text-foreground"
            aria-label={isScreenRootCollapsed ? t('designer.layers.expandScreen') : t('designer.layers.collapseScreen')}
          >
            {isScreenRootCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
          </Button>
        </SimpleTooltip>
        <Monitor aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.9} />
        <SimpleTooltip content={name || t('designer.properties.screen')}>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={(e) => {
              e.stopPropagation()
              actions.clearSelection()
            }}
            className="block h-auto min-w-0 flex-1 truncate p-0 text-left text-xs! font-semibold text-foreground hover:bg-transparent active:scale-100"
          >
            {name || t('designer.properties.screen')}
          </Button>
        </SimpleTooltip>
      </div>
      <span className="shrink-0 text-3xs tabular-nums text-muted-foreground">
        {t('designer.layers.widgetCount', { count: widgetCount })}
      </span>
    </div>
  )
}
