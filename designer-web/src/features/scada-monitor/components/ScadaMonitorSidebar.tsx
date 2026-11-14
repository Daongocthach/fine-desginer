import { Factory, LayoutDashboard, Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { useScadaFactoryTree } from '../hooks/useScadaFactoryTree'
import type { ScadaFactoryItem, ScadaScreenItem } from '../types/scada-monitor.types'
import { ScadaFactoryGroup } from './ScadaFactoryGroup'

export interface ScadaMonitorSidebarProps {
  factories: ScadaFactoryItem[]
  selectedScreenId?: string | null
  dashboardActive?: boolean
  onSelectScreen?: (screen: ScadaScreenItem) => void
  onDashboard?: () => void
  onSystemSettings?: () => void
  className?: string
}

/** Left navigation of the SCADA central monitor: brand, dashboard link, factory tree and system settings. */
export function ScadaMonitorSidebar({
  factories,
  selectedScreenId = null,
  dashboardActive = false,
  onSelectScreen,
  onDashboard,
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
      <div className="flex items-center gap-3 px-4 pt-5 pb-4">
        <Factory className="size-8 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0">
          <p className="truncate text-base leading-5 font-semibold text-foreground">{t('scadaSidebar.brand')}</p>
          <p className="truncate text-xs leading-4 text-muted-foreground">{t('scadaSidebar.subtitle')}</p>
        </div>
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 pb-3">
        <Button
          variant="ghost"
          size="sm"
          aria-current={dashboardActive ? 'page' : undefined}
          className={cn(
            'h-9 w-full justify-start gap-2 px-2 text-sm',
            dashboardActive
              ? 'bg-primary/10 font-medium text-primary hover:bg-primary/15 hover:text-primary'
              : 'font-normal text-foreground',
          )}
          onClick={onDashboard}
        >
          <LayoutDashboard className="size-4 shrink-0" aria-hidden="true" />
          {t('scadaSidebar.dashboard')}
        </Button>

        <p className="px-2 pt-4 pb-1 text-xs font-medium text-muted-foreground">{t('scadaSidebar.factories')}</p>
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
