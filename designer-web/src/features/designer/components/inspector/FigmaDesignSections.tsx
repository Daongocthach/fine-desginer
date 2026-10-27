import {
  ChevronDown,
  ChevronUp,
  FlipHorizontal,
  FlipVertical,
  Italic,
  Link2,
  RotateCw,
  Strikethrough,
  Underline,
  Unlink2,
  X,
} from 'lucide-react'
import {
  INSPECTOR_FIELD_CLASS,
  INSPECTOR_LABEL_CLASS,
  INSPECTOR_PAIR_CLASS,
  INSPECTOR_ROW_LABEL_CLASS,
} from './inspector-styles'
import { useMemo, useState, type ReactNode } from 'react'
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
import { FigmaNumberField } from '../FigmaField'
import {
  ColorControl,
  CompactSelect,
  FontSizeControl,
  PropRow,
  SegmentedControl,
  ToggleControl,
} from './InspectorControls'
import { INSPECTOR_FONT_FAMILIES, INSPECTOR_FONT_WEIGHTS } from '../../constants/inspector.constants'
import { configNumber, configString } from '../../utils/inspector.utils'
import { InspectorSection } from '../InspectorSection'
import type {
  LayoutAnchorX,
  LayoutAnchorY,
  AutoLayoutAlign,
  AutoLayoutConfig,
  AutoLayoutJustify,
  LayoutItemConfig,
  LayoutSizeMode,
} from '../../types/auto-layout.types'
import { readAutoLayout, readLayoutItem, resolvePadding } from '../../utils/auto-layout.utils'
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

const round1Dec = (val: number): number => Math.round(val * 10) / 10

/* -------------------------------------------------------------------------
 * Shared Section Container
 * ------------------------------------------------------------------------- */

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
  const layoutItem = readLayoutItem(widget.config)
  const setAnchor = (key: 'anchorX' | 'anchorY', value: string) => {
    const next: LayoutItemConfig = { ...layoutItem }
    if (value) Object.assign(next, { [key]: value })
    else delete next[key]
    onConfigChange?.({ layoutItem: Object.keys(next).length ? next : undefined })
  }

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
    <InspectorSection
      id="design.layout"
      title={t('designer.inspector.groups.position')}
      ariaLabel={`${t('designer.inspector.groups.position')} - ${t('designer.inspector.groups.layout')}`}
    >
      <div>
        <span className={INSPECTOR_LABEL_CLASS}>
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
              className="h-7 w-full text-muted-foreground"
            >
              {item.icon}
            </Button>
          ))}
        </div>
      </div>

      {/* X / Y (and rotation below) are named by their prefix and accessible name: no extra label row. */}
      <div>
        <div className={INSPECTOR_PAIR_CLASS}>
          <FigmaNumberField
            prefix="X"
            ariaLabel={t('designer.properties.positionX')}
            value={widget.x}
            step={0.1}
            unit="px"
            disabled={fixed}
            onChange={(x) => onChange({ x })}
          />
          <FigmaNumberField
            prefix="Y"
            ariaLabel={t('designer.properties.positionY')}
            value={widget.y}
            step={0.1}
            unit="px"
            disabled={fixed}
            onChange={(y) => onChange({ y })}
          />
        </div>
      </div>

      {parent && !managedByLayout && onConfigChange && (
        <div>
          <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.anchor.label')}</span>
          <div className={INSPECTOR_PAIR_CLASS}>
            <CompactSelect<'' | LayoutAnchorX>
              label={t('designer.inspector.anchor.horizontal')}
              value={layoutItem.anchorX ?? ''}
              disabled={widget.locked === true}
              options={[
                { value: '', label: t('designer.inspector.anchor.none') },
                { value: 'left', label: t('designer.inspector.anchor.left') },
                { value: 'center', label: t('designer.inspector.anchor.center') },
                { value: 'right', label: t('designer.inspector.anchor.right') },
                { value: 'stretch', label: t('designer.inspector.anchor.stretchX') },
              ]}
              onChange={(anchorX) => setAnchor('anchorX', anchorX)}
            />
            <CompactSelect<'' | LayoutAnchorY>
              label={t('designer.inspector.anchor.vertical')}
              value={layoutItem.anchorY ?? ''}
              disabled={widget.locked === true}
              options={[
                { value: '', label: t('designer.inspector.anchor.none') },
                { value: 'top', label: t('designer.inspector.anchor.top') },
                { value: 'center', label: t('designer.inspector.anchor.center') },
                { value: 'bottom', label: t('designer.inspector.anchor.bottom') },
                { value: 'stretch', label: t('designer.inspector.anchor.stretchY') },
              ]}
              onChange={(anchorY) => setAnchor('anchorY', anchorY)}
            />
          </div>
        </div>
      )}

      <div>
        <div className={INSPECTOR_PAIR_CLASS}>
          <FigmaNumberField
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
    </InspectorSection>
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

  return (
    <InspectorSection id="design.dimensions" title={t('designer.properties.dimensions')}>
      {/* Kích thước W, H & lock */}
      <div>
        <div className="flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-2 gap-2">
            <FigmaNumberField
              prefix="W"
              ariaLabel={t('designer.properties.width')}
              value={widget.width}
              min={1}
              unit="px"
              onChange={setWidth}
            />
            <FigmaNumberField
              prefix="H"
              ariaLabel={t('designer.properties.height')}
              value={widget.height}
              min={1}
              unit="px"
              onChange={setHeight}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => setRatioLocked(!ratioLocked)}
            aria-pressed={ratioLocked}
            aria-label={t('designer.properties.lockRatio')}
            title={ratioLocked ? t('designer.properties.unlockRatio') : t('designer.properties.lockRatio')}
            className={cn(
              'h-8.5 w-8.5 shrink-0 border border-input/70 bg-field/50 active:scale-100',
              ratioLocked
                ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
          >
            {ratioLocked ? <Link2 size={13} aria-hidden="true" /> : <Unlink2 size={13} aria-hidden="true" />}
          </Button>
        </div>
      </div>
    </InspectorSection>
  )
}

