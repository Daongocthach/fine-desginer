import { HMI_COLORS } from '@/features/widgets/constants/hmi-colors.constants'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'
import { INSPECTOR_SCROLL_CLASS_NAME } from '../constants/designer.constants'
import type { InspectorTab } from '../types'
import { InspectorCardList, InspectorSection, InspectorToggle } from './InspectorSection'
import { StandardEffectsGroup, StandardLayoutGroup, StandardStyleGroup } from './inspector/StandardGroups'
import {
  ColorControl,
  FontSizeControl,
  NumberControl,
  PropPair,
  SelectControl,
  TextControl,
  ToggleControl,
} from './inspector/InspectorControls'
import { ScreenTargetSelect } from './inspector/ScreenTargetSelect'
import { DesignGroup } from './inspector/DesignGroup'
import { IconControl } from './inspector/IconControl'
import { WidgetDesignPanel } from './inspector/WidgetDesignPanel'
import { CONTEXTUAL_DESIGN_TYPES } from '../utils/inspector.utils'
import { WidgetOperationPanel } from './WidgetOperationPanel'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'

interface WidgetPropertyPanelProps {
  /** Sidebar tab to show; the tab bar itself belongs to `DesignerRightSidebar`. */
  tab: InspectorTab
  widget: DesignerWidget
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  /** `options.historyGroup` overrides the default undo grouping (one step per edited key set). */
  onConfigChange: (patch: WidgetConfig, options?: { historyGroup?: string }) => void
  onDelete: () => void
  onImageUpload?: (file: File) => Promise<string>
  projectId?: string
  onOpenCode?: (id?: string) => void
}

type WidgetDesignPanelProps = Omit<WidgetPropertyPanelProps, 'tab' | 'onDelete' | 'onOpenCode'>

/** Legacy widgets (no longer in the widget sidebar) kept editable for screens that still use them. */
const BUTTON_TEXT_TYPES = ['NAVIGATION_BUTTON', 'POPUP_BUTTON']
const EQUIPMENT_TYPES = ['MOTOR', 'PUMP', 'VALVE', 'CONVEYOR', 'FAN', 'SENSOR', 'HEATER', 'CIRCUIT_BREAKER']
const RANGE_TYPES = ['GAUGE', 'TANK', 'SLIDER', 'LINEAR_GAUGE']
const WRITE_CONTROL_TYPES = ['TOGGLE_BUTTON', 'SLIDER', 'ROCKER_BUTTON']

/**
 * Inspector of one widget for the "Design" or "Data" tab of the right
 * sidebar. The identity row (name, show/hide, lock, ⋮) sits above the tabs
 * (`InspectorSelectionHeader`); the tab content scrolls here.
 */
export function WidgetPropertyPanel({ tab, onOpenCode, ...props }: WidgetPropertyPanelProps) {
  const { widget, onChange } = props
  const type = widget.type.toUpperCase()
  return (
    <div
      className={cn(
        'flex h-full min-h-0 w-full select-none flex-col text-xs text-foreground',
        tab === 'design' ? 'bg-muted dark:bg-background' : 'bg-background',
      )}
    >
      <div className={INSPECTOR_SCROLL_CLASS_NAME}>
        {tab === 'design' ? (
          <InspectorCardList>
            {CONTEXTUAL_DESIGN_TYPES.has(type) ? <WidgetDesignPanel {...props} /> : <LegacyDesignPanel {...props} />}
          </InspectorCardList>
        ) : (
          <WidgetOperationPanel
            widget={widget}
            widgets={props.widgets}
            projectId={props.projectId}
            onChange={onChange}
            onConfigChange={props.onConfigChange}
            onOpenCode={onOpenCode}
          />
        )}
      </div>
    </div>
  )
}

/**
 * "Design" tab of legacy widget types (kept for saved screens): the shared
 * position, size and frame sections plus the few keys their renderers read.
 */
