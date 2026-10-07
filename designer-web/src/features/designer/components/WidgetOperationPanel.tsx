import { ChevronDown, Code2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { WidgetCodePanel } from '@/features/project-code/components/WidgetCodePanel'
import { inlineHtmlOf } from '@/features/project-code/utils/inline-html.utils'
import { useRuntimeRoles } from '@/features/runtime/hooks/useRuntimeAdmin'
import { clearWidgetRoles, toggleWidgetRole, widgetAllowedRoleIds } from '@/features/runtime/utils/widget-access.utils'
import { getErrorMessage } from '@/services/api'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { cn } from '@/utils/cn'
import { DataBindingPanel } from './DataBindingPanel'
import { InspectorDot, InspectorSection, InspectorSubsection, InspectorToggle } from './InspectorSection'
import { useInspectorSection } from '../hooks/useInspectorSections'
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

  const [eventsOpen, setEventsOpen] = useInspectorSection('operation.events', false)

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
    <div className="p-3.5 space-y-4">
      {/* 1. Data binding */}
      {/* Tables read their rows themselves (tag list, database query). */}
      {type !== 'TAG_TABLE' && type !== 'DATA_TABLE' && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-foreground">{t('designer.operation.dataBinding')}</h3>

          {/* Same text template input as on the Design tab */}
          <div className="space-y-1.5">
            <TextTemplateField widget={widget} projectId={projectId} />
          </div>

          {/* Bindings */}
          <DataBindingPanel
            projectId={projectId}
            widget={widget}
            showTitle={false}
            onChange={(bindings) => onChange({ bindings })}
          />

          {/* Strict Data & Sample Value */}
          {(STRICT_DATA_TYPES as readonly string[]).includes(type) && (
            <div className="pt-2 border-t border-border/40 space-y-2">
              <InspectorToggle
                label={t('designer.properties.strictData', 'Chỉ hiển thị dữ liệu thực (hiện “—” khi chưa có)')}
                value={config.strictData === true}
                onChange={(strictData) => onConfigChange({ strictData })}
              />
              {['NUMERIC_VALUE', 'TANK', 'PUMP'].includes(type) && (
                <Input
                  label={t('designer.properties.sampleValue', 'Giá trị mẫu (chỉ designer/preview)')}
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
        </div>
      )}

      {/* 2. Events */}
      {!designOwnsClick && (
        <div className="pt-4 border-t border-border/60 space-y-2">
          <h3 className="text-sm font-bold text-foreground">{t('designer.operation.events')}</h3>
          <Button
            type="button"
            variant="outline"
            aria-label={t('designer.inspector.groups.events')}
            aria-expanded={eventsOpen}
            onClick={() => setEventsOpen(!eventsOpen)}
            className="w-full h-10 px-3.5 rounded-xl border-border/80 bg-background hover:bg-muted/40 text-xs font-normal justify-between shadow-xs"
          >
            <span className="truncate font-medium text-foreground">{currentEventLabel}</span>
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={cn('text-muted-foreground transition-transform duration-200', eventsOpen && 'rotate-180')}
            />
          </Button>
          {eventsOpen && (
            <div className="pt-2">
              {behavior && (
                <InspectorSubsection title={t('designer.inspector.behavior')}>{behavior}</InspectorSubsection>
              )}
              <WidgetActionsPanel
                projectId={projectId}
                widget={widget}
                widgets={widgets}
                showTitle={false}
                onChange={(actions) => onChange({ actions })}
              />
            </div>
          )}
        </div>
      )}

      {/* 3. Access */}
      <div className="pt-4 border-t border-border/60 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground">{t('designer.operation.access')}</h3>
          {(roles.length > 0 || allowed !== undefined) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onConfigChange(clearWidgetRoles(config))}
              className="h-auto p-0 text-xs font-normal text-muted-foreground hover:text-foreground flex items-center gap-1 hover:bg-transparent"
            >
              {t('designer.operation.allRoles')}
            </Button>
          )}
        </div>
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
                    className="data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600 rounded"
                  />
                  <label htmlFor={id} className="cursor-pointer text-xs font-medium text-foreground select-none">
                    {role.name}
                  </label>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* 4. Custom code */}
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
    </div>
  )
}
