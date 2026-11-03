import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useDesignerActions, useDesignerStore } from '../stores/designer.store'
import { widgetDisplayName, widgetTypeIcon } from '../utils/widget-display.utils'

/** Widgets a chat message was about (selected when it was sent); clicking one selects it again. */
export function AgentMessageWidgets({ widgetIds }: { widgetIds: string[] }) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  const widgets = useDesignerStore(
    useShallow((s) => widgetIds.flatMap((id) => s.widgets.find((widget) => widget.id === id) ?? [])),
  )
  const deleted = widgetIds.length - widgets.length

  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {widgets.map((widget) => {
        const name = widgetDisplayName(t, widget)
        const Icon = widgetTypeIcon(widget.type)
        return (
          <SimpleTooltip key={widget.id} content={t('designer.agent.selectWidget', { name })}>
            <Button
              type="button"
              variant="ghost"
              className="h-5 max-w-[160px] gap-1 rounded-md bg-primary-foreground/15 px-1.5 text-3xs font-medium text-current hover:bg-primary-foreground/25 hover:text-current"
              onClick={() => actions.select([widget.id])}
              aria-label={t('designer.agent.selectWidget', { name })}
            >
              <Icon size={11} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{name}</span>
            </Button>
          </SimpleTooltip>
        )
      })}
      {deleted > 0 && (
        <span className="inline-flex h-5 items-center rounded-md px-1.5 text-3xs opacity-70">
          {t('designer.agent.deletedWidgets', { count: deleted })}
        </span>
      )}
    </div>
  )
}
