import { ChevronDown, ChevronRight, Factory, Monitor } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import type { ScadaFactoryItem, ScadaScreenItem } from '../types/scada-monitor.types'

interface ScadaFactoryGroupProps {
  factory: ScadaFactoryItem
  expanded: boolean
  selectedScreenId: string | null
  onToggle: (factoryId: string) => void
  onSelectScreen: (screen: ScadaScreenItem) => void
}

/** One factory in the sidebar tree: a collapsible header followed by its screens. */
export function ScadaFactoryGroup({
  factory,
  expanded,
  selectedScreenId,
  onToggle,
  onSelectScreen,
}: ScadaFactoryGroupProps) {
  const { t } = useTranslation()
  const Chevron = expanded ? ChevronDown : ChevronRight

  return (
    <Collapsible open={expanded} onOpenChange={() => onToggle(factory.id)}>
      <CollapsibleTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-9 w-full justify-start gap-2 px-2 text-sm font-semibold text-foreground"
          aria-label={t('scadaSidebar.toggleFactory', { name: factory.name })}
        >
          <Factory className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="truncate">{factory.name}</span>
          <Chevron className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-0.5 pt-0.5 pl-6">
        {factory.screens.map((screen) => {
          const selected = screen.id === selectedScreenId
          return (
            <Button
              key={screen.id}
              variant="ghost"
              size="sm"
              aria-current={selected ? 'page' : undefined}
              className={
                selected
                  ? 'h-8 w-full justify-start gap-2 bg-primary/10 px-2 text-sm font-medium text-primary hover:bg-primary/15 hover:text-primary'
                  : 'h-8 w-full justify-start gap-2 px-2 text-sm font-normal text-muted-foreground hover:text-foreground'
              }
              onClick={() => onSelectScreen(screen)}
            >
              <Monitor className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{screen.name}</span>
            </Button>
          )
        })}
      </CollapsibleContent>
    </Collapsible>
  )
}