/* -------------------------------------------------------------------------
 * SECTION: Bố cục tự động (Auto Layout)
 * ------------------------------------------------------------------------- */

export interface AutoLayoutSectionProps {
  widget: DesignerWidget
  widgets?: readonly DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
}

export function AutoLayoutSection({ widget, onChange, onConfigChange }: AutoLayoutSectionProps) {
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
      <InspectorSection id="design.autoLayout" title={t('designer.inspector.groups.autoLayout')}>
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
      </InspectorSection>
    )
  }

  return (
    <InspectorSection
      id="design.autoLayout"
      title={t('designer.inspector.groups.autoLayout')}
      action={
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
        <label className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.direction')}</label>
        <div className="flex items-center gap-1.5">
          <div className="flex flex-1 h-8 items-center rounded-lg border border-input/70 bg-field/40 p-0.5">
            <Button
              type="button"
              variant="ghost"
              size={null}
              onClick={() => setLayout({ mode: 'flex', direction: 'row', wrap: false })}
              title={t('designer.autoLayout.directionRow')}
              className={cn(
                'h-7 flex-1 transition-all active:scale-100',
                mode === 'flex' && direction === 'row' && !wrap
                  ? 'bg-primary/10 text-primary border border-primary/25 font-semibold shadow-2xs hover:bg-primary/10 hover:text-primary'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <FlexRowIcon />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size={null}
              onClick={() => setLayout({ mode: 'flex', direction: 'column', wrap: false })}
              title={t('designer.autoLayout.directionColumn')}
              className={cn(
                'h-7 flex-1 transition-all active:scale-100',
                mode === 'flex' && direction === 'column'
                  ? 'bg-primary/10 text-primary border border-primary/25 font-semibold shadow-2xs hover:bg-primary/10 hover:text-primary'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <FlexColumnIcon />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size={null}
              onClick={() => setLayout({ mode: 'flex', wrap: true })}
              title={t('designer.autoLayout.wrap')}
              className={cn(
                'h-7 flex-1 transition-all active:scale-100',
                mode === 'flex' && wrap
                  ? 'bg-primary/10 text-primary border border-primary/25 font-semibold shadow-2xs hover:bg-primary/10 hover:text-primary'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <FlexWrapIcon />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size={null}
              onClick={() => setLayout({ mode: 'grid' })}
              title={t('designer.autoLayout.modeGrid')}
              className={cn(
                'h-7 flex-1 transition-all active:scale-100',
                mode === 'grid'
                  ? 'bg-primary/10 text-primary border border-primary/25 font-semibold shadow-2xs hover:bg-primary/10 hover:text-primary'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <GridLayoutIcon />
            </Button>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setLayout({ wrap: !wrap })}
            title={t('designer.inspector.fields.wrapChildren')}
            aria-label={t('designer.inspector.fields.wrapChildren')}
            aria-pressed={wrap}
            className="shrink-0 border border-input/70 bg-field/50 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors active:scale-100"
          >
            <ReverseDirectionIcon />
          </Button>
        </div>
      </div>

      {/* Thay đổi kích thước */}
      <div>
        <label className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.resizing')}</label>
        <div className="flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-2 gap-2">
            {/* W control */}
            <div className="flex h-8.5 items-center rounded-lg border border-input/80 bg-field/70 pl-2 pr-0 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field overflow-hidden">
              <span className="mr-1 text-2xs font-semibold text-muted-foreground shrink-0 select-none">W</span>
              <input
                type="number"
                step="0.1"
                value={widget.width}
                min={1}
                onChange={(e) => setWidth(Math.max(1, round1Dec(parseFloat(e.target.value) || 1)))}
                className="w-11 bg-transparent font-mono text-xs text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <div className="flex h-full w-4 shrink-0 flex-col border-l border-input/60">
                <Button
                  type="button"
                  variant="ghost"
                  size={null}
                  tabIndex={-1}
                  onClick={() => setWidth(round1Dec(widget.width + 1))}
                  className="h-auto flex-1 rounded-none p-0 active:scale-100 text-muted-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10"
                  aria-label={t('common.increaseValue')}
                >
                  <ChevronUp size={9} strokeWidth={2.5} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size={null}
                  tabIndex={-1}
                  disabled={widget.width <= 1}
                  onClick={() => setWidth(Math.max(1, round1Dec(widget.width - 1)))}
                  className="h-auto flex-1 rounded-none p-0 active:scale-100 border-t border-input/60 text-muted-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10 disabled:opacity-25"
                  aria-label={t('common.decreaseValue')}
                >
                  <ChevronDown size={9} strokeWidth={2.5} />
                </Button>
              </div>
              <Select value={widthMode} onValueChange={(val) => setSizeMode('width', val as LayoutSizeMode)}>
                <SelectTrigger className="ml-0.5 h-6 border-0 bg-transparent px-1 text-2xs font-medium text-muted-foreground hover:text-foreground focus:ring-0 shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  <SelectItem value="fill">{t('designer.inspector.fields.stretch')}</SelectItem>
                  <SelectItem value="fixed">{t('designer.inspector.fields.fixedSize')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {/* H control */}
            <div className="flex h-8.5 items-center rounded-lg border border-input/80 bg-field/70 pl-2 pr-0 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field overflow-hidden">
              <span className="mr-1 text-2xs font-semibold text-muted-foreground shrink-0 select-none">H</span>
              <input
                type="number"
                step="0.1"
                value={widget.height}
                min={1}
                onChange={(e) => setHeight(Math.max(1, round1Dec(parseFloat(e.target.value) || 1)))}
                className="w-11 bg-transparent font-mono text-xs text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <div className="flex h-full w-4 shrink-0 flex-col border-l border-input/60">
                <Button
                  type="button"
                  variant="ghost"
                  size={null}
                  tabIndex={-1}
                  onClick={() => setHeight(round1Dec(widget.height + 1))}
                  className="h-auto flex-1 rounded-none p-0 active:scale-100 text-muted-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10"
                  aria-label={t('common.increaseValue')}
                >
                  <ChevronUp size={9} strokeWidth={2.5} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size={null}
                  tabIndex={-1}
                  disabled={widget.height <= 1}
                  onClick={() => setHeight(Math.max(1, round1Dec(widget.height - 1)))}
                  className="h-auto flex-1 rounded-none p-0 active:scale-100 border-t border-input/60 text-muted-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10 disabled:opacity-25"
                  aria-label={t('common.decreaseValue')}
                >
                  <ChevronDown size={9} strokeWidth={2.5} />
                </Button>
              </div>
              <Select value={heightMode} onValueChange={(val) => setSizeMode('height', val as LayoutSizeMode)}>
                <SelectTrigger className="ml-0.5 h-6 border-0 bg-transparent px-1 text-2xs font-medium text-muted-foreground hover:text-foreground focus:ring-0 shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  <SelectItem value="fill">{t('designer.inspector.fields.stretch')}</SelectItem>
                  <SelectItem value="fixed">{t('designer.inspector.fields.fixedSize')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => setRatioLocked(!ratioLocked)}
            aria-pressed={ratioLocked}
            aria-label={t('designer.properties.lockRatio')}
            title={ratioLocked ? t('designer.properties.unlockRatio') : t('designer.properties.lockRatio')}
            className={cn(
              'h-8.5 w-8.5 shrink-0 border border-input/70 bg-field/50 active:scale-100',
              ratioLocked
                ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
          >
            {ratioLocked ? <Link2 size={13} aria-hidden="true" /> : <Unlink2 size={13} aria-hidden="true" />}
          </Button>
        </div>
      </div>

      {/* Căn chỉnh & Khoảng cách */}
      <div className="flex items-center gap-3">
        {/* Căn chỉnh (3x3 Matrix) */}
        <div>
          <label className={INSPECTOR_LABEL_CLASS}>{t('designer.properties.alignment')}</label>
          <div className="grid grid-cols-3 grid-rows-3 h-[68px] w-[84px] gap-0.5 rounded-lg border border-input/80 bg-field/60 p-1">
            {[0, 1, 2].map((r) =>
              [0, 1, 2].map((c) => {
                const active = currentRow === r && currentCol === c
                return (
                  <Button
                    key={`${r}-${c}`}
                    type="button"
                    variant="ghost"
                    size={null}
                    onClick={() => handleMatrixSelect(r, c)}
                    title={`Căn hàng ${r + 1}, cột ${c + 1}`}
                    className={cn(
                      'h-auto rounded p-0 transition-all active:scale-100',
                      active
                        ? 'bg-primary/15 text-primary border border-primary/40 shadow-2xs hover:bg-primary/15 hover:text-primary'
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
                  </Button>
                )
              }),
            )}
          </div>
        </div>

        {/* Khoảng cách */}
        <div className="flex flex-col justify-between flex-1 h-[68px]">
          <label className={INSPECTOR_ROW_LABEL_CLASS}>{t('designer.autoLayout.gap')}</label>
          <FigmaNumberField
            prefix={<GapIcon />}
            ariaLabel={t('designer.autoLayout.gap')}
            value={gap}
            min={0}
            unit="px"
            onChange={(val) => setLayout({ gap: val })}
          />
        </div>
      </div>

      {/* Đệm */}
      <div>
        <label className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.padding')}</label>
        {!individualPadding ? (
          <div className="flex items-center gap-1.5">
            <div className="grid flex-1 grid-cols-2 gap-2">
              <FigmaNumberField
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
              <FigmaNumberField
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
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setIndividualPadding(true)}
              title={t('designer.inspector.fields.individualPadding')}
              aria-label={t('designer.inspector.fields.individualPadding')}
              className="h-8.5 w-8.5 shrink-0 border border-input/70 bg-field/50 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors active:scale-100"
            >
              <IndividualSidesIcon />
            </Button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="grid grid-cols-4 gap-1.5">
              <FigmaNumberField
                prefix="T"
                value={padding.top}
                min={0}
                onChange={(val) => setLayout({ padding: { ...padding, top: Math.max(0, val) } })}
              />
              <FigmaNumberField
                prefix="R"
                value={padding.right}
                min={0}
                onChange={(val) => setLayout({ padding: { ...padding, right: Math.max(0, val) } })}
              />
              <FigmaNumberField
                prefix="B"
                value={padding.bottom}
                min={0}
                onChange={(val) => setLayout({ padding: { ...padding, bottom: Math.max(0, val) } })}
              />
              <FigmaNumberField
                prefix="L"
                value={padding.left}
                min={0}
                onChange={(val) => setLayout({ padding: { ...padding, left: Math.max(0, val) } })}
              />
            </div>
            <Button
              type="button"
              variant="link"
              size={null}
              onClick={() => setIndividualPadding(false)}
              className="h-auto p-0 text-3xs font-normal"
            >
              {t('designer.inspector.fields.collapsePadding')}
            </Button>
          </div>
        )}
      </div>
    </InspectorSection>
  )
}

/* -------------------------------------------------------------------------
 * SECTION 3: Giao diện (Appearance: Opacity & Corner Radius)
 * ------------------------------------------------------------------------- */

export interface AppearanceSectionProps {
  widget: DesignerWidget
  onChange?: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
  /** Corner radius row; `false` hides it. `fallback` is the radius the widget draws while unset. */
  radius?: false | { fallback: number }
  /** Opacity row of the whole widget; `false` hides it. */
  opacity?: false
}

/** Opacity of the whole widget and its corner radius. */
export function AppearanceSection({ widget, onConfigChange, radius, opacity }: AppearanceSectionProps) {
  const { t } = useTranslation()
  const config = widget.config
  const showOpacity = opacity !== false
  const showRadius = radius !== false
  if (!showOpacity && !showRadius) return null
  const opacityPct = Math.round(configNumber(config, 'opacity', 1) * 100)
  const radiusValue = configNumber(config, 'radius', radius ? radius.fallback : 0)

  return (
    <InspectorSection id="design.appearance" title={t('designer.properties.appearance')}>
      <div className={showOpacity && showRadius ? INSPECTOR_PAIR_CLASS : undefined}>
        {showOpacity && (
          <div>
            <span className={INSPECTOR_LABEL_CLASS}>{t('designer.properties.opacity')}</span>
            <FigmaNumberField
              prefix={<OpacityCheckerIcon />}
              ariaLabel={t('designer.properties.opacity')}
              value={opacityPct}
              min={0}
              max={100}
              unit="%"
              onChange={(val) => onConfigChange({ opacity: val / 100 })}
            />
          </div>
        )}
        {showRadius && (
          <div>
            <span className={INSPECTOR_LABEL_CLASS}>{t('designer.properties.cornerRadius')}</span>
            <FigmaNumberField
              prefix={<CornerRadiusIcon />}
              ariaLabel={t('designer.properties.cornerRadius')}
              value={radiusValue}
              min={0}
              unit="px"
              onChange={(r) => onConfigChange({ radius: Math.max(0, r) })}
            />
          </div>
        )}
      </div>
    </InspectorSection>
  )
}

/* -------------------------------------------------------------------------
 * SECTION 4: Kiểu chữ (Typography)
 * ------------------------------------------------------------------------- */

export interface TypographySectionProps {
  /** Config holding the text style keys (a widget config or a table cell override). */
  config: WidgetConfig
  onConfigChange: (patch: WidgetConfig) => void
  /**
   * `full` is a text box (TEXT, table cells): family, weight, size, spacing, alignment, decoration.
   * `basic` is a control or display widget: family, weight, size, colour, optional alignment, italic.
   */
  capabilities?: 'full' | 'basic'
  /** Values used when a key is not set (table defaults for cells). */
  fallback?: Partial<TextStyle>
  id?: string
  /** Section title (default: Typography), e.g. to tell a column style from a header style. */
  title?: string
  /** `full`: hides the horizontal alignment row (a table column aligns all its cells at once). */
  hideAlign?: boolean
  /** `basic`: config key of the text colour (`textColor` for most widgets). */
  colorKey?: string
  /** `basic`: colour the widget draws while the key is not set. */
  colorFallback?: string
  /** `basic`: font size the widget draws while the key is not set. */
  sizeFallback?: number
  /** `basic`: shows the horizontal alignment row. */
  align?: boolean
}

const DEFAULT_FONT = '__default'

function FontFamilySelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  const label = t('designer.inspector.fields.fontFamily')
  return (
    <PropRow label={label}>
      <Select value={value || DEFAULT_FONT} onValueChange={(next) => onChange(next === DEFAULT_FONT ? '' : next)}>
        <SelectTrigger aria-label={label} className={cn(INSPECTOR_FIELD_CLASS, 'min-w-0 flex-1')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="text-xs">
          {INSPECTOR_FONT_FAMILIES.map((font) => (
            <SelectItem
              key={font.value || DEFAULT_FONT}
              value={font.value || DEFAULT_FONT}
              style={font.value ? { fontFamily: font.value } : undefined}
            >
              {font.value ? font.label : t('designer.inspector.fields.fontDefault')}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </PropRow>
  )
}

function FontWeightSelect({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const { t } = useTranslation()
  const label = t('designer.inspector.fields.fontWeight')
  return (
    <PropRow label={label}>
      <Select value={String(value)} onValueChange={(next) => onChange(Number(next))}>
        <SelectTrigger aria-label={label} className={cn(INSPECTOR_FIELD_CLASS, 'min-w-0 flex-1')}>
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
    </PropRow>
  )
}

/**
 * Italic / underline / strikethrough as one row of toggle buttons (like a
 * text editor toolbar) instead of a switch row each.
 */
function TextDecorationToggles({
  italic,
  onItalicChange,
  underline,
  onUnderlineChange,
  strikethrough,
  onStrikethroughChange,
}: {
  italic: boolean
  onItalicChange: (value: boolean) => void
  underline?: boolean
  onUnderlineChange?: (value: boolean) => void
  strikethrough?: boolean
  onStrikethroughChange?: (value: boolean) => void
}) {
  const { t } = useTranslation()
  const items = [
    {
      key: 'italic',
      label: t('designer.inspector.fields.italic'),
      icon: Italic,
      value: italic,
      onChange: onItalicChange,
    },
    ...(onUnderlineChange
      ? [
          {
            key: 'underline',
            label: t('designer.inspector.fields.underline'),
            icon: Underline,
            value: Boolean(underline),
            onChange: onUnderlineChange,
          },
        ]
      : []),
    ...(onStrikethroughChange
      ? [
          {
            key: 'strike',
            label: t('designer.inspector.fields.strikethrough'),
            icon: Strikethrough,
            value: Boolean(strikethrough),
            onChange: onStrikethroughChange,
          },
        ]
      : []),
  ]
  const label = t('designer.inspector.fields.textStyle')
  return (
    <PropRow label={label}>
      <div role="group" aria-label={label} className="flex h-7 items-center gap-0.5 rounded-md bg-muted/60 p-0.5">
        {items.map(({ key, label: itemLabel, icon: Icon, value, onChange }) => (
          <Button
            key={key}
            type="button"
            variant="ghost"
            aria-label={itemLabel}
            aria-pressed={value}
            title={itemLabel}
            onClick={() => onChange(!value)}
            className={cn(
              'h-6 w-8 px-0 shadow-none active:scale-100',
              value
                ? 'bg-background text-primary shadow-xs hover:bg-background hover:text-primary'
                : 'text-muted-foreground hover:bg-transparent hover:text-foreground',
            )}
          >
            <Icon size={13} aria-hidden="true" />
          </Button>
        ))}
      </div>
    </PropRow>
  )
}

/** Text style of one widget; the `capabilities` tier lists only what its renderer really draws. */
export function TypographySection({ capabilities = 'full', ...props }: TypographySectionProps) {
  return capabilities === 'basic' ? <BasicTypography {...props} /> : <FullTypography {...props} />
}

function BasicTypography({
  config,
  onConfigChange,
  id = 'design.typography',
  title,
  colorKey = 'textColor',
  colorFallback = '#0f172a',
  sizeFallback = 14,
  align = false,
}: TypographySectionProps) {
  const { t } = useTranslation()
  return (
    <InspectorSection id={id} title={title ?? t('designer.properties.typography')}>
      <FontFamilySelect
        value={configString(config, 'fontFamily')}
        onChange={(fontFamily) => onConfigChange({ fontFamily: fontFamily || undefined })}
      />
      <div className={INSPECTOR_PAIR_CLASS}>
        <FontWeightSelect
          value={configNumber(config, 'fontWeight', 400)}
          onChange={(fontWeight) => onConfigChange({ fontWeight })}
        />
        <FontSizeControl
          label={t('designer.properties.fontSize')}
          value={configNumber(config, 'fontSize', sizeFallback)}
          onChange={(fontSize) => onConfigChange({ fontSize })}
        />
      </div>
      <ColorControl
        label={t('designer.properties.textColor')}
        value={typeof config[colorKey] === 'string' ? (config[colorKey] as string) : undefined}
        fallback={colorFallback}
        onChange={(color) => onConfigChange({ [colorKey]: color })}
        onClear={() => onConfigChange({ [colorKey]: undefined })}
      />
      {align && (
        <SegmentedControl
          label={t('designer.properties.textAlign')}
          value={configString(config, 'align', 'center')}
          options={[
            { value: 'left', label: t('designer.properties.alignLeft'), icon: <AlignLeftIcon /> },
            { value: 'center', label: t('designer.properties.alignCenter'), icon: <AlignCenterHIcon /> },
            { value: 'right', label: t('designer.properties.alignRight'), icon: <AlignRightIcon /> },
          ]}
          onChange={(next) => onConfigChange({ align: next })}
        />
      )}
      <TextDecorationToggles
        italic={config.fontStyle === 'italic'}
        onItalicChange={(italic) => onConfigChange({ fontStyle: italic ? 'italic' : 'normal' })}
      />
    </InspectorSection>
  )
}

function FullTypography({
  config,
  fallback,
  onConfigChange,
  id = 'design.typography',
  title,
  hideAlign = false,
}: TypographySectionProps) {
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
  return (
    <InspectorSection id={id} title={title ?? t('designer.properties.typography')}>
      <FontFamilySelect value={style.fontFamily} onChange={(fontFamily) => onConfigChange({ fontFamily })} />
      <div className={INSPECTOR_PAIR_CLASS}>
        <FontWeightSelect value={style.fontWeight} onChange={(fontWeight) => onConfigChange({ fontWeight })} />
        <FontSizeControl
          label={t('designer.properties.fontSize')}
          value={style.fontSize}
          min={1}
          max={400}
          onChange={(fontSize) => onConfigChange({ fontSize })}
        />
      </div>

      <div className={INSPECTOR_PAIR_CLASS}>
        <div>
          <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.lineHeight')}</span>
          <FigmaNumberField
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
          <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.letterSpacing')}</span>
          <FigmaNumberField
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

      <div className={INSPECTOR_PAIR_CLASS}>
        {!hideAlign && (
          <SegmentedControl
            label={t('designer.properties.textAlign')}
            value={style.align}
            options={alignOptions}
            hideLabel
            onChange={(align) => onConfigChange({ align })}
          />
        )}
        <SegmentedControl
          label={t('designer.inspector.fields.verticalAlign')}
          value={style.verticalAlign}
          options={verticalOptions}
          hideLabel
          onChange={(verticalAlign) => onConfigChange({ verticalAlign })}
        />
      </div>

      <ColorControl
        alpha
        label={t('designer.properties.textColor')}
        value={typeof config.color === 'string' ? config.color : undefined}
        fallback={fallback?.color ?? '#0F172A'}
        onChange={(color) => onConfigChange({ color })}
        onClear={() => onConfigChange({ color: undefined })}
      />

      <TextDecorationToggles
        italic={style.italic}
        onItalicChange={(italic) => onConfigChange({ fontStyle: italic ? 'italic' : 'normal' })}
        underline={style.underline}
        onUnderlineChange={(underline) => {
          const parts = [underline && 'underline', style.strikethrough && 'line-through'].filter(Boolean)
          onConfigChange({ textDecoration: parts.length > 0 ? parts.join(' ') : 'none', underline })
        }}
        strikethrough={style.strikethrough}
        onStrikethroughChange={(strikethrough) => {
          const parts = [style.underline && 'underline', strikethrough && 'line-through'].filter(Boolean)
          onConfigChange({ textDecoration: parts.length > 0 ? parts.join(' ') : 'none', strikethrough })
        }}
      />
      <div className="space-y-1">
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
    </InspectorSection>
  )
}

/* -------------------------------------------------------------------------
 * SECTION 5: Tô màu (Fill / background of the widget frame)
 * ------------------------------------------------------------------------- */

export interface FillSectionProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
  /** Colour the widget draws while no fill is set (default: transparent). */
  unsetColor?: string
}

/** `config.background`, painted once by the widget frame (`WidgetRenderer`). */
export function FillSection({ widget, onConfigChange, unsetColor = 'transparent' }: FillSectionProps) {
  const { t } = useTranslation()
  const background = typeof widget.config.background === 'string' ? widget.config.background : undefined
  return (
    <InspectorSection id="design.fill" title={t('designer.inspector.groups.fill')}>
      <ColorControl
        alpha
        label={t('designer.inspector.fields.fill')}
        value={background}
        fallback={unsetColor}
        onChange={(color) => onConfigChange({ background: color })}
        onClear={() => onConfigChange({ background: undefined })}
      />
    </InspectorSection>
  )
}

/* -------------------------------------------------------------------------
 * SECTION: Viền (Stroke / Border of the widget frame)
 * ------------------------------------------------------------------------- */

export interface StrokeSectionProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}

const BORDER_STYLES = ['solid', 'dashed', 'dotted'] as const

export function StrokeSection({ widget, onConfigChange }: StrokeSectionProps) {
  const { t } = useTranslation()
  const config = widget.config
  const borderColor = typeof config.borderColor === 'string' ? config.borderColor : undefined
  const borderWidth = configNumber(config, 'borderWidth', borderColor ? 1 : 0)
  const borderStyle = configString(config, 'borderStyle', 'solid')
  const styleLabel = t('designer.inspector.fields.borderStyle')
  return (
    <InspectorSection
      id="design.stroke"
      title={t('designer.inspector.groups.stroke')}
      defaultOpen={borderWidth > 0 && config.strokeHidden !== true}
    >
      <ColorControl
        alpha
        label={t('designer.inspector.fields.border')}
        value={borderColor}
        fallback="#CBD5E1"
        onChange={(color) => onConfigChange({ borderColor: color, borderWidth: borderWidth || 1, strokeHidden: false })}
        onClear={() => onConfigChange({ borderColor: undefined, borderWidth: undefined, borderStyle: undefined })}
      />
      <div className={INSPECTOR_PAIR_CLASS}>
        <div>
          <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.strokeWidth')}</span>
          <FigmaNumberField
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
          <span className={INSPECTOR_LABEL_CLASS}>{styleLabel}</span>
          <Select value={borderStyle} onValueChange={(value) => onConfigChange({ borderStyle: value })}>
            <SelectTrigger aria-label={styleLabel} className={INSPECTOR_FIELD_CLASS}>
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
    </InspectorSection>
  )
}

/* -------------------------------------------------------------------------
 * SECTION: Hiệu ứng (Effects: `config.shadowSize`, painted by the widget frame)
 * ------------------------------------------------------------------------- */

export interface EffectsSectionProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}

const SHADOW_SIZES = ['none', 'sm', 'md', 'lg'] as const

export function EffectsSection({ widget, onConfigChange }: EffectsSectionProps) {
  const { t } = useTranslation()
  const value = configString(widget.config, 'shadowSize', 'none')
  return (
    <InspectorSection id="design.effects" title={t('designer.inspector.groups.effects')} defaultOpen={value !== 'none'}>
      <SegmentedControl
        label={t('designer.properties.dropShadow')}
        value={(SHADOW_SIZES as readonly string[]).includes(value) ? value : 'none'}
        options={SHADOW_SIZES.map((size) => ({ value: size, label: t(`designer.inspector.shadows.${size}`) }))}
        onChange={(shadowSize) => onConfigChange({ shadowSize })}
      />
    </InspectorSection>
  )
}
