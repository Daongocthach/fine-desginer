import { HMI_COLORS } from '@/features/widgets/constants/hmi-colors.constants'
import { useTranslation } from 'react-i18next'
import type {
  ChartLegendAlign,
  ChartLegendPosition,
  BarChartOrientation,
  BarChartMode,
  AreaChartMode,
} from '@/features/widgets/types/chart.types'
import { configBoolean, configNumber, configString, hasShadowEffect } from '../../../utils/inspector.utils'
import { useChartSeriesEditor } from '../../../hooks/useChartSeriesEditor'
import { ChartSeriesListEditor } from '../ChartSeriesListEditor'
import { DesignGroup } from '../DesignGroup'
import {
  ColorControl,
  FontSizeControl,
  NumberControl,
  SegmentedControl,
  SelectControl,
  TextControl,
  ToggleControl,
} from '../InspectorControls'
import { StandardStyleGroup } from '../StandardGroups'
import { Section } from './DesignFields'
import type { TypeDesignProps } from './widget-design.types'

export function ChartDesign({ widget, onConfigChange, onChange, projectId, layout, effects }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const type = widget.type.toUpperCase()
  const isTrend = type === 'REALTIME_TREND' || type === 'AREA_CHART'
  const isBar = type === 'CHART'
  const isPie = type === 'PIE_CHART' || type === 'DONUT_CHART'
  const isDonut = type === 'DONUT_CHART'
  const autoScale = configBoolean(config, 'autoScale', false)

  const { series, legend, handleSeriesChange } = useChartSeriesEditor(widget, onChange, onConfigChange)

  return (
    <>
      <DesignGroup kind="content">
        {isTrend && (
          <Section id="history" title={t('designer.inspector.groups.history')}>
            <NumberControl
              label={t('designer.inspector.fields.historyMinutes')}
              value={configNumber(config, 'historyMinutes', 0)}
              min={0}
              max={10080}
              onChange={(historyMinutes) =>
                onConfigChange({ historyMinutes: historyMinutes > 0 ? historyMinutes : undefined })
              }
            />
            <ToggleControl
              label={t('designer.inspector.fields.historyNavigator')}
              value={
                typeof config.historyNavigator === 'boolean'
                  ? config.historyNavigator
                  : configNumber(config, 'historyMinutes', 0) > 0
              }
              onChange={(historyNavigator) => onConfigChange({ historyNavigator })}
            />
          </Section>
        )}
        <Section
          id="series"
          title={isPie ? t('designer.inspector.series.slices') : t('designer.inspector.groups.series')}
        >
          <ChartSeriesListEditor
            series={series}
            onChange={handleSeriesChange}
            projectId={projectId}
            chartType={type}
            widgetId={widget.id}
          />
        </Section>

        <Section id="legend" title={t('designer.inspector.legend.title')}>
          <ToggleControl
            label={t('designer.inspector.legend.show')}
            value={legend.visible}
            onChange={(showLegend) => onConfigChange({ showLegend })}
          />
          {legend.visible && (
            <>
              <SegmentedControl<ChartLegendPosition>
                label={t('designer.inspector.legend.position')}
                value={legend.position}
                options={(['top', 'bottom', 'left', 'right'] as const).map((value) => ({
                  value,
                  label: t(`designer.inspector.legend.${value}`),
                }))}
                onChange={(legendPosition) => onConfigChange({ legendPosition })}
              />
              <SegmentedControl<ChartLegendAlign>
                label={t('designer.inspector.legend.align')}
                value={legend.align}
                options={(['start', 'center', 'end'] as const).map((value) => ({
                  value,
                  label: t(`designer.inspector.legend.${value}`),
                }))}
                onChange={(legendAlign) => onConfigChange({ legendAlign })}
              />
              <FontSizeControl
                label={t('designer.inspector.legend.fontSize')}
                value={legend.fontSize}
                min={8}
                max={48}
                onChange={(legendFontSize) => onConfigChange({ legendFontSize })}
              />
              <ColorControl
                label={t('designer.inspector.legend.color')}
                value={typeof config.legendColor === 'string' ? config.legendColor : undefined}
                fallback={typeof config.textColor === 'string' ? config.textColor : HMI_COLORS.text}
                onChange={(legendColor) => onConfigChange({ legendColor })}
                onClear={() => onConfigChange({ legendColor: undefined })}
              />
              <ToggleControl
                label={t('designer.inspector.legend.showValue')}
                value={legend.showValue}
                onChange={(legendShowValue) => onConfigChange({ legendShowValue })}
              />
              <ToggleControl
                label={t('designer.inspector.legend.showTitle')}
                value={legend.showTitle}
                onChange={(legendShowTitle) => onConfigChange({ legendShowTitle })}
              />
              {legend.showTitle && (
                <TextControl
                  enableSymbols
                  label={t('designer.inspector.legend.titleText')}
                  value={typeof config.legendTitle === 'string' ? config.legendTitle : ''}
                  placeholder={t('widgets.chart.legend')}
                  onChange={(legendTitle) => onConfigChange({ legendTitle: legendTitle || undefined })}
                />
              )}
            </>
          )}
        </Section>

        <Section id="general" title={t('designer.inspector.groups.display')} defaultOpen={false}>
          <TextControl
            enableSymbols
            label={t('designer.properties.unit')}
            value={configString(config, 'unit')}
            onChange={(unit) => onConfigChange({ unit })}
          />
          {!isPie && (
            <ToggleControl
              label={t('designer.inspector.fields.showGrid')}
              value={configBoolean(config, 'showGrid', true)}
              onChange={(showGrid) => onConfigChange({ showGrid })}
            />
          )}
        </Section>

        {/* Chart-type specific settings */}
        {isBar && (
          <Section id="barConfig" title={t('designer.inspector.chartTypes.bar')} defaultOpen={false}>
            <SegmentedControl<BarChartOrientation>
              label={t('designer.inspector.fields.direction')}
              value={(config.orientation as BarChartOrientation) || 'vertical'}
              options={[
                { value: 'vertical', label: t('designer.inspector.direction.vertical') },
                { value: 'horizontal', label: t('designer.inspector.direction.horizontal') },
              ]}
              onChange={(orientation) => onConfigChange({ orientation })}
            />
            <SegmentedControl<BarChartMode>
              label={t('designer.inspector.fields.barMode')}
              value={(config.barMode as BarChartMode) || 'grouped'}
              options={[
                { value: 'grouped', label: t('designer.inspector.barModes.grouped') },
                { value: 'stacked', label: t('designer.inspector.barModes.stacked') },
              ]}
              onChange={(barMode) => onConfigChange({ barMode })}
            />
          </Section>
        )}

        {type === 'AREA_CHART' && (
          <Section id="areaConfig" title={t('designer.palette.items.AREA_CHART')} defaultOpen={false}>
            <SegmentedControl<AreaChartMode>
              label={t('designer.inspector.fields.barMode')}
              value={(config.areaMode as AreaChartMode) || 'standard'}
              options={[
                { value: 'standard', label: t('designer.inspector.areaModes.standard') },
                { value: 'stacked', label: t('designer.inspector.areaModes.stacked') },
              ]}
              onChange={(areaMode) => onConfigChange({ areaMode })}
            />
          </Section>
        )}

        {isDonut && (
          <Section id="donutConfig" title={t('designer.palette.items.DONUT_CHART')} defaultOpen={false}>
            <NumberControl
              label={t('designer.inspector.fields.holeSize')}
              value={configNumber(config, 'donutHoleSize', 0.6)}
              min={0.1}
              max={0.9}
              step={0.05}
              onChange={(donutHoleSize) => onConfigChange({ donutHoleSize })}
            />
          </Section>
        )}

        {isTrend && (
          <Section id="trendConfig" title={t('designer.inspector.groups.chart')} defaultOpen={false}>
            <SelectControl
              label={t('designer.inspector.fields.points')}
              value={String(configNumber(config, 'maxPoints', 30))}
              options={['30', '60', '120', '300'].map((value) => ({
                value,
                label: t('designer.inspector.fields.pointsCount', { count: Number(value) }),
              }))}
              onChange={(value) => onConfigChange({ maxPoints: Number(value) })}
            />
            <ToggleControl
              label={t('designer.inspector.fields.showTimeAxis')}
              value={configBoolean(config, 'showTimeAxis', true)}
              onChange={(showTimeAxis) => onConfigChange({ showTimeAxis })}
            />
            <ToggleControl
              label={t('designer.inspector.fields.showValueAxis')}
              value={configBoolean(config, 'valueAxis', true)}
              onChange={(valueAxis) => onConfigChange({ valueAxis })}
            />
            <ToggleControl
              label={t('designer.inspector.fields.showPoints')}
              value={configBoolean(config, 'showPoints', false)}
              onChange={(showPoints) => onConfigChange({ showPoints })}
            />
          </Section>
        )}

        {!isPie && (
          <Section id="axis" title={t('designer.inspector.groups.axis')} defaultOpen={false}>
            <ToggleControl
              label={t('designer.inspector.fields.autoScale')}
              value={autoScale}
              onChange={(next) => onConfigChange({ autoScale: next })}
            />
            {!autoScale && (
              <>
                <NumberControl
                  label={t('designer.inspector.fields.yMin')}
                  value={configNumber(config, 'min', 0)}
                  onChange={(min) => onConfigChange({ min })}
                />
                <NumberControl
                  label={t('designer.inspector.fields.yMax')}
                  value={configNumber(config, 'max', 100)}
                  onChange={(max) => onConfigChange({ max })}
                />
              </>
            )}
          </Section>
        )}
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={{ unsetColor: '#ffffff' }}
        typeStyle={
          !isPie ? (
            <ColorControl
              label={t('designer.properties.gridColor')}
              value={configString(config, 'gridColor', '#e2e8f0')}
              onChange={(gridColor) => onConfigChange({ gridColor })}
            />
          ) : undefined
        }
      />
      <DesignGroup kind="effects" configured={hasShadowEffect(config)}>
        {effects}
      </DesignGroup>
    </>
  )
}
