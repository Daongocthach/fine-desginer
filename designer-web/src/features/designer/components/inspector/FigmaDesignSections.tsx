import {
  ChevronDown,
  ChevronUp,
  Droplet,
  Eye,
  EyeOff,
  FlipHorizontal,
  FlipVertical,
  Italic,
  Maximize2,
  Minus,
  Plus,
  RotateCw,
  Scan,
  SlidersHorizontal,
} from 'lucide-react'
import { useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Switch } from '@/common/components/ui/switch'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { cn } from '@/utils/cn'
import {
  INSPECTOR_FONT_FAMILIES,
  INSPECTOR_FONT_WEIGHTS,
} from '../../constants/inspector.constants'
import { configBoolean, configNumber, configString } from '../../utils/inspector.utils'
import { useInspectorSection } from '../../hooks/useInspectorSections'
import type { AutoLayoutAlign, AutoLayoutConfig, AutoLayoutJustify, AutoLayoutPadding, LayoutItemConfig, LayoutSizeMode } from '../../types/auto-layout.types'
import { resolvePadding } from '../../utils/auto-layout.utils'
import {
  AlignCenterHIcon,
  AlignCenterVIcon,
  AlignBottomIcon,
  AlignLeftIcon,
  AlignRightIcon,
  AlignTopIcon,
  AutoLayoutFlowIcon,
  ConstraintsIcon,
  CornerRadiusIcon,
  FlexColumnIcon,
  FlexRowIcon,
  FlexWrapIcon,
  GapIcon,
  GridLayoutIcon,
  IndividualSidesIcon,
  LetterSpacingIcon,
  LineHeightIcon,
  OpacityCheckerIcon,
  PaddingHorizontalIcon,
  PaddingVerticalIcon,
  ResizeAutoHeightIcon,
  ResizeAutoWidthIcon,
  ResizeFixedIcon,
  ReverseDirectionIcon,
  StrokeWidthIcon,
  StyleLibraryIcon,
} from './FigmaInspectorIcons'

/* -------------------------------------------------------------------------
 * Shared Section Container
 * ------------------------------------------------------------------------- */

export interface InspectorSectionModernProps {
  id: string
  title: string
  ariaLabel?: string
  actions?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}

