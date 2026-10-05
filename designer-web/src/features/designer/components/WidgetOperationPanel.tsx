import { useMemo, useState } from 'react'
import type { TFunction } from 'i18next'
import { ChevronDown, Code2, GripVertical } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/common/components/ui/select'
import { WidgetCodePanel } from '@/features/project-code/components/WidgetCodePanel'
import { inlineHtmlOf } from '@/features/project-code/utils/inline-html.utils'
import { useProjectLanguages } from '@/features/projects/hooks'
import { useRuntimeRoles } from '@/features/runtime/hooks/useRuntimeAdmin'
import { clearWidgetRoles, toggleWidgetRole, widgetAllowedRoleIds } from '@/features/runtime/utils/widget-access.utils'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { cn } from '@/utils/cn'
import { DataBindingPanel } from './DataBindingPanel'
import {
  InspectorDot,
  InspectorSection,
  InspectorSubsection,
  InspectorToggle,
} from './InspectorSection'
import { useInspectorSection } from '../hooks/useInspectorSections'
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

const DEFAULT_ROLES = [
  { id: 'viewer', name: 'Viewer', code: 'VIEWER' },
  { id: 'operator', name: 'Operator', code: 'OPERATOR' },
  { id: 'supervisor', name: 'Supervisor', code: 'SUPERVISOR' },
]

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

  // Languages
  const languagesQuery = useProjectLanguages(projectId)
  const languages = languagesQuery.data && languagesQuery.data.length > 0
    ? languagesQuery.data
    : [
        { id: 'vi', locale: 'vi', displayName: 'Tiếng Việt', isDefault: true },
        { id: 'en', locale: 'en', displayName: 'English', isDefault: false },
      ]
  const [selectedLanguage, setSelectedLanguage] = useState('vi')
  const activeLangName = languages.find((l) => l.locale === selectedLanguage)?.displayName ?? 'Tiếng Việt'

  // Roles
  const rolesQuery = useRuntimeRoles(projectId)
  const roles = (rolesQuery.data && rolesQuery.data.length > 0) ? rolesQuery.data : DEFAULT_ROLES
  const roleIds = roles.map((role) => role.id)
  const allowed = widgetAllowedRoleIds(config)

  // Events label
  const clickAction = (widget.actions ?? []).find((a) => a.event === 'CLICK' || !a.event)
  const currentEventLabel = clickAction?.action
    ? t(`designer.actions.${clickAction.action}`, clickAction.action)
    : 'Khi giá trị thay đổi'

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
      {/* 1. Cụm Gán dữ liệu */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-foreground">Gán dữ liệu</h3>

        {/* Input template y hệt nội dung bên tab thiết kế */}
        <div className="space-y-1.5">
          <TextTemplateField widget={widget} projectId={projectId} />
        </div>

        {/* Bảng dữ liệu */}
        <DataBindingPanel
          projectId={projectId}
          widget={widget}
          showTitle={false}
          onChange={(bindings) => onChange({ bindings })}
        />
      </div>

      {/* 2. Ngôn ngữ */}
      <div className="pt-4 border-t border-border/60 space-y-2">
        <h3 className="text-sm font-bold text-foreground">Ngôn ngữ</h3>
        <Select value={selectedLanguage} onValueChange={setSelectedLanguage}>
          <SelectTrigger className="w-full h-10 px-3.5 rounded-xl border-border/80 bg-background text-xs font-medium justify-between shadow-xs">
            <div className="flex items-center justify-between w-full pr-1">
              <span>{activeLangName}</span>
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <GripVertical size={14} />
              </div>
            </div>
          </SelectTrigger>
          <SelectContent className="text-xs">
            {languages.map((lang) => (
              <SelectItem key={lang.locale} value={lang.locale}>
                {lang.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* 3. Sự kiện */}
      {!designOwnsClick && (
        <div className="pt-4 border-t border-border/60 space-y-2">
          <h3 className="text-sm font-bold text-foreground">Sự kiện</h3>
          <Button
            type="button"
            variant="outline"
            aria-label={t('designer.inspector.groups.events')}
            aria-expanded={eventsOpen}
            onClick={() => setEventsOpen(!eventsOpen)}
            className="w-full h-10 px-3.5 rounded-xl border-border/80 bg-background hover:bg-muted/40 text-xs font-normal justify-between shadow-xs"
          >
            <span className="truncate font-medium text-foreground">{currentEventLabel}</span>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <GripVertical size={14} />
              <ChevronDown size={14} className={cn('transition-transform duration-200', eventsOpen && 'rotate-180')} />
            </div>
          </Button>
          {eventsOpen && (
            <div className="pt-2">
              {behavior && <InspectorSubsection title={t('designer.inspector.behavior')}>{behavior}</InspectorSubsection>}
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

      {/* 4. Quyền truy cập */}
      <div className="pt-4 border-t border-border/60 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground">Quyền truy cập</h3>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onConfigChange(clearWidgetRoles(config))}
            className="h-auto p-0 text-xs font-normal text-muted-foreground hover:text-foreground flex items-center gap-1 hover:bg-transparent"
            aria-label="Mọi role"
          >
            <span>Mọi role</span>
            <GripVertical size={14} />
            <ChevronDown size={14} />
          </Button>
        </div>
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
      </div>

      {/* 5. Mã tùy chỉnh (nếu có) */}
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
