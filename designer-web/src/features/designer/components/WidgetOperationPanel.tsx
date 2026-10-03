import { Code2, Link2, MousePointerClick, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { WidgetCodePanel } from '@/features/project-code/components/WidgetCodePanel'
import { inlineHtmlOf } from '@/features/project-code/utils/inline-html.utils'
import { useRuntimeRoles } from '@/features/runtime/hooks/useRuntimeAdmin'
import { widgetAllowedRoleIds } from '@/features/runtime/utils/widget-access.utils'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { DataBindingPanel } from './DataBindingPanel'
import {
  InspectorCount,
  InspectorDot,
  InspectorSection,
  InspectorSubsection,
  InspectorSummary,
  InspectorToggle,
} from './InspectorSection'
import { TagTableEditor } from './TagTableEditor'
import { WidgetAccessSection } from './WidgetAccessSection'
import { WidgetActionsPanel } from './WidgetActionsPanel'

interface WidgetOperationPanelProps {
  widget: DesignerWidget
  widgets: DesignerWidget[]
  projectId?: string
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
  onOpenCode?: (id?: string) => void
}

const GROUP_ICON_CLASS_NAME = 'shrink-0'

/**
 * "Operation" tab of one widget: data, events & actions, runtime access and
 * custom code as independent collapsible groups. Every group reuses the
 * existing editor and its update callback unchanged.
 */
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
  const bindingCount = widget.bindings?.length ?? 0
  const actionCount = widget.actions?.length ?? 0
  const hasCode =
    Boolean(inlineHtmlOf(config)) || typeof config.htmlAssetId === 'string' || typeof config.scriptAssetId === 'string'

  // Behaviour options of some widget types; same config keys and defaults as before.
  const behavior =
    type === 'BUTTON' || type === 'PUSH_BUTTON' ? (
      <InspectorToggle
        label={t('designer.properties.disabled')}
        value={config.disabled === true}
        onChange={(disabled) => onConfigChange({ disabled })}
      />
    ) : type === 'POPUP' ? (
      <InspectorToggle
        label={t('designer.properties.popupCloseOnBackdrop')}
        value={config.closeOnBackdrop !== false}
        onChange={(closeOnBackdrop) => onConfigChange({ closeOnBackdrop })}
      />
    ) : null

  return (
    <>
      <InspectorSection
        id="operation.data"
        title={t('designer.inspector.groups.data')}
        icon={<Link2 size={13} aria-hidden="true" className={GROUP_ICON_CLASS_NAME} />}
        meta={
          <InspectorCount count={bindingCount} label={t('designer.inspector.bindingCount', { count: bindingCount })} />
        }
      >
        {type === 'TAG_TABLE' && <TagTableEditor widget={widget} projectId={projectId} onChange={onChange} />}
        <DataBindingPanel
          projectId={projectId}
          widget={widget}
          showTitle={false}
          onChange={(bindings) => onChange({ bindings })}
        />
      </InspectorSection>

      <InspectorSection
        id="operation.events"
        title={t('designer.inspector.groups.events')}
        icon={<MousePointerClick size={13} aria-hidden="true" className={GROUP_ICON_CLASS_NAME} />}
        defaultOpen={false}
        meta={
          <InspectorCount count={actionCount} label={t('designer.inspector.actionCount', { count: actionCount })} />
        }
      >
        {behavior && <InspectorSubsection title={t('designer.inspector.behavior')}>{behavior}</InspectorSubsection>}
        <WidgetActionsPanel
          projectId={projectId}
          widget={widget}
          widgets={widgets}
          showTitle={false}
          onChange={(actions) => onChange({ actions })}
        />
      </InspectorSection>

      {projectId && (
        <InspectorSection
          id="operation.access"
          title={t('designer.inspector.groups.access')}
          icon={<ShieldCheck size={13} aria-hidden="true" className={GROUP_ICON_CLASS_NAME} />}
          defaultOpen={false}
          meta={<WidgetAccessSummary projectId={projectId} config={config} />}
        >
          <WidgetAccessSection
            projectId={projectId}
            widget={widget}
            showTitle={false}
            onConfigChange={onConfigChange}
          />
        </InspectorSection>
      )}

      <InspectorSection
        id="operation.code"
        title={t('designer.inspector.groups.code')}
        icon={<Code2 size={13} aria-hidden="true" className={GROUP_ICON_CLASS_NAME} />}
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
    </>
  )
}

/**
 * One-line summary of `config.access`, with the same rule as WidgetAccessSection:
 * no list means every role; a list counts only roles that still exist.
 */
function WidgetAccessSummary({ projectId, config }: { projectId: string; config: WidgetConfig }) {
  const { t } = useTranslation()
  const rolesQuery = useRuntimeRoles(projectId)
  const allowed = widgetAllowedRoleIds(config)
  if (!allowed) return <InspectorSummary>{t('designer.inspector.access.everyone')}</InspectorSummary>
  const roles = rolesQuery.data
  // Roles not loaded (yet): only say that the widget is restricted.
  if (!roles) return <InspectorSummary>{t('runtime.widgetAccess.layerRestrictedShort')}</InspectorSummary>
  const visible = roles.filter((role) => allowed.includes(role.id)).length
  return visible === 0 ? (
    <InspectorSummary tone="warning">{t('designer.inspector.access.nobody')}</InspectorSummary>
  ) : (
    <InspectorSummary>
      {t('designer.inspector.access.restricted', { count: visible, total: roles.length })}
    </InspectorSummary>
  )
}
