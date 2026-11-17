import { useTranslation } from 'react-i18next'
import { DATA_TABLE_REFRESH_OPTIONS, dataTableSettings } from '@/features/widgets/utils/data-table.utils'
import {
  REPEATER_DATA_SOURCES,
  REPEATER_DIRECTIONS,
  REPEATER_MAX_COLUMNS,
  REPEATER_MAX_GAP,
  REPEATER_MAX_ITEMS,
  repeaterSettings,
  type RepeaterDataSource,
  type RepeaterDirection,
} from '@/features/widgets/utils/repeater.utils'
import { useBindingsChange } from '../../../hooks/useBindingsChange'
import { DataTableSourceSection } from '../DataTableSourceSection'
import { InlineTagBinding } from '../InlineTagBinding'
import { InspectorHint, NumberControl, SegmentedControl, SelectControl, TextControl } from '../InspectorControls'
import { AdvancedStyleSection } from './AdvancedStyleSection'
import { AdvancedGeometryFields, Section } from './DesignFields'
import { GeometrySection } from './GeometrySection'
import type { TypeDesignProps } from './widget-design.types'

/**
 * Inspector of REPEATER: data source (JSON array tag or database query), layout
 * of the items and their cell size. The item template is the widgets placed
 * inside the repeater's first cell (selected and configured on their own).
 */
export function RepeaterDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const bindingsChange = useBindingsChange(onChange)
  const settings = repeaterSettings(widget.config, widget)
  const refreshMs = dataTableSettings(widget.config).refreshMs

  const refreshLabel = (ms: number) =>
    ms === 0 ? t('designer.dataTable.refreshOff') : t('designer.dataTable.refreshEvery', { seconds: ms / 1000 })

  return (
    <>
      <Section flat id="repeaterData" title={t('designer.repeater.sections.data')}>
        <SegmentedControl<RepeaterDataSource>
          label={t('designer.repeater.dataSource')}
          value={settings.dataSource}
          options={REPEATER_DATA_SOURCES.map((value) => ({ value, label: t(`designer.repeater.sources.${value}`) }))}
          onChange={(dataSource) => onConfigChange({ dataSource })}
        />
        {settings.dataSource === 'jsonTag' && (
          <>
            <InlineTagBinding
              widget={widget}
              property="items"
              label={t('designer.repeater.itemsTag')}
              projectId={projectId}
              onBindingsChange={bindingsChange}
            />
          </>
        )}
        {settings.dataSource === 'json' && (
          <>
            <TextControl
              label={t('designer.repeater.itemsJson')}
              value={settings.itemsJson}
              placeholder="{{projects}}"
              commitOnBlur
              onChange={(itemsJson) => onConfigChange({ itemsJson })}
            />
            <InspectorHint>{t('designer.repeater.itemsJsonHint')}</InspectorHint>
          </>
        )}
        {settings.dataSource === 'database' && (
          <SelectControl
            label={t('designer.dataTable.refresh')}
            value={String(refreshMs)}
            options={DATA_TABLE_REFRESH_OPTIONS.map((ms) => ({ value: String(ms), label: refreshLabel(ms) }))}
            onChange={(value) => onConfigChange({ dataRefreshMs: Number(value) })}
          />
        )}
      </Section>

      {settings.dataSource === 'database' && projectId && (
        <DataTableSourceSection
          key={widget.id}
          config={widget.config}
          projectId={projectId}
          onConfigChange={onConfigChange}
        />
      )}

      <Section flat id="repeaterLayout" title={t('designer.repeater.sections.layout')}>
        <SegmentedControl<RepeaterDirection>
          label={t('designer.repeater.direction')}
          value={settings.direction}
          options={REPEATER_DIRECTIONS.map((value) => ({ value, label: t(`designer.repeater.directions.${value}`) }))}
          onChange={(direction) => onConfigChange({ direction })}
        />
        {settings.direction === 'grid' && (
          <NumberControl
            label={t('designer.repeater.columns')}
            value={settings.columns}
            min={1}
            max={REPEATER_MAX_COLUMNS}
            onChange={(columns) => onConfigChange({ columns })}
          />
        )}
        <NumberControl
          label={t('designer.repeater.itemWidth')}
          value={settings.itemWidth}
          min={1}
          unit="px"
          onChange={(itemWidth) => onConfigChange({ itemWidth })}
        />
        <NumberControl
          label={t('designer.repeater.itemHeight')}
          value={settings.itemHeight}
          min={1}
          unit="px"
          onChange={(itemHeight) => onConfigChange({ itemHeight })}
        />
        <NumberControl
          label={t('designer.repeater.gap')}
          value={settings.gap}
          min={0}
          max={REPEATER_MAX_GAP}
          unit="px"
          onChange={(gap) => onConfigChange({ gap })}
        />
        <NumberControl
          label={t('designer.repeater.maxItems')}
          value={settings.maxItems}
          min={1}
          max={REPEATER_MAX_ITEMS}
          onChange={(maxItems) => onConfigChange({ maxItems })}
        />
        <TextControl
          label={t('designer.repeater.emptyText')}
          value={settings.emptyText}
          placeholder={t('designer.repeater.emptyTextPlaceholder')}
          commitOnBlur
          onChange={(emptyText) => onConfigChange({ emptyText })}
        />
      </Section>

      <GeometrySection widget={widget} widgets={widgets} onChange={onChange} />

      <AdvancedStyleSection widget={widget} onChange={onChange} onConfigChange={onConfigChange}>
        <AdvancedGeometryFields widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      </AdvancedStyleSection>
    </>
  )
}
