import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlignCenter, AlignLeft, AlignRight } from 'lucide-react'
import { Input } from '@/common/components/ui/input'
import { Switch } from '@/common/components/ui/switch'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import {
  DATA_TABLE_FONT_SIZE,
  DATA_TABLE_PAGE_SIZES,
  DATA_TABLE_REFRESH_OPTIONS,
  DATA_TABLE_ROW_HEIGHT,
  dataTableSettings,
  type DataTableAlign,
  type DataTableColumnConfig,
} from '@/features/widgets/utils/data-table.utils'
import { DataTableSourceSection } from './DataTableSourceSection'
import {
  InspectorHint,
  NumberControl,
  SegmentedControl,
  SelectControl,
  TextControl,
  ToggleControl,
} from './InspectorControls'
import { AdvancedStyleSection } from './widget-design/AdvancedStyleSection'
import { AdvancedGeometryFields, Section } from './widget-design/DesignFields'
import { GeometrySection } from './widget-design/GeometrySection'

export interface DataTableDesignProps {
  widget: DesignerWidget
  projectId: string
  onConfigChange: (patch: WidgetConfig) => void
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
}

/**
 * Inspector of a DATA_TABLE: database source (see DataTableSourceSection),
 * column settings and display options.
 */
export function DataTableDesign({ widget, projectId, onConfigChange, widgets, onChange }: DataTableDesignProps) {
  const { t } = useTranslation()
  const settings = dataTableSettings(widget.config)

  const updateColumn = (key: string, patch: Partial<DataTableColumnConfig>) =>
    onConfigChange({
      dataColumns: settings.columns.map((column) => (column.key === key ? { ...column, ...patch } : column)),
    })

  const refreshLabel = (ms: number) =>
    ms === 0 ? t('designer.dataTable.refreshOff') : t('designer.dataTable.refreshEvery', { seconds: ms / 1000 })

  return (
    <>
      <DataTableSourceSection
        withColumns
        config={widget.config}
        projectId={projectId}
        onConfigChange={onConfigChange}
      />

      <Section flat id="dataTableColumns" title={t('designer.dataTable.sections.columns')}>
        {settings.columns.length === 0 ? (
          <InspectorHint>{t('designer.dataTable.noColumnsHint')}</InspectorHint>
        ) : (
          <ul className="space-y-1.5">
            {settings.columns.map((column) => (
              <ColumnRow key={column.key} column={column} onChange={(patch) => updateColumn(column.key, patch)} />
            ))}
          </ul>
        )}
      </Section>

      <Section flat id="dataTableDisplay" title={t('designer.dataTable.sections.display')}>
        <TextControl
          enableSymbols
          label={t('designer.properties.title')}
          value={settings.title}
          commitOnBlur
          onChange={(title) => onConfigChange({ title })}
        />
        <SelectControl
          label={t('designer.dataTable.pageSize')}
          value={String(settings.pageSize)}
          options={DATA_TABLE_PAGE_SIZES.map((size) => ({
            value: String(size),
            label: t('designer.dataTable.rowsPerPage', { count: size }),
          }))}
          onChange={(value) => onConfigChange({ dataPageSize: Number(value) })}
        />
        <ToggleControl
          label={t('designer.dataTable.showSearch')}
          value={settings.showSearch}
          onChange={(dataShowSearch) => onConfigChange({ dataShowSearch })}
        />
        <ToggleControl
          label={t('designer.inspector.fields.showColumnHeader')}
          value={settings.showHeader}
          onChange={(dataShowHeader) => onConfigChange({ dataShowHeader })}
        />
      </Section>

      <GeometrySection ratioLock widget={widget} widgets={widgets} onChange={onChange} />

      <AdvancedStyleSection
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={{ unsetColor: '#ffffff' }}
        radius={{ fallback: 0 }}
      >
        <SelectControl
          label={t('designer.dataTable.refresh')}
          value={String(settings.refreshMs)}
          options={DATA_TABLE_REFRESH_OPTIONS.map((ms) => ({ value: String(ms), label: refreshLabel(ms) }))}
          onChange={(value) => onConfigChange({ dataRefreshMs: Number(value) })}
        />
        <NumberControl
          label={t('designer.dataTable.rowHeight')}
          value={settings.rowHeight}
          min={DATA_TABLE_ROW_HEIGHT.min}
          max={DATA_TABLE_ROW_HEIGHT.max}
          unit="px"
          onChange={(dataRowHeight) => onConfigChange({ dataRowHeight })}
        />
        <NumberControl
          label={t('designer.dataTable.fontSize')}
          value={settings.fontSize}
          min={DATA_TABLE_FONT_SIZE.min}
          max={DATA_TABLE_FONT_SIZE.max}
          unit="px"
          onChange={(dataFontSize) => onConfigChange({ dataFontSize })}
        />
        <AdvancedGeometryFields widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      </AdvancedStyleSection>
    </>
  )
}

function ColumnRow({
  column,
  onChange,
}: {
  column: DataTableColumnConfig
  onChange: (patch: Partial<DataTableColumnConfig>) => void
}) {
  const { t } = useTranslation()
  const [labelDraft, setLabelDraft] = useState<string | null>(null)
  const commitLabel = () => {
    if (labelDraft !== null && labelDraft !== column.label) onChange({ label: labelDraft.trim() || column.key })
    setLabelDraft(null)
  }
  return (
    <li className="space-y-1 rounded-lg border border-border/70 p-1.5">
      <div className="flex items-center gap-1.5">
        <Switch
          checked={column.visible}
          onCheckedChange={(visible) => onChange({ visible })}
          aria-label={t('designer.dataTable.columnVisible', { column: column.key })}
          size="sm"
          className="shrink-0"
        />
        <Input
          value={labelDraft ?? column.label}
          onChange={(event) => setLabelDraft(event.target.value)}
          onBlur={commitLabel}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
          }}
          aria-label={t('designer.dataTable.columnLabel', { column: column.key })}
          className="h-7 min-w-0 flex-1 px-2 text-xs"
        />
      </div>
      <div className="flex items-center gap-1.5 pl-1">
        <SimpleTooltip content={column.key}>
          <span className="min-w-0 flex-1 truncate font-mono text-3xs text-muted-foreground">{column.key}</span>
        </SimpleTooltip>
        <div className="w-24 shrink-0">
          <SegmentedControl<DataTableAlign>
            label={t('designer.dataTable.columnAlign', { column: column.key })}
            hideLabel
            value={column.align}
            options={[
              { value: 'left', label: t('designer.dataTable.alignLeft'), icon: <AlignLeft className="size-3" /> },
              { value: 'center', label: t('designer.dataTable.alignCenter'), icon: <AlignCenter className="size-3" /> },
              { value: 'right', label: t('designer.dataTable.alignRight'), icon: <AlignRight className="size-3" /> },
            ]}
            onChange={(align) => onChange({ align })}
          />
        </div>
      </div>
    </li>
  )
}
