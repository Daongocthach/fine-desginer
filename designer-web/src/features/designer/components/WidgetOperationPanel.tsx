import { useId, type ReactNode } from 'react'
import { Box, Code2, Database, MousePointerClick, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Label } from '@/common/components/ui/label'
import { WidgetCodePanel } from '@/features/project-code/components/WidgetCodePanel'
import { inlineHtmlOf } from '@/features/project-code/utils/inline-html.utils'
import { useRuntimeRoles } from '@/features/runtime/hooks/useRuntimeAdmin'
import { clearWidgetRoles, toggleWidgetRole, widgetAllowedRoleIds } from '@/features/runtime/utils/widget-access.utils'
import { getErrorMessage } from '@/services/api'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { DataBindingPanel } from './DataBindingPanel'
import { Model3DPartsPanel } from './inspector/Model3DPartsPanel'
import { InspectorDot, InspectorSection, InspectorSubsection, InspectorToggle } from './InspectorSection'
import { Input } from '@/common/components/ui/input'
import { STRICT_DATA_TYPES } from '../constants/inspector.constants'
import { TextTemplateField } from './text-template/TextTemplateField'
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
  const showBindings = !htmlWidget || (widget.bindings ?? []).length > 0
  const showEvents = !designOwnsClick && (!htmlWidget || (widget.actions ?? []).length > 0)

  // Roles: only the project's real runtime roles can be allowed.
  const rolesQuery = useRuntimeRoles(projectId)
  const roles = rolesQuery.data ?? []
  const roleIds = roles.map((role) => role.id)
  const allowed = widgetAllowedRoleIds(config)

  // Events label: CLICK is the only supported event.
  const clickAction = (widget.actions ?? []).find((a) => a.event === 'CLICK' || !a.event)
  const currentEventLabel = clickAction?.action
    ? t(`designer.actions.${clickAction.action}`, clickAction.action)
    : t('designer.operation.noEvent')

  // Behaviour options of some widget types
  const behavior =
    type === 'POPUP' ? (
      <InspectorToggle
        label={t('designer.properties.popupCloseOnBackdrop')}
        value={config.closeOnBackdrop !== false}
        onChange={(closeOnBackdrop) => onConfigChange({ closeOnBackdrop })}
      />
    ) : null

  return (
    <div className="space-y-5 p-3.5">
      {/* 1. Data binding */}
      {htmlWidget && (
        <OperationSection icon={<Database size={14} />} title={t('designer.operation.dataBinding')}>
          <WidgetCodePanel
            embedded
            projectId={projectId}
            widget={widget}
            onChange={onConfigChange}
            onOpenCode={onOpenCode}
          />
        </OperationSection>
      )}
      {type === 'MODEL_3D' && (
        <OperationSection icon={<Box size={14} />} title={t('designer.model3d.canvas.section')}>
          <Model3DPartsPanel
            widget={widget}
            widgets={widgets}
            projectId={projectId}
            onConfigChange={onConfigChange}
            onBindingsChange={(bindings) => onChange({ bindings })}
            onActionsChange={(actions) => onChange({ actions })}
            onOpenCode={onOpenCode}
          />
        </OperationSection>
      )}
      {/* Tables read their rows themselves (tag list, database query). */}
      {type !== 'TAG_TABLE' && type !== 'DATA_TABLE' && showBindings && (
        <OperationSection icon={<Database size={14} />} title={t('designer.operation.dataBinding')}>
          {/* Same text template input as on the Design tab */}
          {!htmlWidget && <TextTemplateField widget={widget} projectId={projectId} />}

          <DataBindingPanel projectId={projectId} widget={widget} onChange={(bindings) => onChange({ bindings })} />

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
        </OperationSection>
      )}

      {/* 2. Events: shown directly, the click action is the main setting of most controls. */}
      {showEvents && (
        <OperationSection
          icon={<MousePointerClick size={14} />}
          title={t('designer.operation.events')}
          meta={clickAction?.action ? <InspectorDot label={currentEventLabel} /> : undefined}
        >
          {behavior && <InspectorSubsection title={t('designer.inspector.behavior')}>{behavior}</InspectorSubsection>}
          <WidgetActionsPanel
            projectId={projectId}
            widget={widget}
            widgets={widgets}
            showTitle={false}
            onChange={(actions) => onChange({ actions })}
            onOpenCode={onOpenCode}
          />
        </OperationSection>
      )}

      {/* 3. Access */}
      <OperationSection
        icon={<ShieldCheck size={14} />}
        title={t('designer.operation.access')}
        action={
          roles.length > 0 || allowed !== undefined ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onConfigChange(clearWidgetRoles(config))}
              className="h-6 px-1.5 text-2xs font-normal text-muted-foreground hover:text-foreground"
            >
              {t('designer.operation.allRoles')}
            </Button>
          ) : undefined
        }
      >
        {rolesQuery.isError && (
          <div role="alert" className="text-xs text-destructive">
            {getErrorMessage(rolesQuery.error, t('runtime.access.loadError'))}
          </div>
        )}
        {!rolesQuery.isLoading && !rolesQuery.isError && roles.length === 0 && (
          <div className="space-y-1 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">{t('designer.operation.noRuntimeRoles')}</p>
            <p>{t('designer.operation.noRuntimeRolesHint')}</p>
          </div>
        )}
        {roles.length > 0 && (
          <ul className="space-y-2.5">
            {roles.map((role) => {
              const checked = !allowed || allowed.includes(role.id)
              const id = `widget-access-${widget.id}-${role.id}`
              return (
                <li key={role.id} className="flex items-center gap-2.5">
                  <Checkbox
                    id={id}
                    checked={checked}
                    onCheckedChange={(value) =>
                      onConfigChange(toggleWidgetRole(widget.config, roleIds, role.id, value === true))
                    }
                    className="rounded"
                  />
                  <Label htmlFor={id} className="cursor-pointer text-xs font-medium text-foreground select-none">
                    {role.name}
                  </Label>
                </li>
              )
            })}
          </ul>
        )}
      </OperationSection>

      {/* 4. Custom code (an HTML widget shows its code at the top) */}
      {!htmlWidget && (
        <InspectorSection
          id="operation.code"
          title={t('designer.inspector.groups.code')}
          icon={<Code2 size={13} aria-hidden="true" className="shrink-0" />}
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
    </div>
  )
}

/** Titled block of the Data tab: icon, title, optional status and action on the right. */
function OperationSection({
  icon,
  title,
  meta,
  action,
  children,
}: {
  icon: ReactNode
  title: string
  meta?: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="space-y-2.5 border-t border-border/60 pt-4 first:border-t-0 first:pt-0"
    >
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h3 id={headingId} className="m-0 flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground">
          <span
            aria-hidden="true"
            className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"
          >
            {icon}
          </span>
          <span className="truncate">{title}</span>
          {meta}
        </h3>
        {action}
      </div>
      {children}
    </section>
  )
}
