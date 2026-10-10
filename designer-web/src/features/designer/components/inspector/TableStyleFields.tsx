import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import {
  TABLE_DEFAULTS,
  TAG_LIST_MAX_PAGE_SIZE,
  tableLayout,
  tagListSettings,
  tagTableRowSource,
} from '@/features/widgets/utils/tag-table.utils'
import { configBoolean, configNumber, configString } from '../../utils/inspector.utils'
import { ColorControl, NumberControl, SelectControl, TextControl, ToggleControl } from './InspectorControls'

interface TableStyleFieldsProps {
  config: WidgetConfig
  onConfigChange: (patch: WidgetConfig) => void
}

function FieldGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-2.5 rounded-xl border border-border bg-card p-3">
      <legend className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</legend>
      {children}
    </fieldset>
  )
}

/**
 * Every setting of a hand-made or tag-list table that is not its cells: title,
 * paging, header row, body, lines and the outer border. Rendered in the table
 * editor dialog, so the sidebar only needs a button for the table.
 */
export function TableStyleFields({ config, onConfigChange }: TableStyleFieldsProps) {
  const { t } = useTranslation()
  const layout = tableLayout(config)
  const pagingMode = configString(config, 'pagingMode', 'all')
  const showColumnHeader = configBoolean(config, 'showColumnHeader', true)
  // A tag list is always paged by the server; hand-made rows choose how they are shown.
  const tagList = tagTableRowSource(config) === 'tags'
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <FieldGroup title={t('designer.inspector.groups.tableData')}>
        <TextControl
          label={t('designer.properties.title')}
          value={configString(config, 'title')}
          onChange={(title) => onConfigChange({ title })}
        />
        <ToggleControl
          label={t('designer.inspector.fields.showTableTitle')}
          value={configBoolean(config, 'showTitle', true)}
          onChange={(showTitle) => onConfigChange({ showTitle })}
        />
        {tagList ? (
          <NumberControl
            label={t('designer.properties.pageSize')}
            value={tagListSettings(config).pageSize}
            min={1}
            max={TAG_LIST_MAX_PAGE_SIZE}
            onChange={(pageSize) => onConfigChange({ pageSize })}
          />
        ) : (
          <>
            <SelectControl
              label={t('designer.properties.pagingMode')}
              value={pagingMode}
              options={[
                { value: 'all', label: t('designer.properties.pagingModes.all') },
                { value: 'pagination', label: t('designer.properties.pagingModes.pagination') },
                { value: 'infinite', label: t('designer.properties.pagingModes.infinite') },
              ]}
              onChange={(value) => onConfigChange({ pagingMode: value })}
            />
            {pagingMode === 'pagination' && (
              <NumberControl
                label={t('designer.properties.pageSize')}
                value={configNumber(config, 'pageSize', 5)}
                min={1}
                max={100}
                onChange={(pageSize) => onConfigChange({ pageSize })}
              />
            )}
            {pagingMode === 'infinite' && (
              <NumberControl
                label={t('designer.properties.batchSize')}
                value={configNumber(config, 'batchSize', 10)}
                min={1}
                max={100}
                onChange={(batchSize) => onConfigChange({ batchSize })}
              />
            )}
          </>
        )}
      </FieldGroup>

      <FieldGroup title={t('designer.inspector.groups.tableHeader')}>
        <ToggleControl
          label={t('designer.inspector.fields.showColumnHeader')}
          value={showColumnHeader}
          onChange={(value) => onConfigChange({ showColumnHeader: value })}
        />
        {showColumnHeader && (
          <>
            <ColorControl
              label={t('designer.inspector.fields.headerFill')}
              value={configString(config, 'headerBackground', '#f1f5f9')}
              onChange={(headerBackground) => onConfigChange({ headerBackground })}
            />
            <ColorControl
              label={t('designer.inspector.fields.headerColor')}
              value={configString(config, 'headerColor', '#475569')}
              onChange={(headerColor) => onConfigChange({ headerColor })}
            />
            <NumberControl
              label={t('designer.properties.tagTable.headerFontSize')}
              value={configNumber(config, 'headerFontSize', configNumber(config, 'fontSize', TABLE_DEFAULTS.fontSize))}
              min={6}
              max={200}
              unit="px"
              onChange={(headerFontSize) => onConfigChange({ headerFontSize })}
            />
            <NumberControl
              label={t('designer.properties.tagTable.headerHeight')}
              value={layout.headerHeight}
              min={16}
              max={200}
              unit="px"
              onChange={(headerHeight) => onConfigChange({ headerHeight })}
            />
          </>
        )}
      </FieldGroup>

      <FieldGroup title={t('designer.inspector.groups.tableBody')}>
        <ColorControl
          label={t('designer.inspector.fields.rowColor')}
          value={configString(config, 'textColor', '#334155')}
          onChange={(textColor) => onConfigChange({ textColor })}
        />
        <NumberControl
          label={t('designer.properties.tagTable.bodyFontSize')}
          value={configNumber(config, 'fontSize', TABLE_DEFAULTS.fontSize)}
          min={6}
          max={200}
          unit="px"
          onChange={(fontSize) => onConfigChange({ fontSize })}
        />
        <NumberControl
          label={t('designer.properties.tagTable.rowHeight')}
          value={layout.rowHeight}
          min={16}
          max={200}
          unit="px"
          onChange={(rowHeight) => onConfigChange({ rowHeight })}
        />
        <NumberControl
          label={t('designer.properties.tagTable.cellPadding')}
          value={layout.cellPadding}
          min={0}
          max={48}
          unit="px"
          onChange={(cellPadding) => onConfigChange({ cellPadding })}
        />
        <ToggleControl
          label={t('designer.inspector.fields.stripedRows')}
          value={configBoolean(config, 'striped', false)}
          onChange={(striped) => onConfigChange({ striped })}
        />
      </FieldGroup>

      <FieldGroup title={t('designer.inspector.groups.tableLines')}>
        <ToggleControl
          label={t('designer.inspector.fields.showTableBorder')}
          value={configBoolean(config, 'showBorder', true)}
          onChange={(showBorder) => onConfigChange({ showBorder })}
        />
        <SelectControl
          label={t('designer.properties.tagTable.gridLines')}
          value={layout.gridLines}
          options={[
            { value: 'rows', label: t('designer.properties.tagTable.gridLinesRows') },
            { value: 'all', label: t('designer.properties.tagTable.gridLinesAll') },
            { value: 'none', label: t('designer.properties.tagTable.gridLinesNone') },
          ]}
          onChange={(gridLines) => onConfigChange({ gridLines })}
        />
        <ColorControl
          label={t('designer.inspector.fields.dividerColor')}
          value={configString(config, 'dividerColor', '#e2e8f0')}
          onChange={(dividerColor) => onConfigChange({ dividerColor })}
        />
      </FieldGroup>
    </div>
  )
}
