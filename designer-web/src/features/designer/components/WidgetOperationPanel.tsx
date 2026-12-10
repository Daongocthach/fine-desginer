import { useTranslation } from 'react-i18next'
import { WidgetCodePanel } from '@/features/project-code/components/WidgetCodePanel'
import { inlineHtmlOf } from '@/features/project-code/utils/inline-html.utils'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { DataBindingPanel } from './DataBindingPanel'
import { OpenModel3DEditorButton } from './inspector/OpenModel3DEditorButton'
import { InspectorCardList, InspectorDot, InspectorSection, InspectorToggle } from './InspectorSection'
import { CountBadge } from '@/common/components/ui/count-badge'
import { Input } from '@/common/components/ui/input'
import { STRICT_DATA_TYPES } from '../constants/inspector.constants'
import { TextTemplateField } from './text-template/TextTemplateField'
import { HtmlSourceFields } from './HtmlSourceFields'
import { htmlSourceOf } from '@/features/widgets/utils/web-view.utils'
import { WidgetActionsPanel } from './WidgetActionsPanel'

interface WidgetOperationPanelProps {
  widget: DesignerWidget
  widgets: DesignerWidget[]
  projectId?: string
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
  onOpenCode?: (id?: string) => void
}

export function WidgetOperationPanel({
  widget,
  widgets,
  projectId,
  onChange,
  onConfigChange,
  onOpenCode,
}: WidgetOperationPanelProps) {
  const { t } = useTranslation()
  const type = widget.type.toUpperCase()
  const config = widget.config
  const designOwnsClick = type === 'BUTTON' || type === 'PUSH_BUTTON'
  const hasCode =
    Boolean(inlineHtmlOf(config)) || typeof config.htmlAssetId === 'string' || typeof config.scriptAssetId === 'string'
  // An HTML widget reads, writes and reacts in its code: the tab shows the code and the tags it uses.
  // Bindings and actions saved before stay listed (they still run) until they are removed.
  const htmlWidget = type === 'HTML' || Boolean(inlineHtmlOf(config))
  const webView = type === 'HTML' && htmlSourceOf(config) === 'url'
  const showBindings = !htmlWidget || webView || (widget.bindings ?? []).length > 0
  const showEvents = !designOwnsClick && (!htmlWidget || (widget.actions ?? []).length > 0)

  const bindingCount = (widget.bindings ?? []).length
  const actionCount = (widget.actions ?? []).filter((a) => a.event !== 'PART_CLICK').length
  // Events label: CLICK is the only supported event summary dot.
  const clickAction = (widget.actions ?? []).find((a) => a.event === 'CLICK' || !a.event)
  const currentEventLabel = clickAction?.action
    ? t(`designer.actions.${clickAction.action}`, clickAction.action)
    : t('designer.operation.noEvent')

  return (
    <InspectorCardList flat>
      {/* 1. Data binding */}
      {htmlWidget && (
        <InspectorSection id="operation.htmlData" title={t('designer.operation.dataBinding')}>
          {type === 'HTML' && <HtmlSourceFields config={config} onConfigChange={onConfigChange} />}
          {!webView && (
            <WidgetCodePanel
              embedded
              projectId={projectId}
              widget={widget}
              onChange={onConfigChange}
              onOpenCode={onOpenCode}
            />
          )}
        </InspectorSection>
      )}
      {type === 'MODEL_3D' && (
        <InspectorSection id="operation.model3d" title={t('designer.model3d.canvas.section')}>
          <OpenModel3DEditorButton widgetId={widget.id} hint />
        </InspectorSection>
      )}
      {/* Tables read their rows themselves (tag list, database query). */}
      {type !== 'TAG_TABLE' && type !== 'DATA_TABLE' && showBindings && (
        <InspectorSection
          id="operation.data"
          title={t('designer.operation.dataBinding')}
          meta={bindingCount > 0 ? <CountBadge value={bindingCount} /> : undefined}
        >
          {/* Same text template input as on the Design tab */}
          {!htmlWidget && <TextTemplateField widget={widget} projectId={projectId} />}

          <DataBindingPanel
            projectId={projectId}
            widget={widget}
            showTitle={false}
            onChange={(bindings) => onChange({ bindings })}
            onConfigChange={onConfigChange}
          />

          {/* Strict Data & Sample Value */}
          {(STRICT_DATA_TYPES as readonly string[]).includes(type) && (
            <div className="space-y-2 border-t border-border/40 pt-2">
              <InspectorToggle
                label={t('designer.properties.strictData')}
                value={config.strictData === true}
                onChange={(strictData) => onConfigChange({ strictData })}
              />
              {['NUMERIC_VALUE', 'ICON'].includes(type) && (
                <Input
                  label={t('designer.properties.sampleValue')}
                  value={config.sampleValue !== undefined ? String(config.sampleValue) : ''}
                  onChange={(e) => {
                    const val = e.target.value.trim()
                    if (!val) {
                      onConfigChange({ sampleValue: undefined })
                    } else {
                      const num = Number(val)
                      onConfigChange({ sampleValue: Number.isFinite(num) ? num : val })
                    }
                  }}
                  className="h-8 text-xs"
                />
              )}
            </div>
          )}
        </InspectorSection>
      )}

      {/* 2. Events: shown directly, the click action is the main setting of most controls. */}
      {showEvents && (
        <InspectorSection
          id="operation.events"
          title={t('designer.operation.events')}
          meta={
            actionCount > 0 ? (
              <span className="inline-flex items-center gap-1.5">
                <CountBadge value={actionCount} />
                {clickAction?.action && <InspectorDot label={currentEventLabel} />}
              </span>
            ) : undefined
          }
        >
          <WidgetActionsPanel
            projectId={projectId}
            widget={widget}
            widgets={widgets}
            showTitle={false}
            onChange={(actions) => onChange({ actions })}
            onOpenCode={onOpenCode}
          />
        </InspectorSection>
      )}

      {/* 3. Custom code (an HTML widget shows its code at the top) */}
      {!htmlWidget && (
        <InspectorSection
          id="operation.code"
          title={t('designer.inspector.groups.code')}
          defaultOpen={false}
          meta={hasCode ? <InspectorDot label={t('designer.inspector.codeLinked')} /> : null}
        >
          <WidgetCodePanel
            embedded
            projectId={projectId}
            widget={widget}
            onChange={onConfigChange}
            onOpenCode={onOpenCode}
          />
        </InspectorSection>
      )}
    </InspectorCardList>
  )
}
