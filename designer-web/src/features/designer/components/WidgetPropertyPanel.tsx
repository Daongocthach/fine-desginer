import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  ChevronDown,
  Eye,
  EyeOff,
  FlipHorizontal,
  FlipVertical,
  ImagePlus,
  Link,
  Loader2,
  Lock,
  LockOpen,
  RotateCw,
  Trash2,
  Unlink,
} from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import { resolveApiAssetUrl } from '@/services/api'
import { Button } from '@/common/components/ui/button'
import { FormField } from '@/common/components/ui/form-field'
import { Input } from '@/common/components/ui/input'
import { NumberInput } from '@/common/components/ui/number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { cn } from '@/utils/cn'
import { INSPECTOR_SCROLL_CLASS_NAME } from '../constants/designer.constants'
import type { InspectorTab } from '../types'
import { AutoLayoutSection } from './AutoLayoutSection'
import { FigmaColorPill, FigmaIconButton, FigmaNumberField } from './FigmaField'
import { InspectorHeader, InspectorSection, InspectorToggle } from './InspectorSection'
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
  const [iconSearch, setIconSearch] = useState('')
  const filteredIconNames = useMemo(() => {
    const query = iconSearch.trim().toLowerCase()
    return iconNames.filter((name) => !query || name.includes(query)).slice(0, 72)
  }, [iconSearch])

  const isContainer = type === 'PANEL' || type === 'GROUP'

  const [ratioLocked, setRatioLocked] = useState(false)
  const aspectRatio = useMemo(() => {
    if (widget.width > 0 && widget.height > 0) {
      return widget.width / widget.height
    }
    return 1
  }, [widget.width, widget.height])

  const handleWidthChange = (width: number) => {
    if (ratioLocked && aspectRatio > 0) {
      const nextHeight = Math.max(1, Math.round(width / aspectRatio))
      onChange({ width, height: nextHeight })
    } else {
      onChange({ width })
    }
  }

  const handleHeightChange = (height: number) => {
    if (ratioLocked && aspectRatio > 0) {
      const nextWidth = Math.max(1, Math.round(height * aspectRatio))
      onChange({ height, width: nextWidth })
    } else {
      onChange({ height })
    }
  }

  const handleAlign = (mode: 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom') => {
    const parent = widget.parentWidgetId ? widgets.find((w) => w.id === widget.parentWidgetId) : undefined
    const bounds = parent ?? { x: 0, y: 0, width: 1920, height: 1080 }
    let { x, y } = widget
    if (mode === 'left') x = bounds.x
    if (mode === 'hcenter') x = Math.round(bounds.x + (bounds.width - widget.width) / 2)
    if (mode === 'right') x = bounds.x + bounds.width - widget.width
    if (mode === 'top') y = bounds.y
    if (mode === 'vcenter') y = Math.round(bounds.y + (bounds.height - widget.height) / 2)
    if (mode === 'bottom') y = bounds.y + bounds.height - widget.height
    onChange({ x, y })
  }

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
    if (type === 'CHECKBOX' || type === 'RADIO') {
      return (
        <InspectorToggle
          label={t('designer.properties.active')}
          value={config.value === true}
          onChange={(checked) => onConfigChange({ value: checked })}
        />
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
    if (type === 'TAG_TABLE' || type === 'ALARM_LIST') {
      const pagingMode = stringValue(config.pagingMode, 'all')
      return (
        <>
          {text('title', t('designer.properties.title'))}
          <Select value={pagingMode} onValueChange={(value) => onConfigChange({ pagingMode: value })}>
            <SelectTrigger label={t('designer.properties.pagingMode')} className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              <SelectItem value="all">{t('designer.properties.pagingModes.all')}</SelectItem>
              <SelectItem value="pagination">{t('designer.properties.pagingModes.pagination')}</SelectItem>
              <SelectItem value="infinite">{t('designer.properties.pagingModes.infinite')}</SelectItem>
            </SelectContent>
          </Select>
          {pagingMode === 'pagination' &&
            num('pageSize', t('designer.properties.pageSize'), 5, { min: 1, max: 50, step: 1 })}
          {pagingMode === 'infinite' &&
            num('batchSize', t('designer.properties.batchSize'), 10, { min: 1, max: 50, step: 1 })}
        </>
      )
    }
    if (type === 'REALTIME_TREND' || type === 'CHART') {
      return (
        <>
          {type === 'REALTIME_TREND' && text('title', t('designer.properties.title'))}
          <div className="grid grid-cols-2 gap-2">
            {text('unit', t('designer.properties.unit'))}
            {num('value', t('designer.properties.value'), 0)}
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
      const currentFontSize = numberValue(config.fontSize, 16)
      return (
        <div className="space-y-2.5">
          {/* Cỡ chữ: input + cụm chọn font size cùng 1 dòng */}
          <FontSizeField
            label={t('designer.properties.fontSize')}
            value={currentFontSize}
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />

          {/* Màu chữ: luôn luôn 1 dòng riêng vì có mã hex */}
          <ColorField
            label={t('designer.properties.textColor')}
            value={stringValue(config.color ?? config.textColor, '#f8fafc')}
            onChange={(val) => onConfigChange({ color: val, textColor: val })}
          />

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
        </div>
      )
    }
    if (
      type === 'BUTTON' ||
      type === 'PUSH_BUTTON' ||
      type === 'NAVIGATION_BUTTON' ||
      type === 'POPUP_BUTTON' ||
      type === 'TOGGLE_BUTTON' ||
      type === 'ROCKER_BUTTON'
    ) {
      const currentFontSize = numberValue(config.fontSize, 14)
      return (
        <div className="space-y-2.5">
          {/* Cỡ chữ: input + cụm chọn font size cùng 1 dòng */}
          <FontSizeField
            label={t('designer.properties.fontSize', 'Cỡ chữ')}
            value={currentFontSize}
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />

          {/* Màu chữ: luôn luôn 1 dòng riêng vì có mã hex */}
          <ColorField
            label={t('designer.properties.textColor', 'Màu chữ')}
            value={stringValue(config.textColor ?? config.color, '#ffffff')}
            onChange={(val) => onConfigChange({ textColor: val, color: val })}
          />
        </div>
      )
    }
    if (type === 'NUMERIC_VALUE') {
      const currentFontSize = numberValue(config.fontSize, 24)
      return (
        <div className="space-y-2.5">
          {/* Cỡ chữ giá trị: input + cụm chọn font size cùng 1 dòng */}
          <FontSizeField
            label={t('designer.properties.valueFontSize', 'Cỡ chữ giá trị')}
            value={currentFontSize}
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />

          {/* Màu chữ giá trị: luôn luôn 1 dòng riêng vì có mã hex */}
          <ColorField
            label={t('designer.properties.valueColor', 'Màu chữ giá trị')}
            value={stringValue(config.textColor, '#0f172a')}
            onChange={(val) => onConfigChange({ textColor: val })}
          />

          {/* Màu nhãn: luôn luôn 1 dòng riêng vì có mã hex */}
          <ColorField
            label={t('designer.properties.labelColor', 'Màu nhãn')}
            value={stringValue(config.labelColor, '#64748b')}
            onChange={(val) => onConfigChange({ labelColor: val })}
          />
        </div>
      )
    }
    if (TITLED_LIST_TYPES.includes(type)) {
      const currentFontSize = numberValue(config.fontSize, 13)
      return (
        <div className="space-y-2.5">
          {/* Cỡ chữ: input + cụm chọn font size cùng 1 dòng */}
          <FontSizeField
            label={t('designer.properties.fontSize', 'Cỡ chữ')}
            value={currentFontSize}
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />

          {/* Màu tiêu đề: luôn luôn 1 dòng riêng vì có mã hex */}
          <ColorField
            label={t('designer.properties.titleColor', 'Màu tiêu đề')}
            value={stringValue(config.titleColor, '#0f172a')}
            onChange={(val) => onConfigChange({ titleColor: val })}
          />

          {/* Màu chữ nội dung: luôn luôn 1 dòng riêng vì có mã hex */}
          <ColorField
            label={t('designer.properties.contentColor', 'Màu chữ nội dung')}
            value={stringValue(config.textColor, '#334155')}
            onChange={(val) => onConfigChange({ textColor: val })}
          />
        </div>
      )
    }
    if (type === 'GAUGE') {
      return (
        <div className="space-y-2.5">
          {/* Màu chữ số: luôn luôn 1 dòng riêng vì có mã hex */}
          <ColorField
            label={t('designer.properties.textColor', 'Màu chữ số')}
            value={stringValue(config.textColor, '#e2e8f0')}
            onChange={(val) => onConfigChange({ textColor: val })}
          />
        </div>
      )
    }
    if (type === 'INDICATOR' || type === 'LED') {
      return (
        <div className="space-y-2.5">
          <FontSizeField
            label={t('designer.properties.fontSize', 'Cỡ chữ')}
            value={numberValue(config.fontSize, 13)}
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />
          <ColorField
            label={t('designer.properties.textColor', 'Màu chữ')}
            value={stringValue(config.textColor, '#e2e8f0')}
            onChange={(val) => onConfigChange({ textColor: val })}
          />
        </div>
      )
    }
    if (type === 'TEXT_INPUT' || type === 'NUMERIC_INPUT' || type === 'SELECT') {
      return (
        <div className="space-y-2.5">
          <FontSizeField
            label={t('designer.properties.fontSize', 'Cỡ chữ')}
            value={numberValue(config.fontSize, 14)}
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />
          <ColorField
            label={t('designer.properties.textColor', 'Màu chữ')}
            value={stringValue(config.textColor, '#0f172a')}
            onChange={(val) => onConfigChange({ textColor: val })}
          />
        </div>
      )
    }
    if (type === 'ICON') {
      return (
        <div className="space-y-2">
          {/* Màu biểu tượng: 1 dòng riêng vì có mã hex */}
          {color('color', t('designer.properties.color'), '#2563eb')}
          <div className="grid grid-cols-2 gap-2">
            {num('size', t('designer.properties.size'), Math.min(widget.width, widget.height) * 0.55, { min: 12 })}
            {num('strokeWidth', t('designer.properties.strokeWidth'), 2, { min: 0.5, max: 4, step: 0.25 })}
          </div>
        </div>
      )
    }
    return null
  }

  /** Colours specific to the widget type, including on/off and running/stopped state colours. */
  function renderColors(): ReactNode {
    if (type === 'RECTANGLE' || type === 'ELLIPSE' || type === 'LINE') {
      return (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {type !== 'LINE' && color('fill', t('designer.properties.fill'), '#1e293b')}
            {color('stroke', t('designer.properties.strokeColor'), '#64748b')}
          </div>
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
          {color(headerKey, t('designer.properties.headerOrGrid'), '#e2e8f0')}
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
        {/* Alignment */}
        <div className="space-y-1">
          <span className="text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.properties.alignment', 'Căn chỉnh')}
          </span>
          <div className="flex items-center justify-between rounded-md border border-input/60 bg-field/40 p-0.5">
            <FigmaIconButton title={t('designer.properties.alignLeft', 'Căn trái')} onClick={() => handleAlign('left')}>
              <AlignStartHorizontal size={14} />
            </FigmaIconButton>
            <FigmaIconButton
              title={t('designer.properties.alignCenterHorizontal', 'Căn giữa ngang')}
              onClick={() => handleAlign('hcenter')}
            >
              <AlignCenterHorizontal size={14} />
            </FigmaIconButton>
            <FigmaIconButton
              title={t('designer.properties.alignRight', 'Căn phải')}
              onClick={() => handleAlign('right')}
            >
              <AlignEndHorizontal size={14} />
            </FigmaIconButton>
            <div className="mx-0.5 h-3.5 w-px bg-border/60 shrink-0" />
            <FigmaIconButton title={t('designer.properties.alignTop', 'Căn trên')} onClick={() => handleAlign('top')}>
              <AlignStartVertical size={14} />
            </FigmaIconButton>
            <FigmaIconButton
              title={t('designer.properties.alignCenterVertical', 'Căn giữa dọc')}
              onClick={() => handleAlign('vcenter')}
            >
              <AlignCenterVertical size={14} />
            </FigmaIconButton>
            <FigmaIconButton
              title={t('designer.properties.alignBottom', 'Căn dưới')}
              onClick={() => handleAlign('bottom')}
            >
              <AlignEndVertical size={14} />
            </FigmaIconButton>
          </div>
        </div>

        {/* Position */}
        <div className="space-y-1">
          <span className="text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.properties.position', 'Tọa độ')}
          </span>
          <div className="grid grid-cols-2 gap-2">
            <FigmaNumberField prefix="X" ariaLabel="X" value={widget.x} unit="px" onChange={(x) => onChange({ x })} />
            <FigmaNumberField prefix="Y" ariaLabel="Y" value={widget.y} unit="px" onChange={(y) => onChange({ y })} />
          </div>
        </div>

        {/* Dimensions */}
        <div className="space-y-1">
          <span className="text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.properties.dimensions', 'Kích thước')}
          </span>
          <div className="flex items-center gap-1.5">
            <div className="grid flex-1 grid-cols-2 gap-2">
              <FigmaNumberField
                prefix="W"
                ariaLabel="Width"
                value={widget.width}
                min={1}
                unit="px"
                onChange={(width) => handleWidthChange(width)}
              />
              <FigmaNumberField
                prefix="H"
                ariaLabel="Height"
                value={widget.height}
                min={1}
                unit="px"
                onChange={(height) => handleHeightChange(height)}
              />
            </div>
            <FigmaIconButton
              title={
                ratioLocked
                  ? t('designer.properties.unlockRatio', 'Mở khóa tỷ lệ')
                  : t('designer.properties.lockRatio', 'Khóa tỷ lệ')
              }
              active={ratioLocked}
              onClick={() => setRatioLocked(!ratioLocked)}
            >
              {ratioLocked ? <Link size={13} /> : <Unlink size={13} />}
            </FigmaIconButton>
          </div>
        </div>

        {/* Rotation */}
        <div className="space-y-1">
          <span className="text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.properties.rotation', 'Góc xoay')}
          </span>
          <div className="flex items-center gap-1.5">
            <FigmaNumberField
              prefix="∠"
              ariaLabel="Rotation"
              value={widget.rotation || 0}
              unit="°"
              onChange={(rotation) => onChange({ rotation })}
              className="flex-1"
            />
            <div className="flex items-center gap-0.5 shrink-0 rounded-md border border-input/60 bg-field/40 p-0.5">
              <FigmaIconButton
                title={t('designer.properties.rotate90', 'Xoay 90°')}
                onClick={() => onChange({ rotation: ((widget.rotation || 0) + 90) % 360 })}
              >
                <RotateCw size={13} />
              </FigmaIconButton>
              <FigmaIconButton
                title={t('designer.properties.flipHorizontal', 'Lật ngang')}
                onClick={() => onChange({ rotation: ((widget.rotation || 0) + 180) % 360 })}
              >
                <FlipHorizontal size={13} />
              </FigmaIconButton>
              <FigmaIconButton
                title={t('designer.properties.flipVertical', 'Lật dọc')}
                onClick={() => onChange({ rotation: (360 - (widget.rotation || 0)) % 360 })}
              >
                <FlipVertical size={13} />
              </FigmaIconButton>
            </div>
          </div>
        </div>

        <AutoLayoutSection widget={widget} widgets={widgets} onConfigChange={onConfigChange} />
      </InspectorSection>

      {content && (
        <InspectorSection id="design.content" title={t('designer.inspector.groups.content')}>
          {content}
        </InspectorSection>
      )}

      {typography && (
        <InspectorSection id="design.typography" title={t('designer.properties.typography', 'Kiểu chữ')}>
          {typography}
        </InspectorSection>
      )}

      <InspectorSection id="design.appearance" title={t('designer.inspector.groups.appearance')}>
        <div className="space-y-3">
          {/* Bo góc (Corner radius) - dòng riêng */}
          <div className="space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground select-none">
              {t('designer.properties.cornerRadius', 'Bo góc')}
            </span>
            <FigmaNumberField
              prefix="⛶"
              ariaLabel={t('designer.properties.cornerRadius')}
              value={numberValue(config.radius, isContainer ? 12 : type === 'ICON' ? 10 : 0)}
              min={0}
              unit="px"
              onChange={(radius) => onConfigChange({ radius: Math.max(0, radius) })}
            />
          </div>

          {/* Màu tô / Nền: màu và opacity cùng 1 row */}
          <div className="space-y-1.5 border-t border-border/60 pt-2">
            <span className="text-[11px] font-semibold text-foreground select-none">
              {t('designer.properties.fill', 'Màu tô / Nền')}
            </span>
            <FigmaColorPill
              color={stringValue(config.background, '#ffffff')}
              opacity={numberValue(config.opacity, 1)}
              onChangeColor={(background) => onConfigChange({ background })}
              onChangeOpacity={(opacity) => onConfigChange({ opacity })}
            />
            {type === 'POPUP' && (
              <div className="pt-1.5 space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground select-none">
                  {t('designer.properties.popupBackdropColor', 'Màu nền tối popup')}
                </span>
                <FigmaColorPill
                  color={stringValue(config.backdropColor, 'rgba(15, 23, 42, 0.55)')}
                  onChangeColor={(backdropColor) => onConfigChange({ backdropColor })}
                />
              </div>
            )}
          </div>

          {/* Specific colors */}
          {colors && (
            <div className="space-y-2 border-t border-border/60 pt-2">
              <span className="text-[11px] font-semibold text-foreground select-none">
                {t('designer.properties.widgetColors', 'Màu thành phần')}
              </span>
              {colors}
            </div>
          )}

          {/* Container shadow */}
          {isContainer && (
            <div className="border-t border-border/60 pt-2">
              <InspectorToggle
                label={t('designer.properties.shadow')}
                value={config.shadow !== false}
                onChange={(shadow) => onConfigChange({ shadow })}
              />
            </div>
          )}
        </div>
      </InspectorSection>
    </>
  )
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
            onChange={(e) => {
              const val = Number(e.target.value)
              if (val) onChange(val)
            }}
            className="h-7.5 w-full appearance-none rounded-md border border-input/60 bg-field/40 pl-2.5 pr-6 text-xs font-medium text-foreground outline-none transition hover:bg-muted/40 focus:border-primary/60 focus:ring-1 focus:ring-primary/20 cursor-pointer"
            aria-label={label}
          >
            <option value="" disabled hidden>
              {`${value} px`}
            </option>
            {FONT_SIZE_PRESETS.map((sz) => (
              <option key={sz} value={sz} className="bg-popover text-popover-foreground">
                {sz} px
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

function ColorField({
  label,
  value,
  onChange,
  opacity,
  onChangeOpacity,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  opacity?: number
  onChangeOpacity?: (opacity: number) => void
}) {
  return (
    <div className="space-y-1">
      {label && <span className="text-[11px] font-medium text-muted-foreground select-none">{label}</span>}
      <FigmaColorPill
        ariaLabel={label}
        color={value}
        opacity={opacity}
        onChangeColor={onChange}
        onChangeOpacity={onChangeOpacity}
      />
    </div>
  )
}

function stringValue(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}
function numberValue(value: unknown, fallback: number) {
  return typeof value === 'number' ? value : fallback
}
