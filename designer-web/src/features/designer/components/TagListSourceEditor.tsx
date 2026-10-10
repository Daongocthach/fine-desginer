import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { useProjectTagSummary } from '@/features/tags/hooks'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { TAG_LIST_COLUMNS, tagListSettings, type TagListColumn } from '@/features/widgets/utils/tag-table.utils'

const ALL_CONNECTIONS = '__all__'

interface TagListSourceEditorProps {
  widget: DesignerWidget
  projectId?: string
  onConfigChange: (patch: WidgetConfig) => void
}

/** Filter and columns of a tag list table; never loads the project's whole tag list. */
export function TagListSourceEditor({ widget, projectId, onConfigChange }: TagListSourceEditorProps) {
  const { t } = useTranslation()
  const settings = tagListSettings(widget.config)
  const q = settings.q ?? ''
  const connections = useProjectTagSummary(projectId, '')
  const matches = useProjectTagSummary(projectId, q)
  const matched = settings.datasourceId
    ? (matches.data?.groups.find((group) => group.datasourceId === settings.datasourceId)?.count ?? 0)
    : matches.data?.matched
  const toggleColumn = (column: TagListColumn, checked: boolean) => {
    const next = TAG_LIST_COLUMNS.filter((item) => (item === column ? checked : settings.columns.includes(item)))
    if (next.length) onConfigChange({ tagColumns: next })
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <div className="space-y-3">
        <Input
          key={`filter:${q}`}
          label={t('designer.properties.tagTable.tagFilter')}
          placeholder={t('designer.properties.tagTable.tagFilterPlaceholder')}
          defaultValue={q}
          maxLength={200}
          onBlur={(event) => {
            const value = event.target.value.trim()
            if (value !== q) onConfigChange({ tagFilter: value })
          }}
          className="h-8 text-xs"
        />
        <Select
          value={settings.datasourceId ?? ALL_CONNECTIONS}
          onValueChange={(value) => onConfigChange({ tagDatasourceId: value === ALL_CONNECTIONS ? '' : value })}
        >
          <SelectTrigger label={t('designer.properties.tagTable.tagConnection')} className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_CONNECTIONS}>{t('designer.properties.tagTable.allConnections')}</SelectItem>
            {(connections.data?.groups ?? []).map((group) => (
              <SelectItem key={group.datasourceId} value={group.datasourceId}>
                {group.name || group.datasourceId} ({group.count.toLocaleString()})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {matched !== undefined && (
          <p role="status" className="text-[11px] text-muted-foreground">
            {t('designer.properties.tagTable.tagMatches', { count: matched })}
          </p>
        )}
      </div>
      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t('designer.properties.tagTable.columns')}
        </legend>
        {TAG_LIST_COLUMNS.map((column) => {
          const id = `${widget.id}-tag-column-${column}`
          const checked = settings.columns.includes(column)
          return (
            <div key={column} className="flex items-center gap-2">
              <Checkbox
                id={id}
                checked={checked}
                disabled={checked && settings.columns.length <= 1}
                onCheckedChange={(value) => toggleColumn(column, value === true)}
              />
              <Label htmlFor={id} className="text-xs font-normal">
                {t(`widgets.tagTable.tagColumns.${column}`)}
              </Label>
            </div>
          )
        })}
      </fieldset>
    </div>
  )
}
