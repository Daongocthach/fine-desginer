import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Eye,
  EyeOff,
  ImagePlus,
  Languages,
  Loader2,
  Lock,
  LockOpen,
  Trash2,
} from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import { resolveApiAssetUrl } from '@/services/api'
import { Button } from '@/common/components/ui/button'
import { Badge } from '@/common/components/ui/badge'
import { ColorInput } from '@/common/components/ui/color-input'
import { FormField } from '@/common/components/ui/form-field'
import { Input } from '@/common/components/ui/input'
import { NumberInput } from '@/common/components/ui/number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { useProjectTranslations } from '@/features/projects/hooks'
import { cn } from '@/utils/cn'
import { INSPECTOR_SCROLL_CLASS_NAME } from '../constants/designer.constants'
import type { InspectorTab } from '../types'
import { AutoLayoutSection } from './AutoLayoutSection'
import {
  InspectorCount,
  InspectorHeader,
  InspectorSection,
  InspectorSubsection,
  InspectorToggle,
} from './InspectorSection'
import { TextTemplateField } from './text-template/TextTemplateField'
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

const TEXT_TYPES = ['TEXT', 'BUTTON', 'PUSH_BUTTON', 'NAVIGATION_BUTTON', 'POPUP_BUTTON']
const EQUIPMENT_TYPES = ['MOTOR', 'PUMP', 'VALVE', 'CONVEYOR', 'FAN', 'SENSOR', 'HEATER', 'CIRCUIT_BREAKER']
const RANGE_TYPES = ['GAUGE', 'PROGRESS_BAR', 'TANK', 'SLIDER', 'NUMERIC_INPUT']
const TITLED_LIST_TYPES = ['ALARM_LIST', 'TAG_TABLE', 'REALTIME_TREND']

/**
 * Inspector of one widget for the "Design" or "Operation" tab of the right
 * sidebar. Both tabs share the fixed identity header (name, type, show/hide,
 * lock, delete); the tab content scrolls below it.
 */