function LegacyDesignPanel({ widget, widgets, onChange, onConfigChange, projectId }: WidgetDesignPanelProps) {
  const { t } = useTranslation()
  const type = widget.type.toUpperCase()
  const config = widget.config

  const text = (key: string, label: string, fallback = '', extra?: { placeholder?: string }) => (
    <TextControl
      enableSymbols={['text', 'textOn', 'textOff', 'title', 'label', 'unit', 'trend', 'confirmMessage'].includes(key)}
      label={label}
      value={stringValue(config[key], fallback)}
      onChange={(value) => onConfigChange({ [key]: value })}
      placeholder={extra?.placeholder}
    />
  )
  const num = (key: string, label: string, fallback: number, extra?: { min?: number; max?: number; step?: number }) => (
    <NumberControl
      label={label}
      min={extra?.min}
      max={extra?.max}
      step={extra?.step}
      value={numberValue(config[key], fallback)}
      onChange={(value) => onConfigChange({ [key]: value })}
    />
  )
  const color = (key: string, label: string, fallback: string) => (
    <ColorControl
      label={label}
      value={stringValue(config[key], fallback)}
      onChange={(value) => onConfigChange({ [key]: value })}
    />
  )

  /** Fields that change what the widget shows (text, value…). */
  function renderContent(): ReactNode {
    if (BUTTON_TEXT_TYPES.includes(type)) {
      return (
        <>
          {text('text', t('designer.properties.buttonText'))}
          <IconControl
            label={t('designer.properties.iconName')}
            value={stringValue(config.icon, '')}
            onChange={(icon) => onConfigChange({ icon })}
          />
          <ScreenTargetSelect
            label={t('designer.properties.targetScreen')}
            value={stringValue(config.targetScreenId)}
            onChange={(targetScreenId) => onConfigChange({ targetScreenId })}
            projectId={projectId}
          />
          <InspectorToggle
            label={t('designer.properties.navActive')}
            value={config.active === true}
            onChange={(active) => onConfigChange({ active })}
          />
        </>
      )
    }
    if (type === 'TOGGLE_BUTTON') {
      return (
        <PropPair>
          {text('textOn', t('designer.properties.onText'))}
          {text('textOff', t('designer.properties.offText'))}
        </PropPair>
      )
    }
    if (type === 'POPUP') return text('title', t('designer.properties.popupTitle'), t('designer.palette.items.POPUP'))
    if (type === 'INDICATOR' || type === 'LED') {
      return (
        <>
          {text('label', t('designer.properties.label'))}
          <SelectControl
            label={t('designer.properties.stateFrom')}
            value={stringValue(config.stateFrom, 'value')}
            options={[
              { value: 'value', label: t('designer.properties.stateFromValue') },
              { value: 'quality', label: t('designer.properties.stateFromQuality') },
            ]}
            onChange={(stateFrom) => onConfigChange({ stateFrom })}
          />
          <InspectorToggle
            label={t('designer.properties.active')}
            value={config.state === 'on'}
            onChange={(active) => onConfigChange({ state: active ? 'on' : 'off' })}
          />
        </>
      )
    }
    if (type === 'NUMERIC_VALUE') {
      return (
        <>
          {text('label', t('designer.properties.label'))}
          {text('code', t('designer.properties.code'))}
          <SelectControl
            label={t('designer.properties.layout')}
            value={stringValue(config.layout, 'card')}
            options={[
              { value: 'card', label: t('designer.properties.layoutCard') },
              { value: 'metric', label: t('designer.properties.layoutMetric') },
              { value: 'row', label: t('designer.properties.layoutRow') },
              { value: 'readout', label: t('designer.properties.layoutReadout') },
              { value: 'inline', label: t('designer.properties.layoutInline') },
              { value: 'tile', label: t('designer.properties.layoutTile') },
              { value: 'instrument', label: t('designer.properties.layoutInstrument') },
            ]}
            onChange={(layout) => onConfigChange({ layout })}
          />
          {config.layout === 'instrument' && (
            <SelectControl
              label={t('designer.properties.instrument')}
              value={stringValue(config.instrument, 'pressure')}
              options={[
                { value: 'pressure', label: t('designer.properties.instrumentPressure') },
                { value: 'flow', label: t('designer.properties.instrumentFlow') },
              ]}
              onChange={(instrument) => onConfigChange({ instrument })}
            />
          )}
          {config.layout === 'row' && (
            <>
              {num('valueBoxWidth', t('designer.properties.valueBoxWidth'), 0, { min: 0, max: 600 })}
              <InspectorToggle
                label={t('designer.properties.rowDivider')}
                value={config.divider === true}
                onChange={(divider) => onConfigChange({ divider })}
              />
            </>
          )}
          <PropPair>
            {num('value', t('designer.properties.value'), 0)}
            {text('unit', t('designer.properties.unit'))}
          </PropPair>
          <PropPair>
            {num('decimals', t('designer.properties.decimals'), 0, { min: 0, max: 6 })}
            <IconControl
              label={t('designer.properties.iconName')}
              value={stringValue(config.icon, '')}
              onChange={(icon) => onConfigChange({ icon })}
            />
          </PropPair>
          {text('trend', t('designer.properties.trend'), '', { placeholder: '+12%' })}
        </>
      )
    }
    if (RANGE_TYPES.includes(type)) {
      return (
        <>
          {type !== 'GAUGE' && text('label', t('designer.properties.label'))}
          {type === 'TANK' && text('code', t('designer.properties.code'))}
          {type === 'TANK' && (
            <SelectControl
              label={t('designer.properties.appearance')}
              value={stringValue(config.appearance, 'flat')}
              options={[
                { value: 'flat', label: t('designer.properties.appearanceFlat') },
                { value: '3d', label: t('designer.properties.appearance3d') },
              ]}
              onChange={(appearance) => onConfigChange({ appearance })}
            />
          )}
          {type === 'TANK' && (
            <SelectControl
              label={t('designer.properties.tankShape')}
              value={stringValue(config.shape, 'basin')}
              options={[
                { value: 'basin', label: t('designer.properties.tankShapeBasin') },
                { value: 'rect', label: t('designer.properties.tankShapeRect') },
                { value: 'cylinder', label: t('designer.properties.tankShapeCylinder') },
              ]}
              onChange={(shape) => onConfigChange({ shape })}
            />
          )}
          <PropPair>
            {num('value', t('designer.properties.value'), 0)}
            {text('unit', t('designer.properties.unit'))}
            {num('min', t('designer.properties.min'), 0)}
            {num('max', t('designer.properties.max'), 100)}
          </PropPair>
          {type === 'TANK' && (
            <>
              <InspectorToggle
                label={t('designer.properties.showScale')}
                value={config.showScale === true}
                onChange={(showScale) => onConfigChange({ showScale })}
              />
              {config.showScale === true &&
                num('scaleTicks', t('designer.properties.scaleTicks'), 5, { min: 2, max: 11 })}
            </>
          )}
        </>
      )
    }
    if (type === 'ALARM_LIST') {
      const pagingMode = stringValue(config.pagingMode, 'all')
      return (
        <>
          {text('title', t('designer.properties.title'))}
          <SelectControl
            label={t('designer.properties.listKind')}
            value={stringValue(config.listKind, 'alarms')}
            options={[
              { value: 'alarms', label: t('designer.properties.listKindAlarms') },
              { value: 'events', label: t('designer.properties.listKindEvents') },
            ]}
            onChange={(listKind) => onConfigChange({ listKind })}
          />
          <ToggleControl
            label={t('designer.properties.showHeader')}
            value={config.showHeader !== false}
            onChange={(showHeader) => onConfigChange({ showHeader })}
          />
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
          {pagingMode === 'pagination' && num('pageSize', t('designer.properties.pageSize'), 5, { min: 1, max: 100 })}
          {pagingMode === 'infinite' && num('batchSize', t('designer.properties.batchSize'), 10, { min: 1, max: 100 })}
        </>
      )
    }
    if (EQUIPMENT_TYPES.includes(type)) {
      return (
        <>
          {text('label', t('designer.properties.label'))}
          {type === 'PUMP' && (
            <SelectControl
              label={t('designer.properties.pumpDisplay')}
              value={stringValue(config.display, 'full')}
              options={[
                { value: 'full', label: t('designer.properties.pumpDisplayFull') },
                { value: 'symbol', label: t('designer.properties.pumpDisplaySymbol') },
                { value: 'badge', label: t('designer.properties.pumpDisplayBadge') },
                { value: '3d', label: t('designer.properties.pumpDisplay3d') },
              ]}
              onChange={(display) => onConfigChange({ display })}
            />
          )}
          {type === 'PUMP' && config.display === 'badge' && (
            <InspectorToggle
              label={t('designer.properties.badgeSolid')}
              value={config.badgeStyle === 'solid'}
              onChange={(solid) => onConfigChange({ badgeStyle: solid ? 'solid' : undefined })}
            />
          )}
        </>
      )
    }
    if (type === 'ALARM_INFO') {
      return (
        <>
          {text('title', t('designer.properties.title'))}
          {text('message', t('designer.properties.message'))}
          {text('source', t('designer.properties.source'))}
          {text('time', t('designer.properties.time'))}
          {text('severity', t('designer.properties.severity'))}
        </>
      )
    }
    if (type === 'DATETIME') {
      return (
        <>
          <SelectControl
            label={t('designer.properties.timeSource')}
            value={stringValue(config.timeSource, 'realtime')}
            options={[
              { value: 'realtime', label: t('designer.properties.timeSourceRealtime') },
              { value: 'custom', label: t('designer.properties.timeSourceCustom') },
            ]}
            onChange={(timeSource) => onConfigChange({ timeSource })}
          />
          {config.timeSource === 'custom' &&
            text('customTime', t('designer.properties.customTime'), '', {
              placeholder: '2026-10-09 14:30:00',
            })}
          {text('format', t('designer.properties.dateFormat'), 'HH:mm:ss DD/MM/YYYY', {
            placeholder: 'HH:mm:ss DD/MM/YYYY',
          })}
        </>
      )
    }
    return null
  }

  /** Font size and text colour of legacy widgets whose renderer reads them. */
  function renderTypography(): ReactNode {
    const textColorKey = 'textColor'
    if ([...BUTTON_TEXT_TYPES, 'TOGGLE_BUTTON', 'ROCKER_BUTTON'].includes(type)) {
      return (
        <>
          <FontSizeControl
            label={t('designer.properties.fontSize')}
            value={numberValue(config.fontSize, 14)}
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />
          {color(textColorKey, t('designer.properties.textColor'), '#ffffff')}
        </>
      )
    }
    if (type === 'NUMERIC_VALUE') {
      return (
        <>
          <FontSizeControl
            label={t('designer.properties.valueFontSize')}
            value={numberValue(config.fontSize, 24)}
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />
          {color(textColorKey, t('designer.properties.valueColor'), '#0f172a')}
          {color('labelColor', t('designer.properties.labelColor'), '#64748b')}
        </>
      )
    }
    if (type === 'ALARM_LIST') {
      return (
        <>
          <FontSizeControl
            label={t('designer.properties.fontSize')}
            value={numberValue(config.fontSize, 13)}
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />
          {color('titleColor', t('designer.properties.titleColor'), '#0f172a')}
          {color(textColorKey, t('designer.properties.contentColor'), '#334155')}
        </>
      )
    }
    if (type === 'INDICATOR' || type === 'LED') {
      return (
        <>
          <FontSizeControl
            label={t('designer.properties.fontSize')}
            value={numberValue(config.fontSize, 13)}
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />
          {color(textColorKey, t('designer.properties.textColor'), '#0f172a')}
        </>
      )
    }
    if (type === 'GAUGE') return color(textColorKey, t('designer.properties.textColor'), '#1e293b')
    if (type === 'DATETIME') {
      return (
        <>
          <FontSizeControl
            label={t('designer.properties.fontSize')}
            value={numberValue(config.fontSize, 14)}
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />
          {color(textColorKey, t('designer.properties.textColor'), '#334155')}
        </>
      )
    }
    return null
  }

  /** Colours read by the legacy renderers (state colours, shape fill/stroke, tank liquid…). */
  function renderColors(): ReactNode {
    if (type === 'RECTANGLE' || type === 'ELLIPSE' || type === 'TRIANGLE' || type === 'LINE') {
      return (
        <>
          {type !== 'LINE' && color('fill', t('designer.properties.fill'), 'transparent')}
          {color('stroke', t('designer.properties.strokeColor'), '#475569')}
          {type === 'LINE' && num('strokeWidth', t('designer.properties.strokeWidth'), 2, { min: 1 })}
        </>
      )
    }
    if (type === 'INDICATOR' || type === 'LED') {
      return (
        <>
          {color('colorOn', t('designer.properties.onColor'), HMI_COLORS.ok)}
          {color('colorOff', t('designer.properties.offColor'), '#475569')}
        </>
      )
    }
    if (type === 'GAUGE' || type === 'LINEAR_GAUGE') {
      return (
        <>
          {color('color', t('designer.properties.valueBar'), HMI_COLORS.accent)}
          {color('trackColor', t('designer.properties.trackColor'), '#e2e8f0')}
        </>
      )
    }
    if (type === 'NUMERIC_VALUE') {
      return (
        <>
          {color('iconColor', t('designer.properties.iconColor'), HMI_COLORS.accent)}
          {color('iconBackground', t('designer.properties.iconBackground'), '#eff6ff')}
          {color('trendColor', t('designer.properties.trendColor'), '#059669')}
        </>
      )
    }
    if (type === 'TANK') {
      return (
        <>
          {color('fillColor', t('designer.properties.liquidColor'), '#38bdf8')}
          {color('emptyColor', t('designer.properties.emptyColor'), '#f1f5f9')}
          {color('tankBorderColor', t('designer.properties.tankBorder'), HMI_COLORS.neutral)}
        </>
      )
    }
    if (type === 'ALARM_LIST') {
      return (
        <>
          {color('headerBackground', t('designer.properties.headerOrGrid'), '#e2e8f0')}
          {color('iconColor', t('designer.properties.alarmIcon'), HMI_COLORS.warn)}
        </>
      )
    }
    if (EQUIPMENT_TYPES.includes(type)) {
      return (
        <>
          {color('runningColor', t('designer.properties.runningColor'), HMI_COLORS.ok)}
          {color('stoppedColor', t('designer.properties.stoppedColor'), '#64748b')}
          {color('alarmColor', t('designer.properties.alarmColor'), HMI_COLORS.bad)}
          {color('badgeBackground', t('designer.properties.badgeBackground'), '#f1f5f9')}
        </>
      )
    }
    if (type === 'PIPE') {
      const shaded = config.appearance === '3d'
      return (
        <>
          <SelectControl
            label={t('designer.properties.appearance')}
            value={shaded ? '3d' : 'flat'}
            options={[
              { value: 'flat', label: t('designer.properties.appearanceFlat') },
              { value: '3d', label: t('designer.properties.appearance3d') },
            ]}
            onChange={(appearance) => onConfigChange({ appearance })}
          />
          {shaded && (
            <>
              {num('thickness', t('designer.properties.pipeThickness'), 16, { min: 4, max: 80 })}
              <SelectControl
                label={t('designer.properties.pipeArrow')}
                value={stringValue(config.arrow, 'none')}
                options={[
                  { value: 'none', label: t('designer.properties.pipeArrowNone') },
                  { value: 'end', label: t('designer.properties.pipeArrowEnd') },
                  { value: 'start', label: t('designer.properties.pipeArrowStart') },
                ]}
                onChange={(arrow) => onConfigChange({ arrow })}
              />
              <SelectControl
                label={t('designer.properties.pipeFlanges')}
                value={stringValue(config.flanges, 'none')}
                options={[
                  { value: 'none', label: t('designer.properties.pipeFlangesNone') },
                  { value: 'center', label: t('designer.properties.pipeFlangesCenter') },
                  { value: 'both', label: t('designer.properties.pipeFlangesBoth') },
                  { value: 'thirds', label: t('designer.properties.pipeFlangesThirds') },
                ]}
                onChange={(flanges) => onConfigChange({ flanges })}
              />
            </>
          )}
          {color('color', t('designer.properties.pipeColor'), HMI_COLORS.neutral)}
          {color('flowColor', t('designer.properties.flowColor'), '#38bdf8')}
          {color('flowHighlightColor', t('designer.properties.flowHighlight'), '#bae6fd')}
        </>
      )
    }
    if (type === 'LANGUAGE_SELECTOR') {
      return (
        <>
          {color('color', t('designer.properties.iconColor'), '#0f172a')}
          {num('iconSize', t('designer.properties.iconSize'), 22, { min: 8, max: 96 })}
        </>
      )
    }
    if (type === 'POPUP')
      return color('backdropColor', t('designer.properties.popupBackdropColor'), 'rgba(15, 23, 42, 0.55)')
    return null
  }

  /** Step and write confirmation of the legacy controls that write tags. */
  function renderWriteFields(): ReactNode {
    if (!WRITE_CONTROL_TYPES.includes(type)) return null
    return (
      <>
        {type !== 'TOGGLE_BUTTON' && num('step', t('designer.inspector.fields.step'), 1, { min: 0 })}
        <InspectorToggle
          label={t('designer.inspector.fields.requireConfirm')}
          value={config.confirm === true}
          onChange={(confirm) => onConfigChange({ confirm })}
        />
        {config.confirm === true && text('confirmMessage', t('designer.inspector.fields.confirmMessage'))}
      </>
    )
  }

  const content = renderContent()
  const writeFields = renderWriteFields()
  const typography = renderTypography()
  const colors = renderColors()

  return (
    <>
      {(content || writeFields) && (
        <DesignGroup kind="content">
          {content}
          {writeFields}
        </DesignGroup>
      )}
      <StandardLayoutGroup widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        typography={
          typography && (
            <InspectorSection id="design.typography" title={t('designer.properties.typography')}>
              {typography}
            </InspectorSection>
          )
        }
        typeStyle={colors}
      />
      <StandardEffectsGroup widget={widget} onConfigChange={onConfigChange} />
    </>
  )
}

function stringValue(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}
function numberValue(value: unknown, fallback: number) {
  return typeof value === 'number' ? value : fallback
}
