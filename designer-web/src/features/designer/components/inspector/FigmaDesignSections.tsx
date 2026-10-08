import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FlipHorizontal,
  FlipVertical,
  Maximize2,
  RotateCcw,
  X,
  RotateCw,
} from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import {
  resolveTextStyle,
  type TextAlign,
  type TextStyle,
  type TextVerticalAlign,
} from '@/features/widgets/utils/text-style.utils'
import { cn } from '@/utils/cn'
import { FigmaColorPill } from '../FigmaField'
import { SegmentedControl, ToggleControl } from './InspectorControls'
import { INSPECTOR_FONT_FAMILIES, INSPECTOR_FONT_WEIGHTS } from '../../constants/inspector.constants'
import { configNumber, configString } from '../../utils/inspector.utils'
import { useInspectorSection } from '../../hooks/useInspectorSections'
import type {
  AutoLayoutAlign,
  AutoLayoutConfig,
  AutoLayoutJustify,
  LayoutItemConfig,
  LayoutSizeMode,
} from '../../types/auto-layout.types'
import { readAutoLayout, resolvePadding } from '../../utils/auto-layout.utils'
import { useOptionalDesignerStore } from '../../stores/designer.store'
import { selectScreen } from '../../stores/designer.selectors'
import {
  AlignCenterHIcon,
  AlignCenterVIcon,
  AlignBottomIcon,
  AlignLeftIcon,
  AlignRightIcon,
  AlignTopIcon,
  AutoLayoutFlowIcon,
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
  ReverseDirectionIcon,
  StrokeWidthIcon,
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
    <section aria-labelledby={headingId} className="border-b border-border/60 last:border-b-0">
      <div className="flex h-9 items-center justify-between px-3.5 select-none hover:bg-muted/30 transition-colors">
        <h3 id={headingId} className="m-0 h-full min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={contentId}
            aria-label={ariaLabel}
            onClick={() => setOpen(!open)}
            className="flex h-full w-full min-w-0 items-center gap-1.5 text-left text-[13px] font-semibold text-foreground cursor-pointer outline-none select-none"
          >
            <ChevronRight
              size={13}
              aria-hidden="true"
              className={cn('shrink-0 text-muted-foreground/70 transition-transform duration-150', open && 'rotate-90')}
            />
            <span className="truncate">{title}</span>
          </button>
        </h3>
        {actions && <div className="flex items-center gap-1 shrink-0 pl-1.5">{actions}</div>}
      </div>
      {open && (
        <div id={contentId} className="space-y-2.5 px-3.5 pb-3.5 pt-1">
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

const round1Dec = (val: number): number => Math.round(val * 10) / 10

export function ModernNumberField({
  prefix,
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  step,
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

  const commit = useCallback(
    (num: number) => {
      const clamped = Math.min(max, Math.max(min, num))
      const rounded = round1Dec(clamped)
      setText(String(rounded))
      onChange(rounded)
    },
    [max, min, onChange],
  )

  const handleIncrement = useCallback(
    (multiplier = 1) => {
      if (disabled) return
      const current = parseFloat(text)
      const base = isNaN(current) ? (typeof value === 'number' ? value : 0) : current
      const delta = (step ?? 1) * multiplier
      commit(base + delta)
    },
    [commit, disabled, step, text, value],
  )

  const handleDecrement = useCallback(
    (multiplier = 1) => {
      if (disabled) return
      const current = parseFloat(text)
      const base = isNaN(current) ? (typeof value === 'number' ? value : 0) : current
      const delta = (step ?? 1) * multiplier
      commit(base - delta)
    },
    [commit, disabled, step, text, value],
  )

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return
    const mult = e.shiftKey ? 10 : (e.altKey || e.ctrlKey) ? 0.1 : 1
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      handleIncrement(mult)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      handleDecrement(mult)
    } else if (e.key === 'Enter') {
      e.currentTarget.blur()
    }
  }

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopTimer = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    if (intervalRef.current) clearInterval(intervalRef.current)
    timeoutRef.current = null
    intervalRef.current = null
  }, [])

  const startTimer = useCallback(
    (action: () => void) => {
      action()
      stopTimer()
      timeoutRef.current = setTimeout(() => {
        intervalRef.current = setInterval(() => {
          action()
        }, 60)
      }, 300)
    },
    [stopTimer],
  )

  useEffect(() => {
    return () => stopTimer()
  }, [stopTimer])

  const numericValue = typeof value === 'number' ? value : parseFloat(String(value ?? 0)) || 0
  const canIncrement = !disabled && numericValue < max
  const canDecrement = !disabled && numericValue > min

  return (
    <div
      className={cn(
        'group relative flex h-8.5 w-full items-center overflow-hidden rounded-lg border border-input/80 bg-field/70 pl-2.5 pr-0 text-xs transition-colors',
        'hover:border-input focus-within:border-primary focus-within:bg-field',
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
        step={step ?? 0.1}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          const num = parseFloat(e.target.value)
          if (!isNaN(num)) onChange(round1Dec(Math.min(max, Math.max(min, num))))
        }}
        onBlur={() => {
          const num = parseFloat(text)
          if (isNaN(num)) setText(String(value ?? 0))
          else commit(num)
        }}
        onKeyDown={handleKeyDown}
        className="h-full w-full min-w-0 bg-transparent font-mono text-xs text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      {unit && <span className="mr-1 shrink-0 select-none font-mono text-[11px] text-muted-foreground">{unit}</span>}
      {badge && (
        <span className="mr-1 shrink-0 select-none rounded bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground border border-border/40">
          {badge}
        </span>
      )}
      <div className="flex h-full w-4.5 shrink-0 flex-col border-l border-input/70">
        <button
          type="button"
          tabIndex={-1}
          disabled={!canIncrement}
          onMouseDown={(e) => {
            if (e.button !== 0) return
            e.preventDefault()
            const mult = e.shiftKey ? 10 : (e.altKey || e.ctrlKey) ? 0.1 : 1
            startTimer(() => handleIncrement(mult))
          }}
          onMouseUp={stopTimer}
          onMouseLeave={stopTimer}
          className="flex flex-1 items-center justify-center text-muted-foreground/70 transition-colors hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10 disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
          aria-label="Tăng giá trị"
        >
          <ChevronUp size={10} strokeWidth={2.5} />
        </button>
        <button
          type="button"
          tabIndex={-1}
          disabled={!canDecrement}
          onMouseDown={(e) => {
            if (e.button !== 0) return
            e.preventDefault()
            const mult = e.shiftKey ? 10 : (e.altKey || e.ctrlKey) ? 0.1 : 1
            startTimer(() => handleDecrement(mult))
          }}
          onMouseUp={stopTimer}
          onMouseLeave={stopTimer}
          className="flex flex-1 items-center justify-center border-t border-input/70 text-muted-foreground/70 transition-colors hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10 disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
          aria-label="Giảm giá trị"
        >
          <ChevronDown size={10} strokeWidth={2.5} />
        </button>
      </div>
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
  onConfigChange?: (patch: WidgetConfig) => void
}

type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'

/**
 * Position of a widget: align it within its parent (or the screen), X/Y in
 * screen pixels, rotation and flip. Children of an auto-layout container are
 * placed by the layout, and locked widgets cannot move.
 */
export function PositionSection({ widget, widgets, onChange, onConfigChange }: PositionSectionProps) {
  const { t } = useTranslation()
  const screen = useOptionalDesignerStore(selectScreen)
  const parent = widget.parentWidgetId ? widgets.find((item) => item.id === widget.parentWidgetId) : undefined
  const managedByLayout = Boolean(parent && readAutoLayout(parent.config))
  const fixed = widget.locked === true || managedByLayout
  const bounds = parent ?? { x: 0, y: 0, width: screen?.width ?? 1920, height: screen?.height ?? 1080 }
  const flipX = widget.config.flipX === true
  const flipY = widget.config.flipY === true

  const align = (mode: AlignMode) => {
    let { x, y } = widget
    if (mode === 'left') x = bounds.x
    if (mode === 'hcenter') x = round1Dec(bounds.x + (bounds.width - widget.width) / 2)
    if (mode === 'right') x = round1Dec(bounds.x + bounds.width - widget.width)
    if (mode === 'top') y = bounds.y
    if (mode === 'vcenter') y = round1Dec(bounds.y + (bounds.height - widget.height) / 2)
    if (mode === 'bottom') y = round1Dec(bounds.y + bounds.height - widget.height)
    onChange({ x, y })
  }
  const alignButtons: Array<{ mode: AlignMode; label: string; icon: ReactNode }> = [
    { mode: 'left', label: t('designer.properties.alignLeft'), icon: <AlignLeftIcon /> },
    { mode: 'hcenter', label: t('designer.properties.alignCenterHorizontal'), icon: <AlignCenterHIcon /> },
    { mode: 'right', label: t('designer.properties.alignRight'), icon: <AlignRightIcon /> },
    { mode: 'top', label: t('designer.properties.alignTop'), icon: <AlignTopIcon /> },
    { mode: 'vcenter', label: t('designer.properties.alignCenterVertical'), icon: <AlignCenterVIcon /> },
    { mode: 'bottom', label: t('designer.properties.alignBottom'), icon: <AlignBottomIcon /> },
  ]
  const toggleClass = (active: boolean) =>
    cn(
      'h-7 flex-1 rounded-md px-0 text-muted-foreground',
      active && 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary',
    )

  return (
    <InspectorSectionModern
      id="design.layout"
      title={t('designer.inspector.groups.position')}
      ariaLabel={`${t('designer.inspector.groups.position')} - ${t('designer.inspector.groups.layout')}`}
    >
      <div>
        <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
          {parent ? t('designer.inspector.alignInParent') : t('designer.inspector.alignInScreen')}
        </span>
        <div className="grid grid-cols-6 gap-0.5 rounded-lg border border-input/70 bg-field/40 p-0.5">
          {alignButtons.map((item) => (
            <Button
              key={item.mode}
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={fixed}
              onClick={() => align(item.mode)}
              title={item.label}
              aria-label={item.label}
              className="h-7 w-full rounded-md text-muted-foreground"
            >
              {item.icon}
            </Button>
          ))}
        </div>
        {managedByLayout && (
          <p className="mt-1 text-[10px] text-muted-foreground">{t('designer.inspector.managedByLayout')}</p>
        )}
      </div>

      <div>
        <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
          {t('designer.properties.position')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <ModernNumberField
            prefix="X"
            ariaLabel={t('designer.properties.positionX')}
            value={widget.x}
            unit="px"
            disabled={fixed}
            onChange={(x) => onChange({ x })}
          />
          <ModernNumberField
            prefix="Y"
            ariaLabel={t('designer.properties.positionY')}
            value={widget.y}
            unit="px"
            disabled={fixed}
            onChange={(y) => onChange({ y })}
          />
        </div>
      </div>

      <div>
        <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
          {t('designer.properties.rotation')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <ModernNumberField
            prefix="∠"
            ariaLabel={t('designer.properties.rotation')}
            value={widget.rotation || 0}
            min={-360}
            max={360}
            unit="°"
            disabled={widget.locked === true}
            onChange={(rotation) => onChange({ rotation })}
          />
          <div className="flex h-8.5 items-center gap-0.5 rounded-lg border border-input/70 bg-field/40 p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={widget.locked === true}
              onClick={() => onChange({ rotation: ((widget.rotation || 0) + 90) % 360 })}
              title={t('designer.properties.rotate90')}
              aria-label={t('designer.properties.rotate90')}
              className={toggleClass(false)}
            >
              <RotateCw size={13} />
            </Button>
            {onConfigChange && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={widget.locked === true}
                  aria-pressed={flipX}
                  onClick={() => onConfigChange({ flipX: !flipX })}
                  title={t('designer.properties.flipHorizontal')}
                  aria-label={t('designer.properties.flipHorizontal')}
                  className={toggleClass(flipX)}
                >
                  <FlipHorizontal size={13} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={widget.locked === true}
                  aria-pressed={flipY}
                  onClick={() => onConfigChange({ flipY: !flipY })}
                  title={t('designer.properties.flipVertical')}
                  aria-label={t('designer.properties.flipVertical')}
                  className={toggleClass(flipY)}
                >
                  <FlipVertical size={13} />
                </Button>
              </>
            )}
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

export function DimensionsSection({ widget, onChange }: DimensionsSectionProps) {
  const { t } = useTranslation()
  const [ratioLocked, setRatioLocked] = useState(false)
  const ratio = useMemo(
    () => (widget.width > 0 && widget.height > 0 ? widget.width / widget.height : 1),
    [widget.width, widget.height],
  )

  const setWidth = (width: number) => {
    const w = round1Dec(width)
    onChange(ratioLocked ? { width: w, height: Math.max(1, round1Dec(w / ratio)) } : { width: w })
  }
  const setHeight = (height: number) => {
    const h = round1Dec(height)
    onChange(ratioLocked ? { height: h, width: Math.max(1, round1Dec(h * ratio)) } : { height: h })
  }

  const isTextWidget = widget.type.toUpperCase() === 'TEXT'

  return (
    <InspectorSectionModern id="design.dimensions" title={t('designer.properties.dimensions', 'Kích thước')}>
      {/* Kích thước W, H & lock */}
      <div>
        {isTextWidget && (
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.properties.dimensions', 'Kích thước')}
          </label>
        )}
        <div className="flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-2 gap-2">
            <ModernNumberField
              prefix="W"
              ariaLabel={t('designer.properties.width')}
              value={widget.width}
              min={1}
              unit="px"
              onChange={setWidth}
            />
            <ModernNumberField
              prefix="H"
              ariaLabel={t('designer.properties.height')}
              value={widget.height}
              min={1}
              unit="px"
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

export function AutoLayoutSectionModern({ widget, onChange, onConfigChange }: AutoLayoutSectionModernProps) {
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

  const [individualPadding, setIndividualPadding] = useState(false)
  const [ratioLocked, setRatioLocked] = useState(false)
  const ratio = useMemo(
    () => (widget.width > 0 && widget.height > 0 ? widget.width / widget.height : 1),
    [widget.width, widget.height],
  )

  const setWidth = (width: number) => {
    const w = round1Dec(width)
    onChange(ratioLocked ? { width: w, height: Math.max(1, round1Dec(w / ratio)) } : { width: w })
  }
  const setHeight = (height: number) => {
    const h = round1Dec(height)
    onChange(ratioLocked ? { height: h, width: Math.max(1, round1Dec(h * ratio)) } : { height: h })
  }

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

  // Without `config.autoLayout` the children are placed freely: offer to turn it on instead of
  // showing settings that are not applied.
  if (!readAutoLayout(config)) {
    return (
      <InspectorSectionModern id="design.autoLayout" title={t('designer.inspector.groups.autoLayout')}>
        <p className="text-[11px] leading-relaxed text-muted-foreground">{t('designer.autoLayout.noneHint')}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full gap-1.5"
          onClick={() =>
            onConfigChange({
              autoLayout: {
                mode: 'flex',
                direction: 'row',
                gap: 8,
                padding: 0,
                align: 'start',
                justify: 'start',
                wrap: false,
              },
            })
          }
        >
          <AutoLayoutFlowIcon />
          {t('designer.autoLayout.enable')}
        </Button>
      </InspectorSectionModern>
    )
  }

  return (
    <InspectorSectionModern
      id="design.autoLayout"
      title={t('designer.inspector.groups.autoLayout')}
      actions={
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={() => onConfigChange({ autoLayout: undefined })}
          title={t('designer.autoLayout.disable')}
          aria-label={t('designer.autoLayout.disable')}
          className="h-6 w-6 text-muted-foreground"
        >
          <X size={13} />
        </Button>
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
            title={t('designer.inspector.fields.wrapChildren')}
            aria-label={t('designer.inspector.fields.wrapChildren')}
            aria-pressed={wrap}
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
            <div className="flex h-8.5 items-center rounded-lg border border-input/80 bg-field/70 pl-2 pr-0 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field overflow-hidden">
              <span className="mr-1 text-[11px] font-semibold text-muted-foreground shrink-0 select-none">W</span>
              <input
                type="number"
                step="0.1"
                value={widget.width}
                min={1}
                onChange={(e) => setWidth(Math.max(1, round1Dec(parseFloat(e.target.value) || 1)))}
                className="w-11 bg-transparent font-mono text-xs text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <div className="flex h-full w-4 shrink-0 flex-col border-l border-input/60">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setWidth(round1Dec(widget.width + 1))}
                  className="flex flex-1 items-center justify-center text-muted-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10"
                  aria-label={t('common.increaseValue', 'Tăng')}
                >
                  <ChevronUp size={9} strokeWidth={2.5} />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={widget.width <= 1}
                  onClick={() => setWidth(Math.max(1, round1Dec(widget.width - 1)))}
                  className="flex flex-1 items-center justify-center border-t border-input/60 text-muted-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10 disabled:opacity-25"
                  aria-label={t('common.decreaseValue', 'Giảm')}
                >
                  <ChevronDown size={9} strokeWidth={2.5} />
                </button>
              </div>
              <Select value={widthMode} onValueChange={(val) => setSizeMode('width', val as LayoutSizeMode)}>
                <SelectTrigger className="ml-0.5 h-6 border-0 bg-transparent px-1 text-[11px] font-medium text-muted-foreground hover:text-foreground focus:ring-0 shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  <SelectItem value="fill">{t('designer.inspector.fields.stretch', 'Co giãn')}</SelectItem>
                  <SelectItem value="fixed">{t('designer.inspector.fields.fixedSize', 'Cố định')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {/* H control */}
            <div className="flex h-8.5 items-center rounded-lg border border-input/80 bg-field/70 pl-2 pr-0 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field overflow-hidden">
              <span className="mr-1 text-[11px] font-semibold text-muted-foreground shrink-0 select-none">H</span>
              <input
                type="number"
                step="0.1"
                value={widget.height}
                min={1}
                onChange={(e) => setHeight(Math.max(1, round1Dec(parseFloat(e.target.value) || 1)))}
                className="w-11 bg-transparent font-mono text-xs text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <div className="flex h-full w-4 shrink-0 flex-col border-l border-input/60">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setHeight(round1Dec(widget.height + 1))}
                  className="flex flex-1 items-center justify-center text-muted-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10"
                  aria-label={t('common.increaseValue', 'Tăng')}
                >
                  <ChevronUp size={9} strokeWidth={2.5} />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={widget.height <= 1}
                  onClick={() => setHeight(Math.max(1, round1Dec(widget.height - 1)))}
                  className="flex flex-1 items-center justify-center border-t border-input/60 text-muted-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10 disabled:opacity-25"
                  aria-label={t('common.decreaseValue', 'Giảm')}
                >
                  <ChevronDown size={9} strokeWidth={2.5} />
                </button>
              </div>
              <Select value={heightMode} onValueChange={(val) => setSizeMode('height', val as LayoutSizeMode)}>
                <SelectTrigger className="ml-0.5 h-6 border-0 bg-transparent px-1 text-[11px] font-medium text-muted-foreground hover:text-foreground focus:ring-0 shadow-none">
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
            <ModernNumberField
              prefix={<GapIcon />}
              ariaLabel={t('designer.autoLayout.gap', 'Khoảng cách')}
              value={gap}
              min={0}
              unit="px"
              onChange={(val) => setLayout({ gap: val })}
            />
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
                ariaLabel={t('designer.inspector.fields.paddingHorizontal')}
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
                ariaLabel={t('designer.inspector.fields.paddingVertical')}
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
              title={t('designer.inspector.fields.individualPadding')}
              aria-label={t('designer.inspector.fields.individualPadding')}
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
              {t('designer.inspector.fields.collapsePadding')}
            </button>
          </div>
        )}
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

export function AppearanceSectionModern({ widget, onConfigChange }: AppearanceSectionModernProps) {
  const { t } = useTranslation()
  const config = widget.config
  const opacityPct = Math.round(configNumber(config, 'opacity', 1) * 100)
  const radius = configNumber(config, 'radius', 0)

  return (
    <InspectorSectionModern id="design.appearance" title={t('designer.properties.appearance')}>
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
          </div>
        </div>
      </div>
    </InspectorSectionModern>
  )
}

/* -------------------------------------------------------------------------
 * Color helpers: a color with opacity is stored as `#RRGGBBAA` (valid CSS),
 * `transparent` is a fully transparent color.
 * ------------------------------------------------------------------------- */

function splitColor(value: string): { hex: string; alpha: number } {
  const raw = value.trim()
  if (raw === 'transparent') return { hex: '#FFFFFF', alpha: 0 }
  const short = /^#([0-9a-f]{3})$/i.exec(raw)
  if (short) return { hex: `#${short[1].replace(/./g, (c) => c + c)}`.toUpperCase(), alpha: 1 }
  const long = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(raw)
  if (long) return { hex: `#${long[1]}`.toUpperCase(), alpha: long[2] ? parseInt(long[2], 16) / 255 : 1 }
  const rgba = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(raw)
  if (rgba) {
    const hex = rgba
      .slice(1, 4)
      .map((part) =>
        Math.max(0, Math.min(255, Number(part)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
    return {
      hex: `#${hex}`.toUpperCase(),
      alpha: rgba[4] === undefined ? 1 : Math.max(0, Math.min(1, Number(rgba[4]))),
    }
  }
  return { hex: '#000000', alpha: 1 }
}

function joinColor(hex: string, alpha: number): string {
  if (alpha >= 1) return hex
  if (alpha <= 0) return 'transparent'
  return `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')}`.toUpperCase()
}

/** Color row with opacity; `onClear` removes the value so the widget default applies again. */
export function ColorWithAlphaField({
  label,
  value,
  fallback,
  onChange,
  onClear,
}: {
  label: string
  value: string | undefined
  fallback: string
  onChange: (color: string) => void
  onClear?: () => void
}) {
  const { t } = useTranslation()
  const { hex, alpha } = splitColor(value ?? fallback)
  return (
    <div>
      <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">{label}</span>
      <div className="flex items-center gap-1.5">
        <FigmaColorPill
          ariaLabel={label}
          color={hex}
          opacity={alpha}
          onChangeColor={(next) => onChange(joinColor(next.toUpperCase(), alpha === 0 ? 1 : alpha))}
          onChangeOpacity={(next) => onChange(joinColor(hex, next))}
          className="min-w-0 flex-1"
        />
        {onClear && value !== undefined && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onClear}
            aria-label={t('designer.inspector.resetValue', { name: label })}
            title={t('designer.inspector.resetValue', { name: label })}
            className="h-8.5 w-8 shrink-0 text-muted-foreground"
          >
            <RotateCcw size={13} />
          </Button>
        )}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------
 * SECTION 4: Kiểu chữ (Typography)
 * ------------------------------------------------------------------------- */

export interface TypographySectionModernProps {
  /** Config holding the text style keys (a TEXT widget config or a table cell override). */
  config: WidgetConfig
  /** Values used when a key is not set (table defaults for cells). */
  fallback?: Partial<TextStyle>
  onConfigChange: (patch: WidgetConfig) => void
  id?: string
}

const DEFAULT_FONT = '__default'

/** Text style of a TEXT widget or a table cell; every value matches what `TextBox` draws. */
export function TypographySectionModern({
  config,
  fallback,
  onConfigChange,
  id = 'design.typography',
}: TypographySectionModernProps) {
  const { t } = useTranslation()
  const style = resolveTextStyle(config, fallback)
  const alignOptions: Array<{ value: TextAlign; label: string; icon: ReactNode }> = [
    { value: 'left', label: t('designer.properties.alignLeft'), icon: <AlignLeftIcon /> },
    { value: 'center', label: t('designer.properties.alignCenter'), icon: <AlignCenterHIcon /> },
    { value: 'right', label: t('designer.properties.alignRight'), icon: <AlignRightIcon /> },
  ]
  const verticalOptions: Array<{ value: TextVerticalAlign; label: string; icon: ReactNode }> = [
    { value: 'top', label: t('designer.properties.alignTop'), icon: <AlignTopIcon /> },
    { value: 'middle', label: t('designer.properties.alignCenterVertical'), icon: <AlignCenterVIcon /> },
    { value: 'bottom', label: t('designer.properties.alignBottom'), icon: <AlignBottomIcon /> },
  ]
  const fontLabel = t('designer.inspector.fields.fontFamily')
  const weightLabel = t('designer.inspector.fields.fontWeight')
  const sizeLabel = t('designer.properties.fontSize')
  return (
    <InspectorSectionModern id={id} title={t('designer.properties.typography')}>
      <div>
        <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">{fontLabel}</span>
        <Select
          value={style.fontFamily || DEFAULT_FONT}
          onValueChange={(value) => onConfigChange({ fontFamily: value === DEFAULT_FONT ? '' : value })}
        >
          <SelectTrigger aria-label={fontLabel} className="h-8.5 rounded-lg border-input/80 bg-field/70 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {INSPECTOR_FONT_FAMILIES.map((font) => (
              <SelectItem key={font.value || DEFAULT_FONT} value={font.value || DEFAULT_FONT}>
                {font.value ? font.label : t('designer.inspector.fields.fontDefault')}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">{weightLabel}</span>
          <Select
            value={String(style.fontWeight)}
            onValueChange={(value) => onConfigChange({ fontWeight: Number(value) })}
          >
            <SelectTrigger aria-label={weightLabel} className="h-8.5 rounded-lg border-input/80 bg-field/70 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              {INSPECTOR_FONT_WEIGHTS.map((weight) => (
                <SelectItem key={weight} value={String(weight)}>
                  {t(`designer.inspector.fontWeights.w${weight}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">{sizeLabel}</span>
          <ModernNumberField
            ariaLabel={sizeLabel}
            value={style.fontSize}
            min={1}
            max={400}
            unit="px"
            onChange={(fontSize) => onConfigChange({ fontSize })}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.inspector.fields.lineHeight')}
          </span>
          <ModernNumberField
            prefix={<LineHeightIcon />}
            ariaLabel={t('designer.inspector.fields.lineHeight')}
            value={Math.round(style.lineHeight * 100)}
            min={50}
            max={400}
            step={5}
            unit="%"
            onChange={(value) => onConfigChange({ lineHeight: value / 100 })}
          />
        </div>
        <div>
          <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.inspector.fields.letterSpacing')}
          </span>
          <ModernNumberField
            prefix={<LetterSpacingIcon />}
            ariaLabel={t('designer.inspector.fields.letterSpacing')}
            value={style.letterSpacing}
            min={-20}
            max={100}
            step={0.5}
            unit="px"
            onChange={(letterSpacing) => onConfigChange({ letterSpacing })}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <SegmentedControl
          label={t('designer.properties.textAlign')}
          value={style.align}
          options={alignOptions}
          hideLabel
          onChange={(align) => onConfigChange({ align })}
        />
        <SegmentedControl
          label={t('designer.inspector.fields.verticalAlign')}
          value={style.verticalAlign}
          options={verticalOptions}
          hideLabel
          onChange={(verticalAlign) => onConfigChange({ verticalAlign })}
        />
      </div>

      <ColorWithAlphaField
        label={t('designer.properties.textColor')}
        value={typeof config.color === 'string' ? config.color : undefined}
        fallback={fallback?.color ?? '#0F172A'}
        onChange={(color) => onConfigChange({ color })}
        onClear={() => onConfigChange({ color: undefined })}
      />

      <div className="space-y-1">
        <ToggleControl
          label={t('designer.inspector.fields.italic')}
          value={style.italic}
          onChange={(italic) => onConfigChange({ fontStyle: italic ? 'italic' : 'normal' })}
        />
        <ToggleControl
          label={t('designer.inspector.fields.underline')}
          value={style.underline}
          onChange={(underline) => {
            const isLineThrough = style.strikethrough
            const parts = [underline && 'underline', isLineThrough && 'line-through'].filter(Boolean)
            onConfigChange({
              textDecoration: parts.length > 0 ? parts.join(' ') : 'none',
              underline,
            })
          }}
        />
        <ToggleControl
          label={t('designer.inspector.fields.strikethrough')}
          value={style.strikethrough}
          onChange={(strikethrough) => {
            const isUnderline = style.underline
            const parts = [isUnderline && 'underline', strikethrough && 'line-through'].filter(Boolean)
            onConfigChange({
              textDecoration: parts.length > 0 ? parts.join(' ') : 'none',
              strikethrough,
            })
          }}
        />
        <ToggleControl
          label={t('designer.inspector.fields.wrap')}
          value={style.wrap}
          onChange={(wrap) => onConfigChange({ wrap })}
        />
        <ToggleControl
          label={t('designer.inspector.fields.ellipsis')}
          value={style.ellipsis}
          onChange={(ellipsis) => onConfigChange({ textOverflow: ellipsis ? 'ellipsis' : 'clip' })}
        />
      </div>
    </InspectorSectionModern>
  )
}

/* -------------------------------------------------------------------------
 * SECTION 5: Tô màu (Fill / background of the widget frame)
 * ------------------------------------------------------------------------- */

export interface FillSectionModernProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
  defaultColor?: string
}

/** `config.background`, painted once by the widget frame (`WidgetRenderer`). */
export function FillSectionModern({ widget, onConfigChange, defaultColor = '#FFFFFF' }: FillSectionModernProps) {
  const { t } = useTranslation()
  const background = typeof widget.config.background === 'string' ? widget.config.background : undefined
  return (
    <InspectorSectionModern id="design.fill" title={t('designer.inspector.groups.fill')}>
      <ColorWithAlphaField
        label={t('designer.inspector.fields.fill')}
        value={background}
        fallback={background === undefined ? 'transparent' : defaultColor}
        onChange={(color) => onConfigChange({ background: color })}
        onClear={() => onConfigChange({ background: undefined })}
      />
    </InspectorSectionModern>
  )
}

/* -------------------------------------------------------------------------
 * SECTION: Viền (Stroke / Border of the widget frame)
 * ------------------------------------------------------------------------- */

export interface StrokeSectionModernProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}

const BORDER_STYLES = ['solid', 'dashed', 'dotted'] as const

export function StrokeSectionModern({ widget, onConfigChange }: StrokeSectionModernProps) {
  const { t } = useTranslation()
  const config = widget.config
  const borderColor = typeof config.borderColor === 'string' ? config.borderColor : undefined
  const borderWidth = configNumber(config, 'borderWidth', borderColor ? 1 : 0)
  const borderStyle = configString(config, 'borderStyle', 'solid')
  const styleLabel = t('designer.inspector.fields.borderStyle')
  return (
    <InspectorSectionModern id="design.stroke" title={t('designer.inspector.groups.stroke')}>
      <ColorWithAlphaField
        label={t('designer.inspector.fields.border')}
        value={borderColor}
        fallback="#CBD5E1"
        onChange={(color) => onConfigChange({ borderColor: color, borderWidth: borderWidth || 1, strokeHidden: false })}
        onClear={() => onConfigChange({ borderColor: undefined, borderWidth: undefined, borderStyle: undefined })}
      />
      <div className="grid grid-cols-2 gap-2">
        <div>
          <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.inspector.fields.strokeWidth')}
          </span>
          <ModernNumberField
            prefix={<StrokeWidthIcon />}
            ariaLabel={t('designer.inspector.fields.strokeWidth')}
            value={borderWidth}
            min={0}
            max={50}
            unit="px"
            onChange={(next) =>
              onConfigChange({ borderWidth: next, ...(next > 0 && !borderColor ? { borderColor: '#CBD5E1' } : {}) })
            }
          />
        </div>
        <div>
          <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">{styleLabel}</span>
          <Select value={borderStyle} onValueChange={(value) => onConfigChange({ borderStyle: value })}>
            <SelectTrigger aria-label={styleLabel} className="h-8.5 rounded-lg border-input/80 bg-field/70 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              {BORDER_STYLES.map((item) => (
                <SelectItem key={item} value={item}>
                  {t(`designer.inspector.borderStyles.${item}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </InspectorSectionModern>
  )
}

/* -------------------------------------------------------------------------
 * SECTION: Hiệu ứng (Effects: `config.shadowSize`, painted by the widget frame)
 * ------------------------------------------------------------------------- */

export interface EffectsSectionModernProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}

const SHADOW_SIZES = ['none', 'sm', 'md', 'lg'] as const

export function EffectsSectionModern({ widget, onConfigChange }: EffectsSectionModernProps) {
  const { t } = useTranslation()
  const value = configString(widget.config, 'shadowSize', 'none')
  return (
    <InspectorSectionModern id="design.effects" title={t('designer.inspector.groups.effects')}>
      <SegmentedControl
        label={t('designer.properties.dropShadow')}
        value={(SHADOW_SIZES as readonly string[]).includes(value) ? value : 'none'}
        options={SHADOW_SIZES.map((size) => ({ value: size, label: t(`designer.inspector.shadows.${size}`) }))}
        onChange={(shadowSize) => onConfigChange({ shadowSize })}
      />
    </InspectorSectionModern>
  )
}
