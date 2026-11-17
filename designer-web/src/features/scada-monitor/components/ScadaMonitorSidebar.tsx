import { Factory, Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { useScadaFactoryTree } from '../hooks/useScadaFactoryTree'
import type { ScadaFactoryItem, ScadaScreenItem } from '../types/scada-monitor.types'
import { ScadaFactoryGroup } from './ScadaFactoryGroup'

export interface ScadaMonitorSidebarProps {
  factories: ScadaFactoryItem[]
  selectedScreenId?: string | null
  onSelectScreen?: (screen: ScadaScreenItem) => void
  onSystemSettings?: () => void
  className?: string
}

/** Left navigation of the SCADA central monitor: brand, factory tree and system settings. */
export function ScadaMonitorSidebar({
  factories,
  selectedScreenId = null,
  onSelectScreen,
  onSystemSettings,
  className,
}: ScadaMonitorSidebarProps) {
  const { t } = useTranslation()
  const { isExpanded, toggle } = useScadaFactoryTree()

  return (
    <aside
      aria-label={t('scadaSidebar.ariaLabel')}
      className={cn('flex h-full w-60 shrink-0 flex-col border-r border-border bg-background', className)}
    >
      <div className="flex items-center gap-2.5 px-5 pt-5 pb-4">
        <Factory className="size-8 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0">
          <p className="truncate text-base leading-5 font-semibold text-foreground">{t('scadaSidebar.brand')}</p>
          <p className="truncate text-xs leading-4 text-muted-foreground">{t('scadaSidebar.subtitle')}</p>
        </div>
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 pb-3">
        <div className="flex h-9 items-center gap-2 px-2 pt-1 text-sm font-semibold text-foreground">
          <Factory className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="truncate">{t('scadaSidebar.factories')}</span>
        </div>
        {factories.map((factory) => (
          <ScadaFactoryGroup
            key={factory.id}
            factory={factory}
            expanded={isExpanded(factory.id)}
            selectedScreenId={selectedScreenId}
            onToggle={toggle}
            onSelectScreen={(screen) => onSelectScreen?.(screen)}
          />
        ))}
      </nav>

      <div className="border-t border-border p-3">
        <Button
          variant="ghost"
          size="sm"
          className="h-9 w-full justify-start gap-2 px-2 text-sm font-normal text-foreground"
          onClick={onSystemSettings}
        >
          <Settings className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          {t('scadaSidebar.systemSettings')}
        </Button>
      </div>
    </aside>
  )
}
