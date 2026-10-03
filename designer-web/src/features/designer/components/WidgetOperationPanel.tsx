import { useMemo, useState } from 'react'
import type { TFunction } from 'i18next'
import { Code2, Languages, Link2, MousePointerClick, Plus, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { WidgetCodePanel } from '@/features/project-code/components/WidgetCodePanel'
import { inlineHtmlOf } from '@/features/project-code/utils/inline-html.utils'
import { useProjectTranslations } from '@/features/projects/hooks'
import { useRuntimeRoles } from '@/features/runtime/hooks/useRuntimeAdmin'
import { widgetAllowedRoleIds } from '@/features/runtime/utils/widget-access.utils'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { getTextTemplate } from '@/features/widgets/utils/text-template'
import { legacyTextBinding } from '../utils/text-template-field.utils'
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
import { TextTemplateField } from './text-template/TextTemplateField'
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
  const [addBinding, setAddBinding] = useState<(() => void) | null>(null)
  const type = widget.type.toUpperCase()
  const config = widget.config
  const template = getTextTemplate(widget)
  const isText = type === 'TEXT' || Boolean(template)
  const templateVarCount = template?.variables?.length ?? 0
  const legacy = legacyTextBinding(widget)
  const nonTextBindings = (widget.bindings ?? []).filter((b) => b.property !== 'text')
  const bindingCount = isText
    ? (template ? templateVarCount : legacy ? 1 : 0) + nonTextBindings.length
    : (widget.bindings?.length ?? 0)
  const actionCount = widget.actions?.length ?? 0
  const hasCode =
    Boolean(inlineHtmlOf(config)) || typeof config.htmlAssetId === 'string' || typeof config.scriptAssetId === 'string'
  const translationsQuery = useProjectTranslations(projectId)
  const widgetTranslations = useMemo(
    () =>
      (translationsQuery.data ?? [])
        .filter((translation) => translation.widgetId === widget.id)
        .sort(
          (left, right) =>
            Number(right.language.isDefault) - Number(left.language.isDefault) ||
            left.language.displayName.localeCompare(right.language.displayName) ||
            left.property.localeCompare(right.property),
        ),
    [translationsQuery.data, widget.id],
  )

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
        action={
          !isText && addBinding ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={(e) => {
                e.stopPropagation()
                addBinding()
              }}
              className="h-6 gap-1 px-2 text-[11px]"
            >
              <Plus size={11} /> {t('common.add')}
            </Button>
          ) : null
        }
      >
        {type === 'TAG_TABLE' && <TagTableEditor widget={widget} projectId={projectId} onChange={onChange} />}
        {isText ? (
          <div className="space-y-3">
            <TextTemplateField widget={widget} projectId={projectId} />
            {nonTextBindings.length > 0 && (
              <div className="space-y-1.5 border-t border-border/60 pt-2">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                  {t('designer.properties.otherBindings', 'Liên kết thuộc tính khác')}
                </span>
                <DataBindingPanel
                  projectId={projectId}
                  widget={widget}
                  showTitle={false}
                  onChange={(bindings) => onChange({ bindings })}
                />
              </div>
            )}
          </div>
        ) : (
          <DataBindingPanel
            projectId={projectId}
            widget={widget}
            showTitle={false}
            onRegisterAdd={setAddBinding}
            onChange={(bindings) => onChange({ bindings })}
          />
        )}
      </InspectorSection>

      {widgetTranslations.length > 0 && (
        <InspectorSection
          id="operation.translations"
          title={t('designer.properties.translations')}
          icon={<Languages size={13} aria-hidden="true" className={GROUP_ICON_CLASS_NAME} />}
          defaultOpen={false}
          meta={
            <InspectorCount
              count={widgetTranslations.length}
              label={t('designer.inspector.translationCount', { count: widgetTranslations.length })}
            />
          }
        >
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {widgetTranslations.map((translation) => (
              <div key={translation.id} className="flex items-start gap-3 px-2.5 py-2">
                <div className="w-24 min-w-0 shrink-0">
                  <div className="flex items-center gap-1">
                    <span className="truncate font-medium" title={translation.language.displayName}>
                      {translation.language.displayName}
                    </span>
                    {translation.language.isDefault && (
                      <Badge variant="outline" size="sm" className="h-4 px-1 text-[8px] text-primary">
                        {t('designer.properties.defaultLanguage')}
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-[9px] text-muted-foreground" title={translation.property}>
                    {translationPropertyLabel(translation.property, t)}
                  </p>
                </div>
                <p className="min-w-0 flex-1 break-words text-right text-xs" title={translation.value}>
                  {translation.value}
                </p>
              </div>
            ))}
          </div>
        </InspectorSection>
      )}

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

function translationPropertyLabel(property: string, t: TFunction) {
  const prop = property.split('.').at(-1) ?? ''
  const keyMap: Record<string, string> = {
    text: 'designer.properties.transPropText',
    label: 'designer.properties.transPropLabel',
    title: 'designer.properties.transPropTitle',
    placeholder: 'designer.properties.transPropPlaceholder',
    description: 'designer.properties.transPropDescription',
    tooltip: 'designer.properties.transPropTooltip',
    unit: 'designer.properties.transPropUnit',
  }
  const key = keyMap[prop]
  return key ? t(key) : property
}
