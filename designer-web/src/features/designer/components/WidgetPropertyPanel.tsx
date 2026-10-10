import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/common/components/ui/input'
import { NumberInput } from '@/common/components/ui/number-input'
import { cn } from '@/utils/cn'
import { INSPECTOR_SCROLL_CLASS_NAME } from '../constants/designer.constants'
import type { InspectorTab } from '../types'
import { FigmaColorPill, FigmaNumberField } from './FigmaField'
import { InspectorCardList, InspectorSection, InspectorToggle } from './InspectorSection'
import {
  AppearanceSectionModern,
  DimensionsSection,
  EffectsSectionModern,
  FillSectionModern,
  PositionSection,
  StrokeSectionModern,
} from './inspector/FigmaDesignSections'
import { SelectControl, ToggleControl } from './inspector/InspectorControls'
import { ScreenTargetSelect } from './inspector/ScreenTargetSelect'
import { DesignGroup } from './inspector/DesignGroup'
import { WidgetDesignPanel } from './inspector/WidgetDesignPanel'
import { CONTEXTUAL_DESIGN_TYPES, hasShadowEffect } from '../utils/inspector.utils'
import { WidgetOperationPanel } from './WidgetOperationPanel'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'

interface WidgetPropertyPanelProps {
  /** Sidebar tab to show; the tab bar itself belongs to `DesignerRightSidebar`. */
  tab: InspectorTab
  widget: DesignerWidget
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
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
    <Input
      enableSymbols={['text', 'textOn', 'textOff', 'title', 'label', 'unit', 'trend', 'confirmMessage'].includes(key)}
      label={label}
      value={stringValue(config[key], fallback)}
      onChange={(event) => onConfigChange({ [key]: event.target.value })}
      placeholder={extra?.placeholder}
      className="h-8 text-xs"
    />
  )
  const num = (key: string, label: string, fallback: number, extra?: { min?: number; max?: number; step?: number }) => (
    <NumberInput
      label={label}
      min={extra?.min}
      max={extra?.max}
      step={extra?.step}
      value={numberValue(config[key], fallback)}
      onValueChange={(value) => onConfigChange({ [key]: value })}
    />
  )
  const color = (key: string, label: string, fallback: string) => (
    <ColorField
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
          {text('icon', t('designer.properties.iconName', 'Tên icon (Lucide)'))}
          <ScreenTargetSelect
            label={t('designer.properties.targetScreen', 'Màn hình đích')}
            value={stringValue(config.targetScreenId)}
            onChange={(targetScreenId) => onConfigChange({ targetScreenId })}
            projectId={projectId}
          />
          <InspectorToggle
            label={t('designer.properties.navActive', 'Đang hoạt động (Active)')}
            value={config.active === true}
            onChange={(active) => onConfigChange({ active })}
          />
        </>
      )
    }
    if (type === 'TOGGLE_BUTTON') {
      return (
        <div className="grid grid-cols-2 gap-2">
          {text('textOn', t('designer.properties.onText'))}
          {text('textOff', t('designer.properties.offText'))}
        </div>
      )
    }
    if (type === 'POPUP') return text('title', t('designer.properties.popupTitle'), t('designer.palette.items.POPUP'))
    if (type === 'INDICATOR' || type === 'LED') {
      return (
        <>
          {text('label', t('designer.properties.label'))}
          <SelectControl
            label={t('designer.properties.stateFrom', 'Nguồn trạng thái')}
            value={stringValue(config.stateFrom, 'value')}
            options={[
              { value: 'value', label: t('designer.properties.stateFromValue', 'Giá trị tag (Value)') },
              { value: 'quality', label: t('designer.properties.stateFromQuality', 'Chất lượng tag (Quality/Online)') },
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
          {text('code', t('designer.properties.code', 'Mã cảm biến (Code)'))}
          <SelectControl
            label={t('designer.properties.layout', 'Bố cục (Layout)')}
            value={stringValue(config.layout, 'card')}
            options={[
              { value: 'card', label: 'Thẻ đầy đủ (Card)' },
              { value: 'metric', label: 'Chỉ số (Metric)' },
              { value: 'row', label: 'Dòng danh sách (Row)' },
              { value: 'readout', label: 'Đồng hồ hiển thị (Readout)' },
              { value: 'inline', label: 'Nội tuyến (Inline)' },
            ]}
            onChange={(layout) => onConfigChange({ layout })}
          />
          <div className="grid grid-cols-2 gap-2">
            {num('value', t('designer.properties.value'), 0)}
            {text('unit', t('designer.properties.unit'))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {num('decimals', t('designer.properties.decimals', 'Số thập phân'), 0, { min: 0, max: 6 })}
            {text('icon', t('designer.properties.iconName', 'Icon'))}
          </div>
          {text('trend', t('designer.properties.trend'), '', { placeholder: '+12%' })}
        </>
      )
    }
    if (RANGE_TYPES.includes(type)) {
      return (
        <>
          {type !== 'GAUGE' && text('label', t('designer.properties.label'))}
          {type === 'TANK' && text('code', t('designer.properties.code', 'Mã cảm biến (Code)'))}
          {type === 'TANK' && (
            <SelectControl
              label={t('designer.properties.tankShape', 'Hình dạng bồn')}
              value={stringValue(config.shape, 'basin')}
              options={[
                { value: 'basin', label: 'Bể đáy cong (Basin)' },
                { value: 'rect', label: 'Bể chữ nhật (Rectangle)' },
                { value: 'cylinder', label: 'Bồn trụ đứng (Cylinder)' },
              ]}
              onChange={(shape) => onConfigChange({ shape })}
            />
          )}
          <div className="grid grid-cols-2 gap-2">
            {num('value', t('designer.properties.value'), 0)}
            {text('unit', t('designer.properties.unit'))}
            {num('min', t('designer.properties.min'), 0)}
            {num('max', t('designer.properties.max'), 100)}
          </div>
          {type === 'TANK' && (
            <>
              <InspectorToggle
                label={t('designer.properties.showScale', 'Hiển thị thang đo')}
                value={config.showScale === true}
                onChange={(showScale) => onConfigChange({ showScale })}
              />
              {config.showScale === true &&
                num('scaleTicks', t('designer.properties.scaleTicks', 'Số vạch chia'), 5, { min: 2, max: 11 })}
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
            label={t('designer.properties.listKind', 'Loại danh sách')}
            value={stringValue(config.listKind, 'alarms')}
            options={[
              { value: 'alarms', label: 'Cảnh báo (Alarms)' },
              { value: 'events', label: 'Sự kiện (Events)' },
            ]}
            onChange={(listKind) => onConfigChange({ listKind })}
          />
          <ToggleControl
            label={t('designer.properties.showHeader', 'Hiển thị tiêu đề bảng')}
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
              label={t('designer.properties.pumpDisplay', 'Chế độ hiển thị')}
              value={stringValue(config.display, 'full')}
              options={[
                { value: 'full', label: 'Đầy đủ (Hình + Nhãn + Badge)' },
                { value: 'symbol', label: 'Chỉ hình thiết bị (Symbol)' },
                { value: 'badge', label: 'Chỉ trạng thái (Badge)' },
              ]}
              onChange={(display) => onConfigChange({ display })}
            />
          )}
        </>
      )
    }
    if (type === 'DATETIME') {
      return (
        <>
          <SelectControl
            label={t('designer.properties.timeSource', 'Nguồn thời gian')}
            value={stringValue(config.timeSource, 'realtime')}
            options={[
              { value: 'realtime', label: t('designer.properties.timeSourceRealtime', 'Thời gian thực (Hệ thống)') },
              { value: 'custom', label: t('designer.properties.timeSourceCustom', 'Thời gian tùy chỉnh') },
            ]}
            onChange={(timeSource) => onConfigChange({ timeSource })}
          />
          {config.timeSource === 'custom' &&
            text('customTime', t('designer.properties.customTime', 'Thời gian tùy chỉnh'), '', {
              placeholder: '2026-10-09 14:30:00',
            })}
          {text('format', t('designer.properties.dateFormat', 'Định dạng'), 'HH:mm:ss DD/MM/YYYY', {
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
          <FontSizeField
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
          <FontSizeField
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
          <FontSizeField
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
          <FontSizeField
            label={t('designer.properties.fontSize')}
            value={numberValue(config.fontSize, 13)}
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />
          {color(textColorKey, t('designer.properties.textColor'), '#e2e8f0')}
        </>
      )
    }
    if (type === 'GAUGE') return color(textColorKey, t('designer.properties.textColor'), '#e2e8f0')
    if (type === 'DATETIME') {
      return (
        <>
          <FontSizeField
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
          {type !== 'LINE' && color('fill', t('designer.properties.fill'), '#1e293b')}
          {color('stroke', t('designer.properties.strokeColor'), '#64748b')}
          {type === 'LINE' && num('strokeWidth', t('designer.properties.strokeWidth'), 2, { min: 1 })}
        </>
      )
    }
    if (type === 'INDICATOR' || type === 'LED') {
      return (
        <>
          {color('colorOn', t('designer.properties.onColor'), '#22c55e')}
          {color('colorOff', t('designer.properties.offColor'), '#475569')}
        </>
      )
    }
    if (type === 'GAUGE' || type === 'LINEAR_GAUGE') {
      return (
        <>
          {color('color', t('designer.properties.valueBar'), '#2563eb')}
          {color('trackColor', t('designer.properties.trackColor'), '#e2e8f0')}
        </>
      )
    }
    if (type === 'NUMERIC_VALUE') {
      return (
        <>
          {color('iconColor', t('designer.properties.iconColor'), '#2563eb')}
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
          {color('tankBorderColor', t('designer.properties.tankBorder'), '#94a3b8')}
        </>
      )
    }
    if (type === 'ALARM_LIST') {
      return (
        <>
          {color('headerBackground', t('designer.properties.headerOrGrid'), '#e2e8f0')}
          {color('iconColor', t('designer.properties.alarmIcon'), '#f59e0b')}
        </>
      )
    }
    if (EQUIPMENT_TYPES.includes(type)) {
      return (
        <>
          {color('runningColor', t('designer.properties.runningColor'), '#10b981')}
          {color('stoppedColor', t('designer.properties.stoppedColor'), '#64748b')}
          {color('alarmColor', t('designer.properties.alarmColor'), '#ef4444')}
          {color('badgeBackground', t('designer.properties.badgeBackground'), '#f1f5f9')}
        </>
      )
    }
    if (type === 'PIPE') {
      return (
        <>
          {color('color', t('designer.properties.pipeColor'), '#94a3b8')}
          {color('flowColor', t('designer.properties.flowColor'), '#38bdf8')}
          {color('flowHighlightColor', t('designer.properties.flowHighlight'), '#bae6fd')}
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
      <DesignGroup kind="layout">
        <PositionSection widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
        <DimensionsSection widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
      </DesignGroup>
      <DesignGroup kind="style">
        {typography && (
          <InspectorSection id="design.typography" title={t('designer.properties.typography')}>
            {typography}
          </InspectorSection>
        )}
        {colors && (
          <InspectorSection id="design.widgetColors" title={t('designer.properties.widgetColors')}>
            {colors}
          </InspectorSection>
        )}
        <AppearanceSectionModern widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
        <FillSectionModern widget={widget} onConfigChange={onConfigChange} />
        <StrokeSectionModern widget={widget} onConfigChange={onConfigChange} />
      </DesignGroup>
      <DesignGroup kind="effects" configured={hasShadowEffect(config)}>
        <EffectsSectionModern widget={widget} onConfigChange={onConfigChange} />
      </DesignGroup>
    </>
  )
}

const FONT_SIZE_PRESETS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 96]

function FontSizeField({
  value,
  onChange,
  label,
}: {
  value: number
  onChange: (value: number) => void
  label: string
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-1">
      <span className="text-[11px] font-medium text-muted-foreground select-none">{label}</span>
      <div className="flex items-center gap-1.5">
        <FigmaNumberField
          prefix="T"
          ariaLabel={label}
          value={value}
          min={6}
          max={256}
          unit="px"
          onChange={onChange}
          className="flex-1"
        />
        <div className="relative w-24 shrink-0">
          <select
            value={FONT_SIZE_PRESETS.includes(value) ? value : ''}
            onChange={(event) => {
              const next = Number(event.target.value)
              if (next) onChange(next)
            }}
            className={cn(
              'h-7.5 w-full cursor-pointer appearance-none rounded-md border border-input/60 bg-field/40 pl-2.5 pr-6 text-xs font-medium text-foreground outline-none transition',
              'hover:bg-muted/40 focus:border-primary/60 focus:ring-1 focus:ring-primary/20',
            )}
            aria-label={t('designer.inspector.fontSizePresets', { name: label })}
          >
            <option value="" disabled hidden>
              {`${value} px`}
            </option>
            {FONT_SIZE_PRESETS.map((size) => (
              <option key={size} value={size} className="bg-popover text-popover-foreground">
                {size} px
              </option>
            ))}
          </select>
          <ChevronDown
            size={12}
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
        </div>
      </div>
    </div>
  )
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-1">
      <span className="text-[11px] font-medium text-muted-foreground select-none">{label}</span>
      <FigmaColorPill ariaLabel={label} color={value} onChangeColor={onChange} />
    </div>
  )
}

function stringValue(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}
function numberValue(value: unknown, fallback: number) {
  return typeof value === 'number' ? value : fallback
}