export function WidgetPropertyPanel({ tab, onDelete, onOpenCode, ...props }: WidgetPropertyPanelProps) {
  const { t } = useTranslation()
  const { widget, onChange } = props
  const type = widget.type.toUpperCase()
  const visible = widget.visible !== false
  const locked = widget.locked === true
  return (
    <div className="flex h-full min-h-0 w-full select-none flex-col bg-background text-xs text-foreground">
      <InspectorHeader
        title={widget.name || t(`designer.palette.items.${type}`, type)}
        subtitle={type}
        actions={
          <>
            <IconToggle
              active={!visible}
              label={visible ? t('designer.layers.hideWidget') : t('designer.layers.showWidget')}
              onClick={() => onChange({ visible: !visible })}
            >
              {visible ? <Eye size={14} /> : <EyeOff size={14} />}
            </IconToggle>
            <IconToggle
              active={locked}
              label={locked ? t('designer.layers.unlockWidget') : t('designer.layers.lockWidget')}
              onClick={() => onChange({ locked: !locked })}
            >
              {locked ? <Lock size={14} /> : <LockOpen size={14} />}
            </IconToggle>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={onDelete}
              aria-label={t('designer.properties.deleteWidget')}
              title={t('designer.properties.deleteWidget')}
            >
              <Trash2 size={14} />
            </Button>
          </>
        }
      />
      <div className={INSPECTOR_SCROLL_CLASS_NAME}>
        {tab === 'design' ? (
          <WidgetDesignPanel {...props} />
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

/** "Design" tab: Layout → Content → Appearance. */
function WidgetDesignPanel({
  widget,
  widgets,
  onChange,
  onConfigChange,
  onImageUpload,
  projectId,
}: WidgetDesignPanelProps) {
  const { t } = useTranslation()
  const type = widget.type.toUpperCase()
  const config = widget.config
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const translationsQuery = useProjectTranslations(projectId)
  const widgetTranslations = useMemo(
    () =>
      (translationsQuery.data ?? [])
        .filter((translation) => translation.widgetId === widget.id)
        .sort(
          (left, right) =>
            Number(right.language.isDefault) - Number(left.language.isDefault) ||
            left.language.displayName.localeCompare(right.language.displayName) ||
            left.property.localeCompare(right.property),
        ),
    [translationsQuery.data, widget.id],
  )
  const [iconSearch, setIconSearch] = useState('')
  const filteredIconNames = useMemo(() => {
    const query = iconSearch.trim().toLowerCase()
    return iconNames.filter((name) => !query || name.includes(query)).slice(0, 72)
  }, [iconSearch])

  const isContainer = type === 'PANEL' || type === 'GROUP'

  async function uploadImage(file?: File) {
    if (!file || !onImageUpload) return
    setUploadingImage(true)
    setUploadError('')
    try {
      await onImageUpload(file)
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : t('designer.properties.uploadImageFailed'))
    } finally {
      setUploadingImage(false)
      if (imageInputRef.current) imageInputRef.current.value = ''
    }
  }

  const text = (key: string, label: string, fallback = '', extra?: { placeholder?: string; mono?: boolean }) => (
    <Input
      label={label}
      value={stringValue(config[key], fallback)}
      onChange={(event) => onConfigChange({ [key]: event.target.value })}
      placeholder={extra?.placeholder}
      className={cn('h-8 text-xs', extra?.mono && 'font-mono')}
    />
  )
  const num = (key: string, label: string, fallback: number, extra?: { min?: number; max?: number; step?: number }) => (
    <NumberField
      label={label}
      value={numberValue(config[key], fallback)}
      min={extra?.min}
      max={extra?.max}
      step={extra?.step}
      onChange={(value) => onConfigChange({ [key]: value })}
    />
  )
  const color = (key: string, label: string, fallback: string) => (
    <ColorField
      label={label}
      value={stringValue(config[key], fallback)}
      onChange={(value) => onConfigChange({ [key]: value })}
    />
  )

  /** Fields that change what the widget shows (text, value, image…). Rendered first. */
  function renderContent(): ReactNode {
    if (TEXT_TYPES.includes(type)) {
      return (
        <>
          {type === 'TEXT' ? (
            <TextTemplateField widget={widget} projectId={projectId} />
          ) : (
            text('text', t('designer.properties.buttonText'))
          )}
          {(type === 'BUTTON' || type === 'PUSH_BUTTON') && (
            <Select
              value={stringValue(config.variant, 'primary')}
              onValueChange={(variant) => onConfigChange({ variant })}
            >
              <SelectTrigger label={t('designer.properties.variant')} className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="text-xs">
                <SelectItem value="primary">{t('designer.properties.variantPrimary')}</SelectItem>
                <SelectItem value="secondary">{t('designer.properties.variantSecondary')}</SelectItem>
              </SelectContent>
            </Select>
          )}
        </>
      )
    }
    if (type === 'POPUP') {
      return text('title', t('designer.properties.popupTitle'), t('designer.palette.items.POPUP'))
    }
    if (type === 'IMAGE') {
      const src = stringValue(config.src)
      return (
        <>
          {src && (
            <img
              src={resolveApiAssetUrl(src)}
              alt={t('designer.properties.imagePreviewAlt')}
              className="h-28 w-full rounded-xl border border-border bg-muted object-contain"
            />
          )}
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => void uploadImage(event.target.files?.[0])}
          />
          {onImageUpload && (
            <Button
              type="button"
              variant="outline"
              className="h-8 w-full gap-2 border-input bg-field text-xs text-foreground hover:bg-field-hover"
              disabled={uploadingImage}
              onClick={() => imageInputRef.current?.click()}
            >
              {uploadingImage ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
              {uploadingImage
                ? t('designer.properties.uploadingImage')
                : t('designer.properties.uploadImageFromDevice')}
            </Button>
          )}
          {uploadError && (
            <p role="alert" className="text-[11px] text-destructive">
              {uploadError}
            </p>
          )}
          {text('src', t('designer.properties.imageUrl'))}
          <Select
            value={stringValue(config.objectFit, 'contain')}
            onValueChange={(objectFit) => onConfigChange({ objectFit })}
          >
            <SelectTrigger label={t('designer.properties.objectFit')} className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              <SelectItem value="contain">{t('designer.properties.fitContain')}</SelectItem>
              <SelectItem value="cover">{t('designer.properties.fitCover')}</SelectItem>
              <SelectItem value="fill">{t('designer.properties.fitFill')}</SelectItem>
            </SelectContent>
          </Select>
        </>
      )
    }
    if (type === 'ICON') {
      const current = stringValue(config.icon, 'activity')
      return (
        <>
          <Input
            label={t('designer.properties.lucideIcon')}
            value={iconSearch}
            onChange={(event) => setIconSearch(event.target.value)}
            placeholder={t('designer.properties.searchIconsPlaceholder')}
            className="h-8 text-xs"
          />
          <div className="grid max-h-48 grid-cols-6 gap-1 overflow-y-auto rounded-xl border border-input bg-field p-1.5 shadow-xs">
            {filteredIconNames.map((name) => {
              const active = current === name
              return (
                <Button
                  key={name}
                  type="button"
                  variant="ghost"
                  title={name}
                  aria-label={t('designer.properties.selectIcon', { name })}
                  aria-pressed={active}
                  onClick={() => onConfigChange({ icon: name })}
                  className={cn(
                    'aspect-square h-auto w-full rounded-lg border p-0',
                    active
                      ? 'border-primary bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary'
                      : 'border-transparent text-muted-foreground',
                  )}
                >
                  <DynamicIcon name={name as IconName} size={16} />
                </Button>
              )
            })}
          </div>
          <p className="text-[10px] text-muted-foreground">
            {t('designer.properties.currentlySelected')} <span className="font-mono text-primary">{current}</span>
            {iconSearch && ` · ${t('designer.properties.firstResults', { count: filteredIconNames.length })}`}
          </p>
        </>
      )
    }
    if (type === 'INDICATOR' || type === 'LED') {
      return (
        <>
          {text('label', t('designer.properties.label'))}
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
          <div className="grid grid-cols-2 gap-2">
            {num('value', t('designer.properties.value'), 0)}
            {text('unit', t('designer.properties.unit'))}
          </div>
          {text('trend', t('designer.properties.trend'), '', { placeholder: '+12%' })}
        </>
      )
    }
    if (RANGE_TYPES.includes(type)) {
      return (
        <>
          {type !== 'GAUGE' && text('label', t('designer.properties.label'))}
          <div className="grid grid-cols-2 gap-2">
            {num('value', t('designer.properties.value'), 0)}
            {text('unit', t('designer.properties.unit'))}
            {num('min', t('designer.properties.min'), 0)}
            {num('max', t('designer.properties.max'), 100)}
          </div>
        </>
      )
    }
    if (isContainer || TITLED_LIST_TYPES.includes(type)) {
      return text('title', t('designer.properties.title'))
    }
    return null
  }

  /** Typography of text widgets and the glyph of icons. */
  function renderTypography(): ReactNode {
    if (type === 'TEXT') {
      return (
        <>
          <div className="grid grid-cols-2 gap-2">
            {num('fontSize', t('designer.properties.fontSize'), 16, { min: 1 })}
            {color('color', t('designer.properties.textColor'), '#f8fafc')}
          </div>
          <FormField label={t('designer.properties.textAlign')}>
            <div className="grid grid-cols-3 overflow-hidden rounded-xl border border-input bg-field shadow-xs">
              {[
                { value: 'left', label: t('designer.properties.alignLeft'), icon: AlignLeft },
                { value: 'center', label: t('designer.properties.alignCenter'), icon: AlignCenter },
                { value: 'right', label: t('designer.properties.alignRight'), icon: AlignRight },
              ].map(({ value, label, icon: Icon }) => {
                const active = stringValue(config.align, 'center') === value
                return (
                  <Button
                    key={value}
                    type="button"
                    variant="ghost"
                    title={label}
                    aria-label={label}
                    aria-pressed={active}
                    onClick={() => onConfigChange({ align: value })}
                    className={cn(
                      'h-8 rounded-none border-r border-input last:border-r-0',
                      active
                        ? 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground'
                        : 'text-muted-foreground',
                    )}
                  >
                    <Icon size={15} />
                  </Button>
                )
              })}
            </div>
          </FormField>
        </>
      )
    }
    if (type === 'BUTTON' || type === 'PUSH_BUTTON') {
      return color('textColor', t('designer.properties.textColor'), '#ffffff')
    }
    if (type === 'ICON') {
      return (
        <div className="grid grid-cols-2 gap-2">
          {color('color', t('designer.properties.color'), '#2563eb')}
          {num('size', t('designer.properties.size'), Math.min(widget.width, widget.height) * 0.55, { min: 12 })}
          {num('strokeWidth', t('designer.properties.strokeWidth'), 2, { min: 0.5, max: 4, step: 0.25 })}
        </div>
      )
    }
    return null
  }

  /** Colours specific to the widget type, including on/off and running/stopped state colours. */
  function renderColors(): ReactNode {
    if (type === 'RECTANGLE' || type === 'ELLIPSE' || type === 'LINE') {
      return (
        <div className="grid grid-cols-2 gap-2">
          {type !== 'LINE' && color('fill', t('designer.properties.fill'), '#1e293b')}
          {color('stroke', t('designer.properties.strokeColor'), '#64748b')}
          {num('strokeWidth', t('designer.properties.strokeWidth'), 1, { min: 1 })}
        </div>
      )
    }
    if (type === 'INDICATOR' || type === 'LED') {
      return (
        <div className="grid grid-cols-2 gap-2">
          {color('colorOn', t('designer.properties.onColor'), '#22c55e')}
          {color('colorOff', t('designer.properties.offColor'), '#475569')}
        </div>
      )
    }
    if (type === 'GAUGE') {
      return (
        <div className="grid grid-cols-2 gap-2">
          {color('color', t('designer.properties.valueBar'), '#60a5fa')}
          {color('trackColor', t('designer.properties.trackColor'), '#334155')}
          {color('textColor', t('designer.properties.textColor'), '#e2e8f0')}
        </div>
      )
    }
    if (type === 'CHART') {
      return (
        <div className="grid grid-cols-2 gap-2">
          {color('color', t('designer.properties.lineColor'), '#38bdf8')}
          {color('gridColor', t('designer.properties.gridColor'), '#334155')}
        </div>
      )
    }
    if (type === 'NUMERIC_VALUE') {
      return (
        <div className="grid grid-cols-2 gap-2">
          {color('textColor', t('designer.properties.valueColor'), '#0f172a')}
          {color('labelColor', t('designer.properties.labelColor'), '#64748b')}
          {color('iconColor', t('designer.properties.iconColor'), '#2563eb')}
          {color('iconBackground', t('designer.properties.iconBackground'), '#eff6ff')}
          {color('trendColor', t('designer.properties.trendColor'), '#059669')}
        </div>
      )
    }
    if (type === 'PROGRESS_BAR') {
      return (
        <div className="grid grid-cols-2 gap-2">
          {color('color', t('designer.properties.barColor'), '#2563eb')}
          {color('trackColor', t('designer.properties.trackColor'), '#e2e8f0')}
        </div>
      )
    }
    if (type === 'TANK') {
      return (
        <div className="grid grid-cols-2 gap-2">
          {color('fillColor', t('designer.properties.liquidColor'), '#38bdf8')}
          {color('emptyColor', t('designer.properties.emptyColor'), '#f1f5f9')}
          {color('tankBorderColor', t('designer.properties.tankBorder'), '#94a3b8')}
        </div>
      )
    }
    if (TITLED_LIST_TYPES.includes(type)) {
      const headerKey = type === 'REALTIME_TREND' ? 'gridColor' : 'headerBackground'
      return (
        <div className="grid grid-cols-2 gap-2">
          {color('titleColor', t('designer.properties.titleColor'), '#0f172a')}
          {color(headerKey, t('designer.properties.headerOrGrid'), '#e2e8f0')}
          {color('textColor', t('designer.properties.contentColor'), '#334155')}
          {type === 'ALARM_LIST' && color('iconColor', t('designer.properties.alarmIcon'), '#f59e0b')}
        </div>
      )
    }
    if (EQUIPMENT_TYPES.includes(type)) {
      return (
        <div className="grid grid-cols-2 gap-2">
          {color('runningColor', t('designer.properties.runningColor'), '#10b981')}
          {color('stoppedColor', t('designer.properties.stoppedColor'), '#64748b')}
          {color('alarmColor', t('designer.properties.alarmColor'), '#ef4444')}
          {color('badgeBackground', t('designer.properties.badgeBackground'), '#f1f5f9')}
        </div>
      )
    }
    if (type === 'PIPE') {
      return (
        <div className="grid grid-cols-2 gap-2">
          {color('color', t('designer.properties.pipeColor'), '#94a3b8')}
          {color('flowColor', t('designer.properties.flowColor'), '#38bdf8')}
          {color('flowHighlightColor', t('designer.properties.flowHighlight'), '#bae6fd')}
        </div>
      )
    }
    return null
  }

  const content = renderContent()
  const typography = renderTypography()
  const colors = renderColors()

  return (
    <>
      <InspectorSection id="design.layout" title={t('designer.inspector.groups.layout')}>
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label={t('designer.properties.positionX')}
            value={widget.x}
            unit="px"
            onChange={(x) => onChange({ x })}
          />
          <NumberField
            label={t('designer.properties.positionY')}
            value={widget.y}
            unit="px"
            onChange={(y) => onChange({ y })}
          />
          <NumberField
            label={t('designer.properties.width')}
            value={widget.width}
            min={1}
            unit="px"
            onChange={(width) => onChange({ width })}
          />
          <NumberField
            label={t('designer.properties.height')}
            value={widget.height}
            min={1}
            unit="px"
            onChange={(height) => onChange({ height })}
          />
          <NumberField
            label={t('designer.properties.rotation')}
            value={widget.rotation}
            unit="°"
            onChange={(rotation) => onChange({ rotation })}
          />
        </div>
        <AutoLayoutSection widget={widget} widgets={widgets} onConfigChange={onConfigChange} />
      </InspectorSection>

      {(content || widgetTranslations.length > 0) && (
        <InspectorSection id="design.content" title={t('designer.inspector.groups.content')}>
          {content}
          {widgetTranslations.length > 0 && (
            <InspectorSection
              id="design.translations"
              level="nested"
              defaultOpen={false}
              title={t('designer.properties.translations')}
              icon={<Languages size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />}
              meta={
                <InspectorCount
                  count={widgetTranslations.length}
                  label={t('designer.inspector.translationCount', { count: widgetTranslations.length })}
                />
              }
            >
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                {widgetTranslations.map((translation) => (
                  <div key={translation.id} className="flex items-start gap-3 px-2.5 py-2">
                    <div className="w-24 min-w-0 shrink-0">
                      <div className="flex items-center gap-1">
                        <span className="truncate font-medium" title={translation.language.displayName}>
                          {translation.language.displayName}
                        </span>
                        {translation.language.isDefault && (
                          <Badge variant="outline" size="sm" className="h-4 px-1 text-[8px] text-primary">
                            {t('designer.properties.defaultLanguage')}
                          </Badge>
                        )}
                      </div>
                      <p className="truncate text-[9px] text-muted-foreground" title={translation.property}>
                        {translationPropertyLabel(translation.property, t)}
                      </p>
                    </div>
                    <p className="min-w-0 flex-1 break-words text-right text-xs" title={translation.value}>
                      {translation.value}
                    </p>
                  </div>
                ))}
              </div>
            </InspectorSection>
          )}
        </InspectorSection>
      )}

      <InspectorSection id="design.appearance" title={t('designer.inspector.groups.appearance')}>
        {typography && (
          <InspectorSubsection
            title={
              type === 'ICON' ? t('designer.inspector.appearance.icon') : t('designer.inspector.appearance.typography')
            }
          >
            {typography}
          </InspectorSubsection>
        )}
        {colors && (
          <InspectorSubsection title={t('designer.inspector.appearance.colors')}>{colors}</InspectorSubsection>
        )}
        <InspectorSubsection title={t('designer.inspector.appearance.background')}>
          {color('background', t('designer.properties.background'), '#ffffff')}
          {type === 'POPUP' &&
            text('backdropColor', t('designer.properties.popupBackdropColor'), 'rgba(15, 23, 42, 0.55)', {
              mono: true,
            })}
        </InspectorSubsection>
        <InspectorSubsection title={t('designer.inspector.appearance.border')}>
          <div className="grid grid-cols-2 gap-2">
            {color('borderColor', t('designer.properties.border'), '#dbe3ef')}
            {num('borderWidth', t('designer.properties.borderWidth'), 0, { min: 0 })}
            {num('radius', t('designer.properties.cornerRadius'), isContainer ? 12 : type === 'ICON' ? 10 : 0, {
              min: 0,
            })}
          </div>
        </InspectorSubsection>
        <InspectorSubsection title={t('designer.inspector.appearance.effects')}>
          <NumberField
            label={t('designer.properties.opacity')}
            value={numberValue(config.opacity, 1)}
            min={0}
            max={1}
            step={0.05}
            onChange={(opacity) => onConfigChange({ opacity: Math.max(0, Math.min(1, opacity)) })}
          />
          {isContainer && (
            <InspectorToggle
              label={t('designer.properties.shadow')}
              value={config.shadow !== false}
              onChange={(shadow) => onConfigChange({ shadow })}
            />
          )}
        </InspectorSubsection>
      </InspectorSection>
    </>
  )
}

function translationPropertyLabel(property: string, t: TFunction) {
  const prop = property.split('.').at(-1) ?? ''
  const keyMap: Record<string, string> = {
    text: 'designer.properties.transPropText',
    label: 'designer.properties.transPropLabel',
    title: 'designer.properties.transPropTitle',
    placeholder: 'designer.properties.transPropPlaceholder',
    description: 'designer.properties.transPropDescription',
    tooltip: 'designer.properties.transPropTooltip',
    unit: 'designer.properties.transPropUnit',
  }
  const key = keyMap[prop]
  return key ? t(key) : property
}

function IconToggle({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      className={cn('h-7 w-7', active ? 'bg-primary/10 text-primary hover:text-primary' : 'text-muted-foreground')}
    >
      {children}
    </Button>
  )
}

function NumberField({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  unit?: string
  onChange: (value: number) => void
}) {
  return (
    <NumberInput label={label} min={min} max={max} step={step} unit={unit} value={value} onValueChange={onChange} />
  )
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <ColorInput label={label} value={value} onValueChange={onChange} />
}

function stringValue(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}
function numberValue(value: unknown, fallback: number) {
  return typeof value === 'number' ? value : fallback
}