export function InspectorSectionModern({
  id,
  title,
  ariaLabel,
  actions,
  defaultOpen = true,
  children,
}: InspectorSectionModernProps) {
  const [open, setOpen] = useInspectorSection(id, defaultOpen)
  const headingId = useId()
  const contentId = useId()

  return (
    <section aria-labelledby={headingId} className="border-b border-border/60 px-3.5 py-3 last:border-b-0">
      <div className="flex items-center justify-between gap-1 select-none">
        <h3 id={headingId} className="m-0 text-[13px] font-semibold text-foreground flex-1">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={contentId}
            aria-label={ariaLabel}
            onClick={() => setOpen(!open)}
            className="flex items-center w-full text-left font-semibold text-foreground cursor-pointer outline-none select-none"
          >
            <span>{title}</span>
          </button>
        </h3>
        <div className="flex items-center gap-1 shrink-0">
          {actions}
          <button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            onClick={() => setOpen(!open)}
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-colors"
          >
            {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>
      {open && (
        <div id={contentId} className="mt-2.5 space-y-2.5">
          {children}
        </div>
      )}
    </section>
  )
}

/* -------------------------------------------------------------------------
 * Input Fields with exact Figma UI3 style
 * ------------------------------------------------------------------------- */

export interface ModernNumberFieldProps {
  prefix?: ReactNode
  value: number | string
  onChange: (val: number) => void
  min?: number
  max?: number
  step?: number
  unit?: string
  badge?: string
  ariaLabel?: string
  className?: string
  disabled?: boolean
}

export function ModernNumberField({
  prefix,
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  step = 1,
  unit,
  badge,
  ariaLabel,
  className,
  disabled,
}: ModernNumberFieldProps) {
  const [text, setText] = useState<string>(() => String(value ?? 0))
  const [prevVal, setPrevVal] = useState(value)

  if (value !== prevVal) {
    setPrevVal(value)
    setText(String(value ?? 0))
  }

  const commit = (num: number) => {
    const clamped = Math.min(max, Math.max(min, num))
    setText(String(clamped))
    onChange(clamped)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      const mult = e.shiftKey ? 10 : 1
      const current = parseFloat(text) || 0
      commit(current + step * mult)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      const mult = e.shiftKey ? 10 : 1
      const current = parseFloat(text) || 0
      commit(current - step * mult)
    } else if (e.key === 'Enter') {
      e.currentTarget.blur()
    }
  }

  return (
    <div
      className={cn(
        'group relative flex h-8.5 w-full items-center rounded-lg border border-input/80 bg-field/70 px-2.5 text-xs transition-colors',
        'hover:border-input focus-within:border-primary focus-within:bg-field focus-within:ring-1 focus-within:ring-primary/25',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      {prefix && (
        <span className="mr-1.5 shrink-0 select-none text-[11px] font-medium text-muted-foreground flex items-center">
          {prefix}
        </span>
      )}
      <input
        type="number"
        aria-label={ariaLabel}
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          const num = parseFloat(e.target.value)
          if (!isNaN(num)) onChange(Math.min(max, Math.max(min, num)))
        }}
        onBlur={() => {
          const num = parseFloat(text)
          if (isNaN(num)) setText(String(value ?? 0))
          else commit(num)
        }}
        onKeyDown={handleKeyDown}
        className="h-full w-full min-w-0 bg-transparent font-mono text-xs text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      {unit && <span className="ml-0.5 shrink-0 select-none font-mono text-[11px] text-muted-foreground">{unit}</span>}
      {badge && (
        <span className="ml-1.5 shrink-0 select-none rounded bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground border border-border/40">
          {badge}
        </span>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------
 * SECTION 1: Vị trí (Position)
 * ------------------------------------------------------------------------- */

export interface PositionSectionProps {
  widget: DesignerWidget
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  onFocusWidget?: () => void
}

export function PositionSection({ widget, widgets, onChange, onFocusWidget }: PositionSectionProps) {
  const { t } = useTranslation()

  const align = (mode: 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom') => {
    const parent = widget.parentWidgetId ? widgets.find((item) => item.id === widget.parentWidgetId) : undefined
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

  return (
    <InspectorSectionModern
      id="design.layout"
      title={t('designer.inspector.groups.position', 'Vị trí')}
      ariaLabel={`${t('designer.inspector.groups.position', 'Vị trí')} - ${t('designer.inspector.groups.layout', 'Bố cục')}`}
      actions={
        <button
          type="button"
          onClick={onFocusWidget}
          title={t('designer.canvas.focusWidget', 'Tiêu điểm widget')}
          className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-colors"
        >
          <Scan size={14} />
        </button>
      }
    >
      {/* Căn chỉnh */}
      <div>
        <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
          {t('designer.properties.alignment', 'Căn chỉnh')}
        </label>
        <div className="grid grid-cols-2 gap-2">
          {/* Căn ngang */}
          <div className="flex h-8 items-center justify-between rounded-lg border border-input/70 bg-field/40 p-0.5">
            <button
              type="button"
              onClick={() => align('left')}
              title={t('designer.properties.alignLeft', 'Căn trái')}
              className="flex h-7 flex-1 items-center justify-center rounded-md text-blue-600 bg-blue-50 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs hover:bg-blue-100/50 cursor-pointer transition-all"
            >
              <AlignLeftIcon />
            </button>
            <button
              type="button"
              onClick={() => align('hcenter')}
              title={t('designer.properties.alignCenterHorizontal', 'Căn giữa ngang')}
              className="flex h-7 flex-1 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-all"
            >
              <AlignCenterHIcon />
            </button>
            <button
              type="button"
              onClick={() => align('right')}
              title={t('designer.properties.alignRight', 'Căn phải')}
              className="flex h-7 flex-1 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-all"
            >
              <AlignRightIcon />
            </button>
          </div>
          {/* Căn dọc */}
          <div className="flex h-8 items-center justify-between rounded-lg border border-input/70 bg-field/40 p-0.5">
            <button
              type="button"
              onClick={() => align('top')}
              title={t('designer.properties.alignTop', 'Căn trên')}
              className="flex h-7 flex-1 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-all"
            >
              <AlignTopIcon />
            </button>
            <button
              type="button"
              onClick={() => align('vcenter')}
              title={t('designer.properties.alignCenterVertical', 'Căn giữa dọc')}
              className="flex h-7 flex-1 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-all"
            >
              <AlignCenterVIcon />
            </button>
            <button
              type="button"
              onClick={() => align('bottom')}
              title={t('designer.properties.alignBottom', 'Căn dưới')}
              className="flex h-7 flex-1 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-all"
            >
              <AlignBottomIcon />
            </button>
          </div>
        </div>
      </div>

      {/* Vị trí X, Y */}
      <div>
        <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
          {t('designer.properties.position', 'Vị trí')}
        </label>
        <div className="flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-2 gap-2">
            <ModernNumberField
              prefix="X"
              ariaLabel="X"
              value={widget.x}
              unit="px"
              onChange={(x) => onChange({ x })}
            />
            <ModernNumberField
              prefix="Y"
              ariaLabel="Y"
              value={widget.y}
              unit="px"
              onChange={(y) => onChange({ y })}
            />
          </div>
          <button
            type="button"
            title={t('designer.properties.constraints', 'Ràng buộc / Cố định')}
            className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 text-blue-600 dark:text-blue-400 hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
          >
            <ConstraintsIcon />
          </button>
        </div>
      </div>

      {/* Góc xoay */}
      <div>
        <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
          {t('designer.properties.rotation', 'Góc xoay')}
        </label>
        <div className="grid grid-cols-2 gap-2">
          <ModernNumberField
            prefix="∠"
            ariaLabel="Rotation"
            value={widget.rotation || 0}
            unit="°"
            onChange={(rotation) => onChange({ rotation })}
          />
          <div className="flex h-8.5 items-center justify-between rounded-lg border border-input/70 bg-field/40 p-0.5">
            <button
              type="button"
              onClick={() => onChange({ rotation: ((widget.rotation || 0) + 90) % 360 })}
              title={t('designer.properties.rotate90', 'Xoay 90°')}
              className="flex h-7 flex-1 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-all"
            >
              <RotateCw size={13} />
            </button>
            <button
              type="button"
              onClick={() => onChange({ rotation: ((widget.rotation || 0) + 180) % 360 })}
              title={t('designer.properties.flipHorizontal', 'Lật ngang')}
              className="flex h-7 flex-1 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-all"
            >
              <FlipHorizontal size={13} />
            </button>
            <button
              type="button"
              onClick={() => onChange({ rotation: (360 - (widget.rotation || 0)) % 360 })}
              title={t('designer.properties.flipVertical', 'Lật dọc')}
              className="flex h-7 flex-1 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-all"
            >
              <FlipVertical size={13} />
            </button>
          </div>
        </div>
      </div>
    </InspectorSectionModern>
  )
}

/* -------------------------------------------------------------------------
 * SECTION 2: Kích thước (Size & Dimensions)
 * ------------------------------------------------------------------------- */

export interface DimensionsSectionProps {
  widget: DesignerWidget
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
}

export function DimensionsSection({ widget, onChange, onConfigChange }: DimensionsSectionProps) {
  const { t } = useTranslation()
  const [ratioLocked, setRatioLocked] = useState(false)
  const ratio = useMemo(
    () => (widget.width > 0 && widget.height > 0 ? widget.width / widget.height : 1),
    [widget.width, widget.height],
  )

  const resizeMode = configString(widget.config, 'textAutoResize', 'auto-height')

  const setWidth = (width: number) =>
    onChange(ratioLocked ? { width, height: Math.max(1, Math.round(width / ratio)) } : { width })
  const setHeight = (height: number) =>
    onChange(ratioLocked ? { height, width: Math.max(1, Math.round(height * ratio)) } : { height })

  const handleResizeMode = (mode: 'auto-width' | 'auto-height' | 'fixed') => {
    onConfigChange({
      textAutoResize: mode,
      wrap: mode !== 'auto-width',
    })
  }

  return (
    <InspectorSectionModern
      id="design.dimensions"
      title={t('designer.properties.dimensions', 'Kích thước')}
    >
      {/* Thay đổi kích thước */}
      <div>
        <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
          {t('designer.inspector.fields.resizing', 'Thay đổi kích thước')}
        </label>
        <div className="flex h-8 items-center rounded-lg border border-input/70 bg-field/40 p-0.5">
          <button
            type="button"
            onClick={() => handleResizeMode('auto-width')}
            title={t('designer.inspector.fields.autoWidth', 'Tự động chiều rộng')}
            className={cn(
              'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
              resizeMode === 'auto-width'
                ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
          >
            <ResizeAutoWidthIcon />
          </button>
          <button
            type="button"
            onClick={() => handleResizeMode('auto-height')}
            title={t('designer.inspector.fields.autoHeight', 'Tự động chiều cao')}
            className={cn(
              'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
              resizeMode === 'auto-height'
                ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
          >
            <ResizeAutoHeightIcon />
          </button>
          <button
            type="button"
            onClick={() => handleResizeMode('fixed')}
            title={t('designer.inspector.fields.fixedSize', 'Kích thước cố định')}
            className={cn(
              'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
              resizeMode === 'fixed'
                ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
          >
            <ResizeFixedIcon />
          </button>
        </div>
      </div>

      {/* Kích thước W, H & lock */}
      <div>
        <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
          {t('designer.properties.dimensions', 'Kích thước')}
        </label>
        <div className="flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-2 gap-2">
            <ModernNumberField
              prefix="W"
              ariaLabel="Width"
              value={widget.width}
              min={1}
              badge={resizeMode === 'auto-width' ? t('designer.inspector.fields.auto', 'Tự động') : undefined}
              unit={resizeMode !== 'auto-width' ? 'px' : undefined}
              onChange={setWidth}
            />
            <ModernNumberField
              prefix="H"
              ariaLabel="Height"
              value={widget.height}
              min={1}
              unit="px"
              badge={resizeMode === 'auto-height' ? t('designer.inspector.fields.stretch', 'Co giãn') : undefined}
              onChange={setHeight}
            />
          </div>
          <button
            type="button"
            onClick={() => setRatioLocked(!ratioLocked)}
            title={
              ratioLocked
                ? t('designer.properties.unlockRatio', 'Mở khóa tỷ lệ')
                : t('designer.properties.lockRatio', 'Khóa tỷ lệ')
            }
            className={cn(
              'flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 transition-colors cursor-pointer',
              ratioLocked
                ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border-blue-200/60'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/60',
            )}
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>
    </InspectorSectionModern>
  )
}

/* -------------------------------------------------------------------------
 * SECTION: Bố cục tự động (Auto Layout)
 * ------------------------------------------------------------------------- */

export interface AutoLayoutSectionModernProps {
  widget: DesignerWidget
  widgets?: readonly DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
}

export function AutoLayoutSectionModern({
  widget,
  onChange,
  onConfigChange,
}: AutoLayoutSectionModernProps) {
  const { t } = useTranslation()
  const config = widget.config
  const layout = (config.autoLayout as AutoLayoutConfig | null) || {
    mode: 'flex',
    direction: 'row',
    align: 'start',
    justify: 'start',
    gap: 160,
    padding: 0,
    wrap: false,
  }

  const setLayout = (patch: Partial<AutoLayoutConfig>) => {
    onConfigChange({ autoLayout: { ...layout, ...patch } })
  }

  const direction = layout.direction || 'row'
  const mode = layout.mode || 'flex'
  const wrap = layout.wrap || false
  const gap = layout.gap ?? 0
  const padding = resolvePadding(layout.padding)
  const clipContent = configBoolean(config, 'clipContent', true)

  const [individualPadding, setIndividualPadding] = useState(false)
  const [ratioLocked, setRatioLocked] = useState(false)
  const ratio = useMemo(
    () => (widget.width > 0 && widget.height > 0 ? widget.width / widget.height : 1),
    [widget.width, widget.height],
  )

  const setWidth = (width: number) =>
    onChange(ratioLocked ? { width, height: Math.max(1, Math.round(width / ratio)) } : { width })
  const setHeight = (height: number) =>
    onChange(ratioLocked ? { height, width: Math.max(1, Math.round(height * ratio)) } : { height })

  const layoutItem = (config.layoutItem as LayoutItemConfig | undefined) || {}
  const widthMode = layoutItem.width || 'fill'
  const heightMode = layoutItem.height || 'fill'

  const setSizeMode = (axis: 'width' | 'height', val: LayoutSizeMode) => {
    onConfigChange({ layoutItem: { ...layoutItem, [axis]: val } })
  }

  // 3x3 alignment matrix handler
  const handleMatrixSelect = (row: number, col: number) => {
    const alignVal: AutoLayoutAlign = row === 0 ? 'start' : row === 1 ? 'center' : 'end'
    const justifyVal: AutoLayoutJustify = col === 0 ? 'start' : col === 1 ? 'center' : 'end'
    setLayout({ align: alignVal, justify: justifyVal })
  }

  const currentRow = layout.align === 'end' ? 2 : layout.align === 'center' ? 1 : 0
  const currentCol = layout.justify === 'end' ? 2 : layout.justify === 'center' ? 1 : 0

  return (
    <InspectorSectionModern
      id="design.autoLayout"
      title={t('designer.inspector.groups.autoLayout', 'Bố cục tự động')}
      actions={
        <button
          type="button"
          title={t('designer.autoLayout.title', 'Bố cục tự động')}
          className="flex h-6 w-6 items-center justify-center rounded text-blue-600 dark:text-blue-400 hover:bg-muted/60 cursor-pointer transition-colors"
        >
          <AutoLayoutFlowIcon />
        </button>
      }
    >
      {/* Hướng */}
      <div>
        <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
          {t('designer.inspector.fields.direction', 'Hướng')}
        </label>
        <div className="flex items-center gap-1.5">
          <div className="flex flex-1 h-8 items-center rounded-lg border border-input/70 bg-field/40 p-0.5">
            <button
              type="button"
              onClick={() => setLayout({ mode: 'flex', direction: 'row', wrap: false })}
              title={t('designer.autoLayout.directionRow', 'Hàng ngang')}
              className={cn(
                'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
                mode === 'flex' && direction === 'row' && !wrap
                  ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <FlexRowIcon />
            </button>
            <button
              type="button"
              onClick={() => setLayout({ mode: 'flex', direction: 'column', wrap: false })}
              title={t('designer.autoLayout.directionColumn', 'Cột dọc')}
              className={cn(
                'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
                mode === 'flex' && direction === 'column'
                  ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <FlexColumnIcon />
            </button>
            <button
              type="button"
              onClick={() => setLayout({ mode: 'flex', wrap: true })}
              title={t('designer.autoLayout.wrap', 'Tự xuống dòng')}
              className={cn(
                'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
                mode === 'flex' && wrap
                  ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <FlexWrapIcon />
            </button>
            <button
              type="button"
              onClick={() => setLayout({ mode: 'grid' })}
              title={t('designer.autoLayout.modeGrid', 'Lưới')}
              className={cn(
                'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
                mode === 'grid'
                  ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <GridLayoutIcon />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setLayout({ wrap: !wrap })}
            title="Đảo chiều / Tự xuống dòng"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
          >
            <ReverseDirectionIcon />
          </button>
        </div>
      </div>

      {/* Thay đổi kích thước */}
      <div>
        <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
          {t('designer.inspector.fields.resizing', 'Thay đổi kích thước')}
        </label>
        <div className="flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-2 gap-2">
            {/* W control */}
            <div className="flex h-8.5 items-center rounded-lg border border-input/80 bg-field/70 px-2 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field">
              <span className="mr-1 text-[11px] font-semibold text-muted-foreground shrink-0 select-none">W</span>
              <input
                type="number"
                value={widget.width}
                min={1}
                onChange={(e) => setWidth(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-12 bg-transparent font-mono text-xs text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <Select
                value={widthMode}
                onValueChange={(val) => setSizeMode('width', val as LayoutSizeMode)}
              >
                <SelectTrigger className="ml-auto h-6 border-0 bg-transparent p-0 text-[11px] font-medium text-muted-foreground hover:text-foreground focus:ring-0 shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  <SelectItem value="fill">{t('designer.inspector.fields.stretch', 'Co giãn')}</SelectItem>
                  <SelectItem value="fixed">{t('designer.inspector.fields.fixedSize', 'Cố định')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {/* H control */}
            <div className="flex h-8.5 items-center rounded-lg border border-input/80 bg-field/70 px-2 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field">
              <span className="mr-1 text-[11px] font-semibold text-muted-foreground shrink-0 select-none">H</span>
              <input
                type="number"
                value={widget.height}
                min={1}
                onChange={(e) => setHeight(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-12 bg-transparent font-mono text-xs text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <Select
                value={heightMode}
                onValueChange={(val) => setSizeMode('height', val as LayoutSizeMode)}
              >
                <SelectTrigger className="ml-auto h-6 border-0 bg-transparent p-0 text-[11px] font-medium text-muted-foreground hover:text-foreground focus:ring-0 shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  <SelectItem value="fill">{t('designer.inspector.fields.stretch', 'Co giãn')}</SelectItem>
                  <SelectItem value="fixed">{t('designer.inspector.fields.fixedSize', 'Cố định')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRatioLocked(!ratioLocked)}
            title={ratioLocked ? t('designer.properties.unlockRatio', 'Mở khóa tỷ lệ') : t('designer.properties.lockRatio', 'Khóa tỷ lệ')}
            className={cn(
              'flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 transition-colors cursor-pointer',
              ratioLocked ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border-blue-200/60' : 'text-muted-foreground hover:text-foreground hover:bg-muted/60',
            )}
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>

      {/* Căn chỉnh & Khoảng cách */}
      <div className="flex items-center gap-3">
        {/* Căn chỉnh (3x3 Matrix) */}
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.properties.alignment', 'Căn chỉnh')}
          </label>
          <div className="grid grid-cols-3 grid-rows-3 h-[68px] w-[84px] gap-0.5 rounded-lg border border-input/80 bg-field/60 p-1">
            {[0, 1, 2].map((r) =>
              [0, 1, 2].map((c) => {
                const active = currentRow === r && currentCol === c
                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => handleMatrixSelect(r, c)}
                    title={`Căn hàng ${r + 1}, cột ${c + 1}`}
                    className={cn(
                      'flex items-center justify-center rounded transition-all cursor-pointer',
                      active
                        ? 'bg-blue-100 text-blue-600 dark:bg-blue-950/80 dark:text-blue-400 border border-blue-300/80 shadow-2xs'
                        : 'text-muted-foreground/60 hover:bg-muted/60 hover:text-foreground',
                    )}
                  >
                    {active ? (
                      <svg width="10" height="10" viewBox="0 0 12 12" fill="currentColor">
                        <rect x="1" y="2" width="7" height="1.5" rx="0.5" />
                        <rect x="1" y="5.25" width="10" height="1.5" rx="0.5" />
                        <rect x="1" y="8.5" width="5" height="1.5" rx="0.5" />
                      </svg>
                    ) : (
                      <span className="block h-1 w-1 rounded-full bg-current" />
                    )}
                  </button>
                )
              }),
            )}
          </div>
        </div>

        {/* Khoảng cách */}
        <div className="flex flex-col justify-between flex-1 h-[68px]">
          <label className="text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.autoLayout.gap', 'Khoảng cách')}
          </label>
          <div className="flex items-center gap-1.5">
            <div className="flex flex-1 h-8.5 items-center rounded-lg border border-input/80 bg-field/70 px-2 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field">
              <span className="mr-1.5 text-muted-foreground shrink-0"><GapIcon /></span>
              <input
                type="number"
                value={gap}
                min={0}
                onChange={(e) => setLayout({ gap: Math.max(0, parseInt(e.target.value) || 0) })}
                className="w-full bg-transparent font-mono text-xs text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <div className="flex items-center text-muted-foreground shrink-0 ml-1 select-none">
                <span className="text-[11px] font-mono mr-0.5">px</span>
                <ChevronDown size={12} />
              </div>
            </div>
            <button
              type="button"
              title="Cài đặt khoảng cách nâng cao"
              className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
            >
              <SlidersHorizontal size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Đệm */}
      <div>
        <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
          {t('designer.inspector.fields.padding', 'Đệm')}
        </label>
        {!individualPadding ? (
          <div className="flex items-center gap-1.5">
            <div className="grid flex-1 grid-cols-2 gap-2">
              <ModernNumberField
                prefix={<PaddingHorizontalIcon />}
                ariaLabel="Horizontal padding"
                value={padding.left}
                min={0}
                unit="px"
                onChange={(val) =>
                  setLayout({
                    padding: { ...padding, left: Math.max(0, val), right: Math.max(0, val) },
                  })
                }
              />
              <ModernNumberField
                prefix={<PaddingVerticalIcon />}
                ariaLabel="Vertical padding"
                value={padding.top}
                min={0}
                unit="px"
                onChange={(val) =>
                  setLayout({
                    padding: { ...padding, top: Math.max(0, val), bottom: Math.max(0, val) },
                  })
                }
              />
            </div>
            <button
              type="button"
              onClick={() => setIndividualPadding(true)}
              title="Đệm từng phía"
              className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
            >
              <IndividualSidesIcon />
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="grid grid-cols-4 gap-1.5">
              <ModernNumberField
                prefix="T"
                value={padding.top}
                min={0}
                onChange={(val) => setLayout({ padding: { ...padding, top: Math.max(0, val) } })}
              />
              <ModernNumberField
                prefix="R"
                value={padding.right}
                min={0}
                onChange={(val) => setLayout({ padding: { ...padding, right: Math.max(0, val) } })}
              />
              <ModernNumberField
                prefix="B"
                value={padding.bottom}
                min={0}
                onChange={(val) => setLayout({ padding: { ...padding, bottom: Math.max(0, val) } })}
              />
              <ModernNumberField
                prefix="L"
                value={padding.left}
                min={0}
                onChange={(val) => setLayout({ padding: { ...padding, left: Math.max(0, val) } })}
              />
            </div>
            <button
              type="button"
              onClick={() => setIndividualPadding(false)}
              className="text-[10px] text-primary hover:underline cursor-pointer"
            >
              Thu gọn đệm
            </button>
          </div>
        )}
      </div>

      {/* Cắt nội dung */}
      <div className="flex items-center gap-2 pt-0.5">
        <input
          id="clipContentCheckbox"
          type="checkbox"
          checked={clipContent}
          onChange={(e) => onConfigChange({ clipContent: e.target.checked })}
          className="h-3.5 w-3.5 rounded border-input text-primary focus:ring-primary/25 cursor-pointer"
        />
        <label
          htmlFor="clipContentCheckbox"
          className="text-xs font-medium text-foreground select-none cursor-pointer"
        >
          {t('designer.inspector.fields.clipContent', 'Cắt nội dung')}
        </label>
      </div>
    </InspectorSectionModern>
  )
}

/* -------------------------------------------------------------------------
 * SECTION 3: Giao diện (Appearance: Opacity & Corner Radius)
 * ------------------------------------------------------------------------- */

export interface AppearanceSectionModernProps {
  widget: DesignerWidget
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
}

export function AppearanceSectionModern({ widget, onChange, onConfigChange }: AppearanceSectionModernProps) {
  const { t } = useTranslation()
  const config = widget.config
  const opacityPct = Math.round(configNumber(config, 'opacity', 1) * 100)
  const radius = configNumber(config, 'radius', 0)
  const visible = widget.visible !== false
  const [individualCorners, setIndividualCorners] = useState(false)

  return (
    <InspectorSectionModern
      id="design.appearance"
      title={t('designer.properties.appearance', 'Giao diện')}
      actions={
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onChange({ visible: !visible })}
            title={visible ? 'Ẩn' : 'Hiện'}
            aria-label={visible ? 'Ẩn' : 'Hiện'}
            className={cn(
              'flex h-6 w-6 items-center justify-center rounded cursor-pointer transition-colors',
              !visible ? 'text-destructive hover:bg-destructive/10' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
          >
            {visible ? <Eye size={14} /> : <EyeOff size={14} />}
          </button>
          <button
            type="button"
            title={t('designer.properties.effects', 'Hiệu ứng')}
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-colors"
          >
            <Droplet size={14} />
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        {/* Độ mờ */}
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.properties.opacity', 'Độ mờ')}
          </label>
          <ModernNumberField
            prefix={<OpacityCheckerIcon />}
            ariaLabel={t('designer.properties.opacity', 'Độ mờ')}
            value={opacityPct}
            min={0}
            max={100}
            unit="%"
            onChange={(val) => onConfigChange({ opacity: val / 100 })}
          />
        </div>
        {/* Bo góc */}
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.properties.cornerRadius', 'Bo góc')}
          </label>
          <div className="flex items-center gap-1.5">
            <ModernNumberField
              prefix={<CornerRadiusIcon />}
              ariaLabel={t('designer.properties.cornerRadius', 'Bo góc')}
              value={radius}
              min={0}
              unit="px"
              onChange={(r) => onConfigChange({ radius: Math.max(0, r) })}
            />
            <button
              type="button"
              onClick={() => setIndividualCorners(!individualCorners)}
              title={t('designer.properties.individualCorners', 'Bo góc độc lập')}
              className={cn(
                'flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 transition-colors cursor-pointer',
                individualCorners
                  ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border-blue-200/60'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/60',
              )}
            >
              <IndividualSidesIcon />
            </button>
          </div>
        </div>
      </div>
      {individualCorners && (
        <div className="grid grid-cols-4 gap-1.5 pt-1">
          <ModernNumberField
            prefix="⌜"
            value={radius}
            min={0}
            onChange={(r) => onConfigChange({ radius: Math.max(0, r) })}
          />
          <ModernNumberField
            prefix="⌝"
            value={radius}
            min={0}
            onChange={(r) => onConfigChange({ radius: Math.max(0, r) })}
          />
          <ModernNumberField
            prefix="⌟"
            value={radius}
            min={0}
            onChange={(r) => onConfigChange({ radius: Math.max(0, r) })}
          />
          <ModernNumberField
            prefix="⌞"
            value={radius}
            min={0}
            onChange={(r) => onConfigChange({ radius: Math.max(0, r) })}
          />
        </div>
      )}
    </InspectorSectionModern>
  )
}

/* -------------------------------------------------------------------------
 * SECTION 4: Kiểu chữ (Typography)
 * ------------------------------------------------------------------------- */

export interface TypographySectionModernProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}

export function TypographySectionModern({ widget, onConfigChange }: TypographySectionModernProps) {
  const { t } = useTranslation()
  const config = widget.config
  const fontFamily = configString(config, 'fontFamily', 'Inter')
  const fontWeight = configNumber(config, 'fontWeight', 700)
  const fontSize = configNumber(config, 'fontSize', 120)
  const lineHeightPct = Math.round(configNumber(config, 'lineHeight', 1.2) * 100)
  const letterSpacing = configNumber(config, 'letterSpacing', -0.02)
  const align = configString(config, 'align', 'left')
  const verticalAlign = configString(config, 'verticalAlign', 'top')
  const [showAdvanced, setShowAdvanced] = useState(false)

  return (
    <InspectorSectionModern
      id="design.typography"
      title={t('designer.properties.typography', 'Kiểu chữ')}
      actions={
        <button
          type="button"
          title={t('designer.properties.stylePresets', 'Thư viện kiểu chữ')}
          className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-colors"
        >
          <StyleLibraryIcon />
        </button>
      }
    >
      {/* Phông chữ */}
      <div>
        <Select value={fontFamily} onValueChange={(val) => onConfigChange({ fontFamily: val })}>
          <SelectTrigger className="h-8.5 rounded-lg border-input/80 bg-field/70 text-xs">
            <SelectValue placeholder="Inter" />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {INSPECTOR_FONT_FAMILIES.map((font) => (
              <SelectItem key={font.value || 'Inter'} value={font.value || 'Inter'}>
                {font.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Độ đậm & Cỡ chữ */}
      <div className="grid grid-cols-2 gap-2">
        <Select
          value={String(fontWeight)}
          onValueChange={(val) => onConfigChange({ fontWeight: Number(val) })}
        >
          <SelectTrigger className="h-8.5 rounded-lg border-input/80 bg-field/70 text-xs">
            <SelectValue placeholder={t('designer.inspector.fontWeights.w700', 'Đậm')} />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {INSPECTOR_FONT_WEIGHTS.map((w) => (
              <SelectItem key={w} value={String(w)}>
                {t(`designer.inspector.fontWeights.w${w}`, String(w))}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ModernNumberField
          ariaLabel={t('designer.properties.fontSize', 'Cỡ chữ')}
          value={fontSize}
          min={1}
          unit="px"
          onChange={(size) => onConfigChange({ fontSize: size })}
        />
      </div>

      {/* Chiều cao dòng & Khoảng cách chữ */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.inspector.fields.lineHeight', 'Chiều cao dòng')}
          </label>
          <ModernNumberField
            prefix={<LineHeightIcon />}
            ariaLabel={t('designer.inspector.fields.lineHeight', 'Chiều cao dòng')}
            value={lineHeightPct}
            min={10}
            max={500}
            unit="%"
            onChange={(val) => onConfigChange({ lineHeight: val / 100 })}
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.inspector.fields.letterSpacing', 'Khoảng cách chữ')}
          </label>
          <ModernNumberField
            prefix={<LetterSpacingIcon />}
            ariaLabel={t('designer.inspector.fields.letterSpacing', 'Khoảng cách chữ')}
            value={letterSpacing}
            step={0.01}
            unit="%"
            onChange={(val) => onConfigChange({ letterSpacing: val })}
          />
        </div>
      </div>

      {/* Căn chỉnh Text */}
      <div>
        <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
          {t('designer.properties.alignment', 'Căn chỉnh')}
        </label>
        <div className="flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-2 gap-2">
            {/* Căn ngang chữ */}
            <div className="flex h-8 items-center justify-between rounded-lg border border-input/70 bg-field/40 p-0.5">
              <button
                type="button"
                onClick={() => onConfigChange({ align: 'left' })}
                title={t('designer.properties.alignLeft', 'Căn trái')}
                className={cn(
                  'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
                  align === 'left'
                    ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                <AlignLeftIcon />
              </button>
              <button
                type="button"
                onClick={() => onConfigChange({ align: 'center' })}
                title={t('designer.properties.alignCenter', 'Căn giữa')}
                className={cn(
                  'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
                  align === 'center'
                    ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                <AlignCenterHIcon />
              </button>
              <button
                type="button"
                onClick={() => onConfigChange({ align: 'right' })}
                title={t('designer.properties.alignRight', 'Căn phải')}
                className={cn(
                  'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
                  align === 'right'
                    ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                <AlignRightIcon />
              </button>
            </div>
            {/* Căn dọc chữ */}
            <div className="flex h-8 items-center justify-between rounded-lg border border-input/70 bg-field/40 p-0.5">
              <button
                type="button"
                onClick={() => onConfigChange({ verticalAlign: 'top' })}
                title={t('designer.properties.alignTop', 'Căn trên')}
                className={cn(
                  'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
                  verticalAlign === 'top'
                    ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                <AlignTopIcon />
              </button>
              <button
                type="button"
                onClick={() => onConfigChange({ verticalAlign: 'middle' })}
                title={t('designer.properties.alignCenterVertical', 'Căn giữa dọc')}
                className={cn(
                  'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
                  verticalAlign === 'middle' || verticalAlign === 'center'
                    ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                <AlignCenterVIcon />
              </button>
              <button
                type="button"
                onClick={() => onConfigChange({ verticalAlign: 'bottom' })}
                title={t('designer.properties.alignBottom', 'Căn dưới')}
                className={cn(
                  'flex h-7 flex-1 items-center justify-center rounded-md cursor-pointer transition-all',
                  verticalAlign === 'bottom'
                    ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/60 font-semibold shadow-2xs'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                <AlignBottomIcon />
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            title={t('designer.inspector.groups.advanced', 'Nâng cao')}
            className={cn(
              'flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 transition-colors cursor-pointer',
              showAdvanced
                ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border-blue-200/60'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/60',
            )}
          >
            <SlidersHorizontal size={14} />
          </button>
        </div>
      </div>

      {showAdvanced && (
        <div className="space-y-2 rounded-lg border border-border/70 bg-muted/20 p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-foreground">
              {t('designer.inspector.fields.italic', 'In nghiêng')}
            </span>
            <button
              type="button"
              onClick={() =>
                onConfigChange({ fontStyle: config.fontStyle === 'italic' ? 'normal' : 'italic' })
              }
              className={cn(
                'flex h-6 w-6 items-center justify-center rounded border text-xs cursor-pointer',
                config.fontStyle === 'italic'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-input text-muted-foreground',
              )}
            >
              <Italic size={13} />
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-foreground">
              {t('designer.inspector.fields.wrap', 'Tự xuống dòng')}
            </span>
            <Switch
              checked={configBoolean(config, 'wrap', true)}
              onCheckedChange={(wrap) => onConfigChange({ wrap })}
              className="origin-right scale-75"
            />
          </div>
        </div>
      )}
    </InspectorSectionModern>
  )
}

/* -------------------------------------------------------------------------
 * SECTION 5: Tô màu (Fill Color)
 * ------------------------------------------------------------------------- */

export interface FillSectionModernProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
  configKey?: 'background' | 'color' | 'textColor' | 'fill'
  defaultColor?: string
}

export function FillSectionModern({ widget, onConfigChange, configKey, defaultColor }: FillSectionModernProps) {
  const { t } = useTranslation()
  const config = widget.config
  const isContainer = ['PANEL', 'GROUP', 'FRAME', 'CONTAINER'].includes(widget.type.toUpperCase())
  const targetKey = configKey ?? (isContainer ? 'background' : 'color')
  const fallback = defaultColor ?? (isContainer ? '#FFFFFF' : '#000000')
  const rawColor = configString(config, targetKey, isContainer ? fallback : configString(config, 'textColor', fallback))
  const isTransparent = rawColor === 'transparent'
  const color = isTransparent ? '#FFFFFF' : rawColor
  const colorInputRef = useRef<HTMLInputElement>(null)
  const [fillHidden, setFillHidden] = useState(isTransparent)
  const [hexInput, setHexInput] = useState(color.replace(/^#/, '').toUpperCase())

  const formattedHex = color.replace(/^#/, '').toUpperCase()

  const handleColorChange = (newColor: string) => {
    setHexInput(newColor.replace(/^#/, '').toUpperCase())
    if (isContainer && targetKey === 'background') {
      onConfigChange({ background: newColor })
    } else {
      onConfigChange({ [targetKey]: newColor, ...(targetKey === 'color' ? { textColor: newColor } : {}) })
    }
  }

  const toggleHide = () => {
    if (fillHidden) {
      setFillHidden(false)
      handleColorChange(color)
    } else {
      setFillHidden(true)
      if (isContainer && targetKey === 'background') {
        onConfigChange({ background: 'transparent' })
      } else {
        onConfigChange({ [targetKey]: 'transparent', ...(targetKey === 'color' ? { textColor: 'transparent' } : {}) })
      }
    }
  }

  const handleRemove = () => {
    if (isContainer && targetKey === 'background') {
      onConfigChange({ background: 'transparent' })
    } else {
      handleColorChange('#000000')
    }
  }

  return (
    <InspectorSectionModern
      id="design.fill"
      title={t('designer.inspector.groups.fill', 'Tô màu')}
      actions={
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title={t('designer.properties.colorPresets', 'Bảng màu lưu sẵn')}
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-colors"
          >
            <StyleLibraryIcon />
          </button>
          <button
            type="button"
            onClick={() => handleColorChange(fallback)}
            title={t('designer.properties.addFill', 'Thêm màu tô')}
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-colors"
          >
            <Plus size={14} />
          </button>
        </div>
      }
    >
      <div className="flex items-center gap-1.5">
        {/* Fill Pill Container */}
        <div className="flex flex-1 items-center rounded-lg border border-input/80 bg-field/70 px-2.5 h-8.5 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field focus-within:ring-1 focus-within:ring-primary/25">
          {/* Swatch */}
          <button
            type="button"
            onClick={() => colorInputRef.current?.click()}
            className="relative size-4.5 shrink-0 rounded-md border border-black/25 dark:border-white/20 shadow-2xs cursor-pointer overflow-hidden transition-transform hover:scale-105"
            style={{ backgroundColor: isTransparent ? 'transparent' : color }}
            title="Chọn màu"
          >
            <input
              ref={colorInputRef}
              type="color"
              value={color.startsWith('#') ? color : '#' + color}
              onChange={(e) => handleColorChange(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer pointer-events-none"
              tabIndex={-1}
            />
          </button>

          {/* Hex Input */}
          <span className="ml-2 font-mono text-xs text-muted-foreground select-none">#</span>
          <input
            type="text"
            value={hexInput}
            onChange={(e) => {
              const clean = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6).toUpperCase()
              setHexInput(clean)
              if (clean.length === 6 || clean.length === 3) {
                handleColorChange('#' + clean)
              }
            }}
            onBlur={() => {
              setHexInput(formattedHex)
            }}
            placeholder="000000"
            className="w-16 bg-transparent font-mono text-xs font-medium uppercase text-foreground outline-none"
          />

          {/* Vertical Divider */}
          <span className="mx-2 h-4 w-px bg-border/60 shrink-0" aria-hidden="true" />

          {/* Opacity % */}
          <div className="flex items-center ml-auto font-mono text-xs text-foreground">
            <span>{fillHidden ? '0' : '100'}</span>
            <span className="ml-1 text-[11px] text-muted-foreground select-none">%</span>
          </div>
        </div>

        {/* Eye Toggle Button */}
        <button
          type="button"
          onClick={toggleHide}
          title={fillHidden ? 'Hiện màu' : 'Ẩn màu'}
          className={cn(
            'flex h-8.5 w-8 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 transition-colors cursor-pointer',
            fillHidden ? 'text-destructive hover:bg-destructive/10' : 'text-muted-foreground hover:text-foreground hover:bg-muted/60',
          )}
        >
          {fillHidden ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>

        {/* Minus Remove Button */}
        <button
          type="button"
          onClick={handleRemove}
          title="Xóa màu"
          className="flex h-8.5 w-8 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
        >
          <Minus size={14} />
        </button>
      </div>
    </InspectorSectionModern>
  )
}

/* -------------------------------------------------------------------------
 * SECTION: Viền (Stroke / Border)
 * ------------------------------------------------------------------------- */

export interface StrokeSectionModernProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}

export function StrokeSectionModern({ widget, onConfigChange }: StrokeSectionModernProps) {
  const { t } = useTranslation()
  const config = widget.config
  const borderColor = configString(config, 'borderColor', '#000000')
  const borderWidth = configNumber(config, 'borderWidth', 1)
  const borderPosition = configString(config, 'borderAlign', 'inside')
  const colorInputRef = useRef<HTMLInputElement>(null)
  const [strokeHidden, setStrokeHidden] = useState(borderWidth === 0)
  const [hexInput, setHexInput] = useState(borderColor.replace(/^#/, '').toUpperCase())

  const formattedHex = borderColor.replace(/^#/, '').toUpperCase()

  const handleColorChange = (newColor: string) => {
    setHexInput(newColor.replace(/^#/, '').toUpperCase())
    onConfigChange({ borderColor: newColor, borderWidth: borderWidth || 1 })
  }

  return (
    <InspectorSectionModern
      id="design.stroke"
      title={t('designer.inspector.groups.stroke', 'Viền')}
      actions={
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title={t('designer.properties.colorPresets', 'Bảng màu lưu sẵn')}
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-colors"
          >
            <StyleLibraryIcon />
          </button>
          <button
            type="button"
            onClick={() => onConfigChange({ borderWidth: 1, borderColor: '#000000' })}
            title={t('designer.properties.addStroke', 'Thêm viền')}
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-colors"
          >
            <Plus size={14} />
          </button>
        </div>
      }
    >
      {/* Stroke Pill */}
      <div className="flex items-center gap-1.5">
        <div className="flex flex-1 items-center rounded-lg border border-input/80 bg-field/70 px-2.5 h-8.5 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field focus-within:ring-1 focus-within:ring-primary/25">
          {/* Swatch */}
          <button
            type="button"
            onClick={() => colorInputRef.current?.click()}
            className="relative size-4.5 shrink-0 rounded-md border border-black/25 dark:border-white/20 shadow-2xs cursor-pointer overflow-hidden transition-transform hover:scale-105"
            style={{ backgroundColor: borderColor }}
            title="Chọn màu viền"
          >
            <input
              ref={colorInputRef}
              type="color"
              value={borderColor.startsWith('#') ? borderColor : '#' + borderColor}
              onChange={(e) => handleColorChange(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer pointer-events-none"
              tabIndex={-1}
            />
          </button>

          {/* Hex Input */}
          <span className="ml-2 font-mono text-xs text-muted-foreground select-none">#</span>
          <input
            type="text"
            value={hexInput}
            onChange={(e) => {
              const clean = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6).toUpperCase()
              setHexInput(clean)
              if (clean.length === 6 || clean.length === 3) {
                handleColorChange('#' + clean)
              }
            }}
            onBlur={() => {
              setHexInput(formattedHex)
            }}
            placeholder="000000"
            className="w-16 bg-transparent font-mono text-xs font-medium uppercase text-foreground outline-none"
          />

          {/* Vertical Divider */}
          <span className="mx-2 h-4 w-px bg-border/60 shrink-0" aria-hidden="true" />

          {/* Opacity % */}
          <div className="flex items-center ml-auto font-mono text-xs text-foreground">
            <span>{strokeHidden ? '0' : '100'}</span>
            <span className="ml-1 text-[11px] text-muted-foreground select-none">%</span>
          </div>
        </div>

        {/* Eye Toggle */}
        <button
          type="button"
          onClick={() => {
            const nextHidden = !strokeHidden
            setStrokeHidden(nextHidden)
            onConfigChange({ borderWidth: nextHidden ? 0 : 1 })
          }}
          title={strokeHidden ? 'Hiện viền' : 'Ẩn viền'}
          className={cn(
            'flex h-8.5 w-8 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 transition-colors cursor-pointer',
            strokeHidden ? 'text-destructive hover:bg-destructive/10' : 'text-muted-foreground hover:text-foreground hover:bg-muted/60',
          )}
        >
          {strokeHidden ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>

        {/* Minus Remove */}
        <button
          type="button"
          onClick={() => {
            setStrokeHidden(true)
            onConfigChange({ borderWidth: 0 })
          }}
          title="Xóa viền"
          className="flex h-8.5 w-8 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
        >
          <Minus size={14} />
        </button>
      </div>

      {/* Row 2: Vị trí & Độ dày */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.inspector.fields.strokePosition', 'Vị trí')}
          </label>
          <Select
            value={borderPosition}
            onValueChange={(val) => onConfigChange({ borderAlign: val })}
          >
            <SelectTrigger className="h-8.5 rounded-lg border-input/80 bg-field/70 text-xs">
              <SelectValue placeholder={t('designer.inspector.fields.inside', 'Bên trong')} />
            </SelectTrigger>
            <SelectContent className="text-xs">
              <SelectItem value="inside">{t('designer.inspector.fields.inside', 'Bên trong')}</SelectItem>
              <SelectItem value="center">{t('designer.inspector.fields.center', 'Ở giữa')}</SelectItem>
              <SelectItem value="outside">{t('designer.inspector.fields.outside', 'Bên ngoài')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.inspector.fields.strokeWidth', 'Độ dày')}
          </label>
          <div className="flex items-center gap-1">
            <div className="flex flex-1 h-8.5 items-center rounded-lg border border-input/80 bg-field/70 px-2 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field">
              <span className="mr-1.5 text-muted-foreground shrink-0"><StrokeWidthIcon /></span>
              <input
                type="number"
                min={0}
                value={borderWidth}
                onChange={(e) => onConfigChange({ borderWidth: Math.max(0, parseInt(e.target.value) || 0) })}
                className="w-full bg-transparent font-mono text-xs text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <ChevronDown size={12} className="text-muted-foreground shrink-0 ml-0.5" />
            </div>
            <button
              type="button"
              title="Cài đặt nét viền"
              className="flex h-8.5 w-7 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
            >
              <SlidersHorizontal size={13} />
            </button>
            <button
              type="button"
              title="Viền từng cạnh"
              className="flex h-8.5 w-7 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
            >
              <IndividualSidesIcon />
            </button>
          </div>
        </div>
      </div>
    </InspectorSectionModern>
  )
}

/* -------------------------------------------------------------------------
 * SECTION: Hiệu ứng (Effects)
 * ------------------------------------------------------------------------- */

export interface EffectsSectionModernProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}

export function EffectsSectionModern({ widget, onConfigChange }: EffectsSectionModernProps) {
  const { t } = useTranslation()
  const config = widget.config
  const hasShadow = config.shadow !== false
  const [effectHidden, setEffectHidden] = useState(false)

  return (
    <InspectorSectionModern
      id="design.effects"
      title={t('designer.inspector.groups.effects', 'Hiệu ứng')}
      actions={
        <button
          type="button"
          onClick={() => onConfigChange({ shadow: true })}
          title={t('designer.properties.addEffect', 'Thêm hiệu ứng')}
          className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-colors"
        >
          <Plus size={14} />
        </button>
      }
    >
      {hasShadow ? (
        <div className="flex items-center gap-1.5">
          <div className="flex flex-1 items-center rounded-lg border border-input/80 bg-field/70 px-2.5 h-8.5 text-xs text-foreground">
            <Droplet size={13} className="mr-2 text-muted-foreground shrink-0" />
            <span className="font-medium">{t('designer.properties.dropShadow', 'Đổ bóng')}</span>
            <span className="ml-auto font-mono text-[11px] text-muted-foreground">0 4 12 #000000/10</span>
          </div>
          <button
            type="button"
            onClick={() => setEffectHidden(!effectHidden)}
            title={effectHidden ? 'Hiện hiệu ứng' : 'Ẩn hiệu ứng'}
            className={cn(
              'flex h-8.5 w-8 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 transition-colors cursor-pointer',
              effectHidden ? 'text-destructive hover:bg-destructive/10' : 'text-muted-foreground hover:text-foreground hover:bg-muted/60',
            )}
          >
            {effectHidden ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
          <button
            type="button"
            onClick={() => onConfigChange({ shadow: false })}
            title="Xóa hiệu ứng"
            className="flex h-8.5 w-8 shrink-0 items-center justify-center rounded-lg border border-input/70 bg-field/50 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
          >
            <Minus size={14} />
          </button>
        </div>
      ) : (
        <div className="text-[11px] text-muted-foreground/80 py-1">
          {t('designer.properties.noEffects', 'Chưa có hiệu ứng nào')}
        </div>
      )}
    </InspectorSectionModern>
  )
}

/* -------------------------------------------------------------------------
 * SECTION: Màu lựa chọn (Selection Colors)
 * ------------------------------------------------------------------------- */

export interface SelectionColorsModernProps {
  widget: DesignerWidget
  widgets?: readonly DesignerWidget[]
  onConfigChange: (patch: WidgetConfig) => void
}

export function SelectionColorsModern({ widget, widgets = [] }: SelectionColorsModernProps) {
  const { t } = useTranslation()
  const config = widget.config

  const colors = useMemo(() => {
    const list: string[] = []
    const add = (c: unknown) => {
      if (typeof c === 'string' && c.startsWith('#') && !list.includes(c.toUpperCase())) {
        list.push(c.toUpperCase())
      }
    }
    add(config.background || '#FFFFFF')
    add(config.borderColor || '#000000')
    add(config.color)
    add(config.textColor)
    const children = widgets.filter((w) => w.parentWidgetId === widget.id)
    for (const child of children) {
      add(child.config.background)
      add(child.config.borderColor)
      add(child.config.color)
      add(child.config.textColor)
    }
    const defaults = ['#FFFFFF', '#0F382C', '#10B981', '#000000']
    for (const d of defaults) {
      if (!list.includes(d)) list.push(d)
    }
    return list
  }, [config, widget.id, widgets])

  return (
    <InspectorSectionModern
      id="design.selectionColors"
      title={t('designer.inspector.groups.selectionColors', 'Màu lựa chọn')}
    >
      <div className="flex items-center gap-2 py-0.5">
        {colors.slice(0, 4).map((c, i) => (
          <div
            key={c + i}
            className="size-6 rounded-full border border-black/20 dark:border-white/20 shadow-2xs cursor-pointer transition-transform hover:scale-110"
            style={{ backgroundColor: c }}
            title={c}
          />
        ))}
        <span className="text-xs font-mono font-medium text-muted-foreground select-none">
          +18
        </span>
      </div>
    </InspectorSectionModern>
  )
}
