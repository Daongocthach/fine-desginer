import { useTranslation } from 'react-i18next'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { DesignerWidget, Model3DPart, Model3DSettings, WidgetAction, WidgetConfig } from '@/features/widgets/types'
import { normalizeEventName, partClickActions, actionPartKey } from '@/features/widgets/utils/event-actions.utils'
import { MAX_TOOLTIP_LENGTH, withPartStyle } from '@/features/widgets/utils/model-3d.utils'
import { WidgetActionsPanel } from '../WidgetActionsPanel'
import { InspectorHint, TextControl } from './InspectorControls'

const PART_EVENTS = ['PART_CLICK'] as const

interface Model3DPartInteractionProps {
  widget: DesignerWidget
  widgets: DesignerWidget[]
  part: Model3DPart
  settings: Model3DSettings
  projectId?: string
  onConfigChange: (patch: WidgetConfig) => void
  onActionsChange: (actions: WidgetAction[]) => void
  onOpenCode?: (assetId?: string) => void
}

/**
 * Runtime interaction of one part of a MODEL_3D widget: the tooltip shown
 * when the pointer rests on it and the actions a click runs (a PART_CLICK
 * chain whose actions carry the part key in `config.partKey`).
 */
export function Model3DPartInteraction({
  widget,
  widgets,
  part,
  settings,
  projectId,
  onConfigChange,
  onActionsChange,
  onOpenCode,
}: Model3DPartInteractionProps) {
  const { t } = useTranslation()
  const actions = partClickActions(widget.actions, part.key)
  const changeActions = (edited: WidgetAction[]) => {
    const others = (widget.actions ?? []).filter(
      (action) => normalizeEventName(action.event) !== 'PART_CLICK' || actionPartKey(action) !== part.key,
    )
    const own = edited.map((action) => ({
      ...action,
      event: 'PART_CLICK',
      config: { ...(action.config ?? {}), partKey: part.key },
    }))
    onActionsChange([...others, ...own])
  }
  return (
    <div className="space-y-2 border-t border-border p-3">
      <SimpleTooltip content={part.name}>
        <p className="truncate text-xs font-semibold text-foreground">
          {t('designer.model3d.interaction.title', { name: part.name })}
        </p>
      </SimpleTooltip>
      <TextControl
        label={t('designer.model3d.interaction.tooltip')}
        value={settings.parts[part.key]?.tooltip ?? ''}
        placeholder={t('designer.model3d.interaction.tooltipPlaceholder')}
        commitOnBlur
        onChange={(tooltip) =>
          onConfigChange({
            parts: withPartStyle(settings.parts, part.key, { tooltip: tooltip.slice(0, MAX_TOOLTIP_LENGTH) }),
          })
        }
      />
      <WidgetActionsPanel
        projectId={projectId}
        widget={widget}
        widgets={widgets}
        showTitle={false}
        scope={{ actions, events: PART_EVENTS }}
        onChange={changeActions}
        onOpenCode={onOpenCode}
      />
      <InspectorHint>{t('designer.model3d.interaction.hint')}</InspectorHint>
    </div>
  )
}
