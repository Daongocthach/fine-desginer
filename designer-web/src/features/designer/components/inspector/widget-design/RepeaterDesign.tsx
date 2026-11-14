import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Textarea } from '@/common/components/ui/textarea'
import { DATA_TABLE_REFRESH_OPTIONS, dataTableSettings } from '@/features/widgets/utils/data-table.utils'
import {
  parseRepeaterItems,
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
 * Inspector of REPEATER: data source (JSON array tag or database query), static
 * or sample items, layout of the items and their cell size. The item template
 * is the widgets placed inside the repeater's first cell.
 */
export function RepeaterDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const bindingsChange = useBindingsChange(onChange)
  const settings = repeaterSettings(widget.config, widget)
  const [sampleDraft, setSampleDraft] = useState<string | null>(null)
  const sampleText = sampleDraft ?? settings.sampleData
  const sampleInvalid = Boolean(sampleText.trim()) && parseRepeaterItems(sampleText, REPEATER_MAX_ITEMS) === null
  const refreshMs = dataTableSettings(widget.config).refreshMs

  const commitSample = () => {
    if (sampleDraft !== null && sampleDraft !== settings.sampleData) onConfigChange({ sampleData: sampleDraft })
    setSampleDraft(null)
  }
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
            <InspectorHint>{t('designer.repeater.itemsTagHint')}</InspectorHint>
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
        <Textarea
          label={t(
            settings.dataSource === 'jsonTag' ? 'designer.repeater.staticItems' : 'designer.repeater.sampleItems',
          )}
          value={sampleText}
          onChange={(event) => setSampleDraft(event.target.value)}
          onBlur={commitSample}
          placeholder='[{"name": "Pump 1", "speed": 1450}]'
          spellCheck={false}
          rows={4}
          className="min-h-[88px] font-mono text-xs"
        />
        {sampleInvalid && (
          <p role="alert" className="text-2xs text-destructive">
            {t('designer.repeater.invalidJson')}
          </p>
        )}
        <InspectorHint>
          {t('designer.repeater.placeholderHint', { fieldToken: '{{field}}', indexToken: '{{index}}' })}
        </InspectorHint>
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
