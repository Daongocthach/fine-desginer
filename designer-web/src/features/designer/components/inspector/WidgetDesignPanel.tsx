import { HMI_COLORS } from '@/features/widgets/constants/hmi-colors.constants'
import { ImagePlus, Loader2 } from 'lucide-react'
import { useRef, useState, useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { resolveApiAssetUrl } from '@/services/api'
import type { DesignerWidget, WidgetBinding, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { cn } from '@/utils/cn'
import {
  configBoolean,
  configNumber,
  configString,
  hasShadowEffect,
  inputValueFor,
  readImageStates,
  readOptions,
} from '../../utils/inspector.utils'
import { InspectorSection } from '../InspectorSection'
import { DesignGroup } from './DesignGroup'
import { DynamicIcon, type IconName } from 'lucide-react/dynamic'
import {
  iconSetOf,
  scadaSymbol,
  scadaSymbolHeight,
  scadaSymbolZones,
  scadaSymbolUrl,
  type IconSet,
} from '@/features/widgets/utils/scada-symbols.utils'
import { DEFAULT_SVG_ICON_COLOR, svgIconUrl } from '@/features/widgets/utils/svg-icon.utils'
import { IconPickerDialog } from '../IconPickerDialog'
import { ScadaColorControls, ScadaLevelControls, ScadaSizeControls } from './ScadaSymbolControls'
import { PipeControls } from './PipeControls'
import { DialControls } from './DialControls'
import { ScadaDialView } from '@/features/widgets/components/ScadaDialView'
import { dialInsertDefaults, dialStyleOf } from '@/features/widgets/utils/scada-dial.utils'
import { ScadaAnimationControls } from './ScadaAnimationControls'
import { FlexPipeView } from '@/features/widgets/components/FlexPipeView'
import { pipeInsertDefaults, pipeShapeOf, replacePipeShape } from '@/features/widgets/utils/flex-pipe.utils'
import { PIPE_KEYS } from '@/features/widgets/constants/flex-pipe.constants'
import { replaceScadaSymbol } from '@/features/widgets/utils/scada-defaults.utils'
import { ScreenTargetSelect } from './ScreenTargetSelect'
import { TextTemplateField } from '../text-template/TextTemplateField'
import { IconControl } from './IconControl'
import { WidgetActionsPanel } from '../WidgetActionsPanel'
import { TagTableEditor } from '../TagTableEditor'
import { DataTableDesign } from './DataTableDesign'
import { Model3DDesign } from './Model3DDesign'
import { EffectsSection, TypographySection } from './FigmaDesignSections'
import { BUTTON_STYLE_PRESETS, TEXT_STYLE_PRESETS } from '../../constants/style-presets.constants'
import { StylePresets } from './StylePresets'
import {
  AdvancedSection,
  LayoutBlocks,
  StandardEffectsGroup,
  StandardLayoutGroup,
  StandardStyleGroup,
} from './StandardGroups'
import { InlineTagBinding } from './InlineTagBinding'
import {
  ColorControl,
  FontSizeControl,
  NumberControl,
  SegmentedControl,
  SelectControl,
  TextControl,
  ToggleControl,
} from './InspectorControls'
import { OptionListEditor } from './OptionListEditor'
import { ImageStateListEditor } from './ImageStateListEditor'
import { PRESET_IMAGES } from '../../constants/preset-images.constants'
import { ChartSeriesListEditor } from './ChartSeriesListEditor'
import {
  chartLegendSettings,
  normalizeChartSeries,
  sameSeriesTags,
  syncSeriesBindings,
} from '@/features/widgets/utils/chart-series.utils'
import { DATE_TIME_FORMAT_PRESETS, DEFAULT_DATE_TIME_FORMAT } from '@/features/widgets/utils/date-time-widget.utils'
import type {
  ChartLegendAlign,
  ChartLegendPosition,
  ChartSeriesConfig,
  BarChartOrientation,
  BarChartMode,
  AreaChartMode,
} from '@/features/widgets/types/chart.types'
import { DEFAULT_VALUE_DECIMALS } from '@/features/widgets/utils/widget-values.utils'
import { AUTH_FIELDS } from '@/features/widgets/constants/runtime-auth.constants'

/** INPUT widget that is not a sign-in field. */
const NO_AUTH_FIELD = '__none__'

export interface WidgetDesignPanelProps {
  widget: DesignerWidget
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  /** `options.historyGroup` overrides the default undo grouping (one step per edited key set). */
  onConfigChange: (patch: WidgetConfig, options?: { historyGroup?: string }) => void
  onImageUpload?: (file: File) => Promise<string>
  projectId?: string
}

/**
 * Design tab of one widget in four main groups (`DesignGroup`):
 * Content → Layout → Style → Effects & advanced (collapsed). Shared sections
 * render as titled blocks of their group, and each widget type only shows the
 * groups, blocks and rows it really uses.
 */
export function WidgetDesignPanel(props: WidgetDesignPanelProps) {
  const { widget, widgets, onChange, onConfigChange } = props
  const type = widget.type.toUpperCase()
  const layout = (extra?: ReactNode) => (
    <LayoutBlocks widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} extra={extra} />
  )
  const effects = <EffectsSection widget={widget} onConfigChange={onConfigChange} />
  switch (type) {
    case 'PANEL':
    case 'GROUP':
    case 'FRAME':
    case 'CONTAINER':
      return <PanelDesign {...props} layout={layout()} effects={effects} />
    case 'ICON':
      return <IconDesign {...props} layout={layout()} effects={effects} />
    case 'TEXT':
      return <TextDesign {...props} layout={layout()} effects={effects} />
    case 'IMAGE':
      return <ImageDesign {...props} layout={layout()} effects={effects} />
    case 'BUTTON':
    case 'PUSH_BUTTON':
      return <ButtonDesign {...props} layout={layout()} effects={effects} />
    case 'SWITCH':
      return <SwitchDesign {...props} layout={layout()} effects={effects} />
    case 'INPUT':
    case 'SELECT':
      return <InputDesign {...props} layout={layout()} effects={effects} />
    case 'RADIO':
    case 'CHECKBOX':
      return <SelectionControlDesign {...props} layout={layout()} effects={effects} />
    case 'PROGRESS_BAR':
      return <ProgressDesign {...props} layout={layout()} effects={effects} />
    case 'CHART':
    case 'REALTIME_TREND':
    case 'AREA_CHART':
    case 'PIE_CHART':
    case 'DONUT_CHART':
    case 'SCATTER_CHART':
      return <ChartDesign {...props} layout={layout()} effects={effects} />
    case 'TAG_TABLE':
      return <TableDesign {...props} layout={layout()} effects={effects} />
    case 'ALARM_LIST':
      return <AlarmListDesign {...props} layout={layout()} effects={effects} />
    case 'DATA_TABLE':
      return props.projectId ? (
        <DataTableDesign
          key={widget.id}
          widget={widget}
          projectId={props.projectId}
          onConfigChange={onConfigChange}
          layout={layout()}
          appearance={
            <StandardStyleGroup
              widget={widget}
              onChange={onChange}
              onConfigChange={onConfigChange}
              fill={{ unsetColor: '#ffffff' }}
              radius={{ fallback: 0 }}
            />
          }
          effects={effects}
        />
      ) : (
        <DesignGroup kind="layout">{layout()}</DesignGroup>
      )
    case 'DATETIME':
      return <DateTimeDesign {...props} layout={layout()} effects={effects} />
    case 'MODEL_3D':
      return (
        <Model3DDesign
          widget={widget}
          projectId={props.projectId}
          onChange={onChange}
          onConfigChange={onConfigChange}
          layout={layout()}
          appearance={
            <StandardStyleGroup
              widget={widget}
              onChange={onChange}
              onConfigChange={onConfigChange}
              fill={{ unsetColor: 'transparent' }}
              radius={{ fallback: 0 }}
            />
          }
          effects={effects}
        />
      )
    default:
      return null
  }
}

interface TypeDesignProps extends WidgetDesignPanelProps {
  layout: ReactNode
  effects: ReactNode
}

/** "Require confirmation" switch and its message, for controls that write tags. */
function WriteConfirmFields({
  config,
  onConfigChange,
}: {
  config: WidgetConfig
  /** `options.historyGroup` overrides the default undo grouping (one step per edited key set). */
  onConfigChange: (patch: WidgetConfig, options?: { historyGroup?: string }) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <ToggleControl
        label={t('designer.inspector.fields.requireConfirm')}
        value={config.confirm === true}
        onChange={(confirm) => onConfigChange({ confirm })}
      />
      {config.confirm === true && (
        <TextControl
          enableSymbols
          label={t('designer.inspector.fields.confirmMessage')}
          value={configString(config, 'confirmMessage')}
          commitOnBlur
          onChange={(confirmMessage) => onConfigChange({ confirmMessage: confirmMessage.trim() || undefined })}
        />
      )}
    </>
  )
}

/** A number field that may be empty (no limit); invalid text keeps the previous value. */
function OptionalNumberControl({
  label,
  value,
  onChange,
}: {
  label: string
  value: unknown
  onChange: (value: number | undefined) => void
}) {
  return (
    <TextControl
      label={label}
      value={typeof value === 'number' && Number.isFinite(value) ? String(value) : ''}
      mono
      commitOnBlur
      onChange={(text) => {
        const trimmed = text.trim()
        const numeric = Number(trimmed)
        if (trimmed === '') onChange(undefined)
        else if (Number.isFinite(numeric)) onChange(numeric)
      }}
    />
  )
}

function useBindingsChange(onChange: (patch: WidgetPatch) => void) {
  return (bindings: WidgetBinding[]) => onChange({ bindings })
}

function Section({
  id,
  title,
  children,
  defaultOpen,
}: {
  id: string
  title: string
  children: ReactNode
  defaultOpen?: boolean
}) {
  return (
    <InspectorSection id={`design.${id}`} title={title} defaultOpen={defaultOpen}>
      {children}
    </InspectorSection>
  )
}

function PanelDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const isCard = widget.type.toUpperCase() === 'PANEL'
  const config = widget.config
  return (
    <>
      {isCard && (
        <DesignGroup kind="content">
          <TextControl
            enableSymbols
            label={t('designer.properties.title')}
            value={configString(config, 'title')}
            onChange={(title) => onConfigChange({ title })}
          />
          <IconControl
            label={t('designer.properties.titleIcon')}
            value={configString(config, 'titleIcon')}
            onChange={(titleIcon) => onConfigChange({ titleIcon })}
          />
          <TextControl
            enableSymbols
            label={t('designer.properties.description')}
            value={configString(config, 'description')}
            onChange={(description) => onConfigChange({ description })}
          />
          <TextControl
            enableSymbols
            label={t('designer.properties.headerExtra')}
            value={configString(config, 'headerExtra')}
            onChange={(headerExtra) => onConfigChange({ headerExtra })}
          />
          <TextControl
            enableSymbols
            label={t('designer.properties.viewAllLabel')}
            value={
              typeof config.viewAll === 'object' && config.viewAll !== null
                ? (config.viewAll as { label?: string }).label || ''
                : ''
            }
            onChange={(label) => onConfigChange({ viewAll: label ? { label } : undefined })}
          />
          <ScreenTargetSelect
            label={t('designer.properties.viewAllTarget')}
            value={configString(config, 'viewAllScreenId')}
            onChange={(viewAllScreenId) => onConfigChange({ viewAllScreenId })}
            projectId={projectId}
          />
        </DesignGroup>
      )}
      <StandardLayoutGroup
        widget={widget}
        widgets={widgets}
        onChange={onChange}
        onConfigChange={onConfigChange}
        autoLayout
      />
      <StandardStyleGroup widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
      <StandardEffectsGroup widget={widget} onConfigChange={onConfigChange} />
    </>
  )
}

/** Look settings a pipe keeps when it changes to another kind of fitting. */
function pipeLook(config: WidgetConfig, wasPipe: boolean): WidgetConfig {
  if (!wasPipe) return {}
  const keys = [
    PIPE_KEYS.diameter,
    PIPE_KEYS.flanges,
    PIPE_KEYS.flowing,
    PIPE_KEYS.reverse,
    PIPE_KEYS.speed,
    PIPE_KEYS.size,
    PIPE_KEYS.spacing,
    PIPE_KEYS.fluidFill,
  ]
  return Object.fromEntries(keys.filter((key) => config[key] !== undefined).map((key) => [key, config[key]]))
}

/** Symbol (ICON widget): a tintable Lucide glyph or a fixed-color SCADA symbol. */
function IconDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const iconSet = iconSetOf(config)
  const [picker, setPicker] = useState<IconSet | null>(null)
  const scada = iconSet === 'scada'
  // SVG code icons can no longer be created; saved ones are still shown and can be replaced.
  const svg = iconSet === 'svg'
  const pipe = iconSet === 'pipe'
  const gauge = iconSet === 'gauge'
  const dialStyle = dialStyleOf(config.gaugeStyle)
  const symbol = scadaSymbol(config.symbol)
  const svgCode = configString(config, 'svg')
  const pipeShape = pipeShapeOf(config[PIPE_KEYS.shape])
  const current = gauge
    ? dialStyle.id
    : pipe
      ? pipeShape.id
      : scada
        ? configString(config, 'symbol')
        : svg
          ? ''
          : configString(config, 'icon', 'activity')
  const currentLabel = gauge
    ? t(`designer.palette.iconDialog.dialStyles.${dialStyle.id}`)
    : pipe
      ? t(`designer.palette.iconDialog.pipeShapes.${pipeShape.id}`)
      : scada
        ? (symbol?.title ?? current)
        : svg
          ? 'SVG'
          : current
  const svgPreviewUrl = svg ? svgIconUrl(svgCode, config.color) : undefined
  const openPicker = (source: IconSet) => setPicker(source === 'svg' ? 'scada' : source)
  return (
    <>
      <DesignGroup kind="content">
        <Section id="symbol" title={t('designer.inspector.groups.symbol')} defaultOpen>
          <SegmentedControl
            label={t('designer.properties.symbolSource')}
            value={pipe || gauge || svg ? 'scada' : iconSet}
            options={[
              { value: 'lucide', label: t('designer.palette.items.LUCIDE_ICONS') },
              { value: 'scada', label: t('designer.palette.items.SCADA_ICONS') },
            ]}
            onChange={(next) => next !== iconSet && openPicker(next)}
          />
          <Button
            type="button"
            variant="outline"
            className="h-auto w-full justify-start gap-2 px-2.5 py-1.5 text-xs"
            onClick={() => openPicker(iconSet)}
            aria-label={t('designer.properties.chooseSymbolNamed', { name: currentLabel })}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-background">
              {gauge ? (
                <span className="block h-9 w-9">
                  <ScadaDialView config={config} alt="" />
                </span>
              ) : pipe ? (
                <span className="block h-8 w-8">
                  <FlexPipeView
                    config={{ ...config, [PIPE_KEYS.diameter]: 7, [PIPE_KEYS.flanges]: false }}
                    width={32}
                    height={32}
                    alt=""
                  />
                </span>
              ) : svg ? (
                svgPreviewUrl && <img src={svgPreviewUrl} alt="" className="h-8 w-8 object-contain" />
              ) : scada ? (
                <img
                  src={scadaSymbolUrl(current)}
                  alt=""
                  className="h-9 w-9 rounded-lg bg-hmi-surface object-contain"
                />
              ) : (
                <DynamicIcon name={current as IconName} size={18} />
              )}
            </span>
            <span className="min-w-0 flex-1 truncate text-left font-mono">{currentLabel}</span>
            <span className="shrink-0 text-2xs text-muted-foreground">{t('designer.properties.replaceSymbol')}</span>
          </Button>
          {gauge ? (
            <DialControls widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
          ) : pipe ? (
            <PipeControls widget={widget} projectId={projectId} onChange={onChange} onConfigChange={onConfigChange} />
          ) : svg ? (
            <>
              <ColorControl
                alpha
                label={t('designer.properties.iconColor')}
                value={typeof config.color === 'string' ? config.color : undefined}
                fallback={DEFAULT_SVG_ICON_COLOR}
                onChange={(color) => onConfigChange({ color })}
              />
            </>
          ) : scada ? (
            <>
              {scadaSymbolZones(config.symbol).length > 0 && (
                <ScadaColorControls widget={widget} onConfigChange={onConfigChange} />
              )}
              <ScadaLevelControls widget={widget} onConfigChange={onConfigChange} />
              <ScadaAnimationControls
                widget={widget}
                projectId={projectId}
                onChange={onChange}
                onConfigChange={onConfigChange}
              />
              <ScadaSizeControls widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="w-full"
                disabled={widget.locked === true}
                onClick={() => onChange({ height: scadaSymbolHeight(config.symbol, widget.width) })}
              >
                {t('designer.properties.restoreAspectRatio')}
              </Button>
            </>
          ) : (
            <>
              <ColorControl
                alpha
                label={t('designer.properties.iconColor')}
                value={typeof config.color === 'string' ? config.color : undefined}
                fallback={HMI_COLORS.accent}
                onChange={(color) => onConfigChange({ color })}
              />
              <NumberControl
                label={t('designer.properties.size')}
                value={Math.round(Math.min(widget.width, widget.height))}
                min={8}
                max={512}
                unit="px"
                onChange={(size) => {
                  onChange({ width: size, height: size })
                  onConfigChange({ size })
                }}
              />
              <NumberControl
                label={t('designer.properties.strokeWidth')}
                value={configNumber(config, 'strokeWidth', 2)}
                min={0.25}
                max={6}
                step={0.25}
                onChange={(strokeWidth) => onConfigChange({ strokeWidth })}
              />
              <ToggleControl
                label={t('designer.palette.iconDialog.absoluteStrokeWidth')}
                value={configBoolean(config, 'absoluteStrokeWidth', false)}
                onChange={(absoluteStrokeWidth) => onConfigChange({ absoluteStrokeWidth })}
              />
            </>
          )}
        </Section>
      </DesignGroup>
      <StandardLayoutGroup widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      <StandardStyleGroup widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
      <StandardEffectsGroup widget={widget} onConfigChange={onConfigChange} />
      <IconPickerDialog
        open={picker !== null}
        source={picker ?? iconSet}
        mode="replace"
        current={picker === iconSet ? current : undefined}
        initialPipe={
          pipe
            ? {
                pipeRender: config[PIPE_KEYS.render] === 'flat' ? 'flat' : '3d',
                flowAnimation: config[PIPE_KEYS.animation] as never,
                flowColor:
                  typeof config[PIPE_KEYS.flowColor] === 'string' ? (config[PIPE_KEYS.flowColor] as string) : undefined,
                pipeColor:
                  typeof config[PIPE_KEYS.color] === 'string' ? (config[PIPE_KEYS.color] as string) : undefined,
              }
            : undefined
        }
        initialConfig={{
          color: typeof config.color === 'string' ? config.color : undefined,
          strokeWidth: typeof config.strokeWidth === 'number' ? config.strokeWidth : undefined,
          size: typeof config.size === 'number' ? config.size : undefined,
          absoluteStrokeWidth: config.absoluteStrokeWidth === true,
        }}
        onOpenChange={(open) => !open && setPicker(null)}
        onSelect={(selection) => {
          if (selection.iconSet === 'gauge') {
            // Same width; the height follows the proportions of the dial (round or semicircle).
            const defaults = dialInsertDefaults(selection.style, widget.width)
            onChange({
              height: defaults.size.height,
              config: gauge ? { ...config, gaugeStyle: selection.style } : { ...config, ...defaults.config },
            })
          } else if (selection.iconSet === 'pipe') {
            const next = pipeShapeOf(selection.shape)
            if (pipe && next.kind === pipeShape.kind) {
              // Same kind of fitting: the frame stays, only the shape and the look change.
              onConfigChange({ ...replacePipeShape(config, selection.shape), ...selection.config })
            } else {
              // Another kind (or another icon set): the frame takes the proportions of the new shape.
              const defaults = pipeInsertDefaults(selection.shape, selection.config)
              onChange({
                ...defaults.size,
                config: { ...replacePipeShape(config, selection.shape), ...defaults.config, ...pipeLook(config, pipe) },
              })
            }
          } else if (selection.iconSet === 'scada') {
            // Colors and resize settings stay only where the new symbol supports them (see replaceScadaSymbol).
            const replaced = replaceScadaSymbol(widget, selection.symbol)
            onChange({ ...replaced.frame, config: replaced.config })
          } else {
            onConfigChange({ iconSet: 'lucide', icon: selection.icon, ...selection.config })
          }
        }}
      />
    </>
  )
}

function TextDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  return (
    <>
      <DesignGroup kind="content">
        <SelectControl
          label={t('designer.properties.textSource')}
          value={configString(widget.config, 'textSource', 'static')}
          options={[
            { value: 'static', label: t('designer.properties.textSourceStatic') },
            { value: 'viewer', label: t('designer.properties.textSourceViewer') },
            { value: 'authMessage', label: t('designer.properties.textSourceAuthMessage') },
          ]}
          onChange={(textSource) => onConfigChange({ textSource: textSource === 'static' ? undefined : textSource })}
        />
        {widget.config.textSource === 'authMessage' && (
          <p className="text-2xs leading-relaxed text-muted-foreground">
            {t('designer.properties.textSourceAuthMessageHint')}
          </p>
        )}
        {widget.config.textSource !== 'viewer' && widget.config.textSource !== 'authMessage' && (
          <TextTemplateField widget={widget} projectId={projectId} />
        )}
      </DesignGroup>
      <StandardLayoutGroup widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        presets={<StylePresets presets={TEXT_STYLE_PRESETS} onConfigChange={onConfigChange} />}
        typography={<TypographySection config={widget.config} onConfigChange={onConfigChange} />}
      />
      <StandardEffectsGroup widget={widget} onConfigChange={onConfigChange} />
    </>
  )
}

function ImageDesign({ widget, onConfigChange, onChange, onImageUpload, projectId, layout, effects }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const src = configString(config, 'src')
  const upload = async (file?: File) => {
    if (!file || !onImageUpload) return
    setUploading(true)
    setError('')
    try {
      await onImageUpload(file)
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : t('designer.properties.uploadImageFailed'))
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }
  const dynamicSource = (widget.bindings ?? []).some((binding) => binding.property === 'src' && binding.tagId)
  return (
    <>
      <DesignGroup kind="content">
        <Section id="image" title={t('designer.inspector.groups.image')}>
          {src && (
            <img
              src={resolveApiAssetUrl(src)}
              alt={t('designer.properties.imagePreviewAlt')}
              className="h-24 w-full rounded-lg border border-border/60 bg-muted/40 object-contain"
            />
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => void upload(event.target.files?.[0])}
          />
          {onImageUpload && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="w-full gap-1.5"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
              {uploading ? t('designer.properties.uploadingImage') : t('designer.properties.uploadImageFromDevice')}
            </Button>
          )}
          <div className="space-y-1.5">
            <label className="text-2xs font-medium text-primary/80">{t('designer.properties.presetImages')}</label>
            <div className="grid grid-cols-2 gap-1.5">
              {PRESET_IMAGES.map((preset) => {
                const selected = src === preset.url
                return (
                  <Button
                    key={preset.id}
                    type="button"
                    variant="outline"
                    title={preset.name}
                    aria-pressed={selected}
                    onClick={() => onConfigChange({ src: preset.url })}
                    className={cn(
                      'h-auto justify-start gap-2 p-1.5 text-left text-xs font-normal shadow-none active:scale-100',
                      selected &&
                        'border-primary bg-primary/10 font-medium text-primary hover:bg-primary/15 hover:text-primary',
                    )}
                  >
                    <img
                      src={resolveApiAssetUrl(preset.url)}
                      alt={preset.name}
                      className="h-6 w-6 shrink-0 rounded-md object-contain bg-muted/40 p-0.5"
                    />
                    <span className="truncate text-2xs">{preset.name}</span>
                  </Button>
                )
              })}
            </div>
          </div>
          {error && (
            <p role="alert" className="text-2xs text-destructive">
              {error}
            </p>
          )}
          <TextControl
            label={t('designer.inspector.fields.url')}
            value={src}
            placeholder="https://…"
            commitOnBlur
            onChange={(value) => onConfigChange({ src: value })}
          />
          <SegmentedControl
            label={t('designer.properties.objectFit')}
            value={configString(config, 'objectFit', 'contain')}
            options={[
              { value: 'fill', label: t('designer.inspector.fit.fill') },
              { value: 'contain', label: t('designer.inspector.fit.contain') },
              { value: 'cover', label: t('designer.inspector.fit.cover') },
              { value: 'none', label: t('designer.inspector.fit.none') },
            ]}
            onChange={(objectFit) => onConfigChange({ objectFit })}
          />
          <SelectControl
            label={t('designer.inspector.fields.position')}
            value={configString(config, 'objectPosition', 'center')}
            options={(['center', 'top', 'bottom', 'left', 'right'] as const).map((value) => ({
              value,
              label: t(`designer.inspector.positions.${value}`),
            }))}
            onChange={(objectPosition) => onConfigChange({ objectPosition })}
          />
        </Section>
        {/* A state whose value equals the bound (or static) value replaces the image and alt text. */}
        <Section id="states" title={t('designer.inspector.groups.imageStates')}>
          <InlineTagBinding
            widget={widget}
            property="value"
            label={t('designer.properties.bindingTag')}
            projectId={projectId}
            onBindingsChange={(bindings) => onChange({ bindings })}
          />
          <TextControl
            label={t('designer.properties.value')}
            value={config.value === undefined || config.value === null ? '' : String(config.value)}
            onChange={(value) => onConfigChange({ value })}
          />
          <ImageStateListEditor
            states={readImageStates(config.states)}
            onChange={(states) =>
              onConfigChange({ states: states.map(({ alt, ...state }) => (alt ? { ...state, alt } : state)) })
            }
          />
        </Section>
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup widget={widget} onChange={onChange} onConfigChange={onConfigChange} fill={false} />
      <DesignGroup kind="effects" configured={hasShadowEffect(config) || dynamicSource}>
        {effects}
        <AdvancedSection>
          <InlineTagBinding
            widget={widget}
            property="src"
            label={t('designer.inspector.fields.dynamicImage')}
            projectId={projectId}
            onBindingsChange={(bindings) => onChange({ bindings })}
          />
        </AdvancedSection>
      </DesignGroup>
    </>
  )
}

function ButtonDesign({ widget, widgets, onConfigChange, onChange, projectId, layout, effects }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const variant = configString(config, 'variant', 'primary')
  return (
    <>
      <DesignGroup kind="content">
        <Section id="content" title={t('designer.inspector.groups.content')}>
          <TextControl
            enableSymbols
            label={t('designer.properties.text')}
            value={configString(config, 'text')}
            onChange={(text) => onConfigChange({ text })}
          />
          <IconControl
            label={t('designer.properties.icon')}
            value={configString(config, 'icon')}
            onChange={(icon) => onConfigChange({ icon })}
          />
          {configString(config, 'icon') && (
            <SegmentedControl
              label={t('designer.inspector.fields.iconPosition')}
              value={configString(config, 'iconPosition', 'left')}
              options={[
                { value: 'left', label: t('designer.inspector.positions.left') },
                { value: 'right', label: t('designer.inspector.positions.right') },
              ]}
              onChange={(iconPosition) => onConfigChange({ iconPosition })}
            />
          )}
        </Section>
        <ButtonActionSection
          widget={widget}
          widgets={widgets}
          projectId={projectId}
          onChange={onChange}
          onConfigChange={onConfigChange}
        />
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        presets={<StylePresets presets={BUTTON_STYLE_PRESETS} onConfigChange={onConfigChange} />}
        typography={
          <TypographySection
            capabilities="basic"
            config={widget.config}
            onConfigChange={onConfigChange}
            colorFallback="#ffffff"
            sizeFallback={14}
            align
          />
        }
        fill={{ unsetColor: variant === 'secondary' ? '#1e293b' : HMI_COLORS.accent }}
        radius={{ fallback: 6 }}
        typeStyle={
          <>
            <SelectControl
              label={t('designer.properties.variant')}
              value={variant}
              options={[
                { value: 'primary', label: t('designer.properties.variantPrimary') },
                { value: 'secondary', label: t('designer.properties.variantSecondary') },
              ]}
              onChange={(next) => onConfigChange({ variant: next })}
            />
            <ColorControl
              label={t('designer.inspector.fields.hoverFill')}
              value={configString(config, 'hoverBackground', '#1d4ed8')}
              onChange={(hoverBackground) => onConfigChange({ hoverBackground })}
            />
            <ColorControl
              label={t('designer.inspector.fields.pressedFill')}
              value={configString(config, 'pressedBackground', '#1e40af')}
              onChange={(pressedBackground) => onConfigChange({ pressedBackground })}
            />
            <ColorControl
              label={t('designer.inspector.fields.disabledFill')}
              value={configString(config, 'disabledBackground', HMI_COLORS.neutral)}
              onChange={(disabledBackground) => onConfigChange({ disabledBackground })}
            />
          </>
        }
      />
      <DesignGroup kind="effects" configured={hasShadowEffect(config) || config.disabled === true}>
        {effects}
        <AdvancedSection>
          <ToggleControl
            label={t('designer.properties.disabled')}
            value={config.disabled === true}
            onChange={(disabled) => onConfigChange({ disabled })}
          />
        </AdvancedSection>
      </DesignGroup>
    </>
  )
}

/** Click behaviour and actions of a button (part of its Content group). */
function ButtonActionSection({
  widget,
  widgets,
  projectId,
  onChange,
  onConfigChange,
}: Pick<WidgetDesignPanelProps, 'widget' | 'widgets' | 'projectId' | 'onChange' | 'onConfigChange'>) {
  const { t } = useTranslation()
  const config = widget.config
  return (
    <>
      <Section id="action" title={t('designer.inspector.groups.action')}>
        <SelectControl
          label={t('designer.inspector.fields.behavior')}
          value={configString(config, 'behavior', 'click')}
          options={[
            { value: 'click', label: t('designer.inspector.fields.behaviorClick') },
            { value: 'momentary', label: t('designer.inspector.fields.behaviorMomentary') },
          ]}
          onChange={(behavior) => onConfigChange({ behavior })}
        />
        {config.behavior === 'momentary' && (
          <>
            <TextControl
              label={t('designer.inspector.fields.pressValue')}
              value={config.pressValue !== undefined ? String(config.pressValue) : 'true'}
              onChange={(val) => {
                const trimmed = val.trim()
                const num = Number(trimmed)
                const parsed =
                  trimmed === 'true' ? true : trimmed === 'false' ? false : Number.isFinite(num) ? num : trimmed
                onConfigChange({ pressValue: parsed })
              }}
            />
            <TextControl
              label={t('designer.inspector.fields.releaseValue')}
              value={config.releaseValue !== undefined ? String(config.releaseValue) : 'false'}
              onChange={(val) => {
                const trimmed = val.trim()
                const num = Number(trimmed)
                const parsed =
                  trimmed === 'true' ? true : trimmed === 'false' ? false : Number.isFinite(num) ? num : trimmed
                onConfigChange({ releaseValue: parsed })
              }}
            />
          </>
        )}
        <WidgetActionsPanel
          projectId={projectId}
          widget={widget}
          widgets={widgets}
          showTitle={false}
          onChange={(actions) => onChange({ actions })}
        />
        {/* A momentary press cannot wait for a dialog, so it has no confirmation. */}
        {config.behavior !== 'momentary' && <WriteConfirmFields config={config} onConfigChange={onConfigChange} />}
      </Section>
    </>
  )
}

function SwitchDesign({ widget, onConfigChange, onChange, projectId, layout, effects }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const bindingsChange = useBindingsChange(onChange)
  return (
    <>
      <DesignGroup kind="content">
        <Section id="content" title={t('designer.inspector.groups.content')}>
          <TextControl
            enableSymbols
            label={t('designer.properties.label')}
            value={configString(config, 'label')}
            placeholder={t('designer.properties.noLabel', 'Không có nhãn')}
            onChange={(label) => onConfigChange({ label })}
          />
        </Section>
        <Section id="data" title={t('designer.inspector.groups.designData')}>
          <InlineTagBinding
            widget={widget}
            property="value"
            label={t('designer.properties.value')}
            projectId={projectId}
            showMode
            onBindingsChange={bindingsChange}
          />
          <ToggleControl
            label={t('designer.inspector.fields.defaultOn')}
            value={config.value === true || config.state === 'on'}
            onChange={(value) => onConfigChange({ value, state: value ? 'on' : 'off' })}
          />
          <WriteConfirmFields config={config} onConfigChange={onConfigChange} />
        </Section>
        <Section id="state" title={t('designer.inspector.groups.state')}>
          <StateRow
            title={t('widgets.states.on')}
            color={configString(config, 'activeColor', HMI_COLORS.ok)}
            label={configString(config, 'textOn')}
            onColor={(activeColor) => onConfigChange({ activeColor })}
            onLabel={(textOn) => onConfigChange({ textOn })}
          />
          <StateRow
            title={t('widgets.states.off')}
            color={configString(config, 'inactiveColor', '#cbd5e1')}
            label={configString(config, 'textOff')}
            onColor={(inactiveColor) => onConfigChange({ inactiveColor })}
            onLabel={(textOff) => onConfigChange({ textOff })}
          />
        </Section>
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={false}
        stroke={false}
        radius={false}
        typeStyle={
          <>
            <SegmentedControl
              label={t('designer.properties.size')}
              value={configString(config, 'size', 'md')}
              options={[
                { value: 'sm', label: 'S' },
                { value: 'md', label: 'M' },
                { value: 'lg', label: 'L' },
              ]}
              onChange={(size) => onConfigChange({ size })}
            />
            <ColorControl
              label={t('designer.inspector.fields.thumbColor')}
              value={configString(config, 'thumbColor', '#ffffff')}
              onChange={(thumbColor) => onConfigChange({ thumbColor })}
            />
            <ColorControl
              label={t('designer.properties.labelColor')}
              value={configString(config, 'textColor', '#334155')}
              onChange={(textColor) => onConfigChange({ textColor })}
            />
          </>
        }
      />
      <DesignGroup kind="effects" configured={hasShadowEffect(config)}>
        {effects}
      </DesignGroup>
    </>
  )
}

function StateRow({
  title,
  color,
  label,
  onColor,
  onLabel,
}: {
  title: string
  color: string
  label: string
  onColor: (value: string) => void
  onLabel: (value: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-1 rounded-md border border-border/60 p-1.5">
      <p className="text-3xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <ColorControl label={t('designer.properties.color')} value={color} onChange={onColor} />
      <TextControl enableSymbols label={t('designer.properties.label')} value={label} onChange={onLabel} />
    </div>
  )
}

/** INPUT (text or number entry) and SELECT share content, data and field appearance. */
function InputDesign({ widget, onConfigChange, onChange, projectId, layout, effects }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const type = widget.type.toUpperCase()
  const isAuthField = type === 'INPUT' && typeof config.authField === 'string'
  const isNumber = type === 'INPUT' && config.inputType === 'number' && !isAuthField
  const isText = type === 'INPUT' && !isNumber && !isAuthField
  const bindingsChange = useBindingsChange(onChange)
  const options = readOptions(config.options)
  return (
    <>
      <DesignGroup kind="content">
        <Section id="content" title={t('designer.inspector.groups.content')}>
          {type === 'INPUT' && (
            <SelectControl
              label={t('designer.inspector.fields.authField')}
              value={configString(config, 'authField', NO_AUTH_FIELD)}
              options={[
                { value: NO_AUTH_FIELD, label: t('designer.inspector.authField.none') },
                ...AUTH_FIELDS.map((field) => ({ value: field, label: t(`widgets.authFields.${field}`) })),
              ]}
              // A sign-in field is never bound to a tag: it only feeds the screen's account actions.
              onChange={(authField) =>
                onConfigChange({ authField: authField === NO_AUTH_FIELD ? undefined : authField })
              }
            />
          )}
          {type === 'INPUT' && isAuthField && (
            <p className="text-2xs leading-relaxed text-muted-foreground">{t('designer.inspector.authField.hint')}</p>
          )}
          {type === 'INPUT' && !isAuthField && (
            <SegmentedControl
              label={t('designer.inspector.fields.inputType')}
              value={isNumber ? 'number' : 'text'}
              options={[
                { value: 'text', label: t('designer.inspector.inputType.text') },
                { value: 'number', label: t('designer.inspector.inputType.number') },
              ]}
              // The static value keeps its meaning when it fits the new type.
              onChange={(inputType) => onConfigChange({ inputType, value: inputValueFor(inputType, config.value) })}
            />
          )}
          {isNumber ? (
            <NumberControl
              label={t('designer.properties.value')}
              value={configNumber(config, 'value', 0)}
              onChange={(value) => onConfigChange({ value })}
            />
          ) : type === 'SELECT' ? (
            <SelectControl
              label={t('designer.properties.value')}
              value={configString(config, 'value', options[0]?.value ?? '')}
              options={options.filter((option) => option.value !== '')}
              onChange={(value) => onConfigChange({ value })}
            />
          ) : isAuthField ? null : (
            <TextControl
              label={t('designer.properties.value')}
              value={configString(config, 'value')}
              onChange={(value) => onConfigChange({ value })}
            />
          )}
          <TextControl
            enableSymbols
            label={t('designer.properties.transPropPlaceholder')}
            value={configString(config, 'placeholder')}
            onChange={(placeholder) => onConfigChange({ placeholder })}
          />
          {(isText || isAuthField) && (
            <TextControl
              enableSymbols
              label={t('designer.properties.label')}
              value={configString(config, 'label')}
              onChange={(label) => onConfigChange({ label })}
            />
          )}
        </Section>
        {isNumber && (
          <Section id="number" title={t('designer.inspector.groups.number')}>
            <NumberControl
              label={t('designer.inspector.fields.decimals')}
              value={configNumber(config, 'decimals', DEFAULT_VALUE_DECIMALS)}
              min={0}
              max={6}
              onChange={(decimals) => onConfigChange({ decimals })}
            />
            <TextControl
              enableSymbols
              label={t('designer.properties.unit')}
              value={configString(config, 'unit')}
              onChange={(unit) => onConfigChange({ unit })}
            />
            {/* Empty = no limit; the server rejects writes outside these limits. */}
            <OptionalNumberControl
              label={t('designer.properties.min')}
              value={config.min}
              onChange={(min) => onConfigChange({ min })}
            />
            <OptionalNumberControl
              label={t('designer.properties.max')}
              value={config.max}
              onChange={(max) => onConfigChange({ max })}
            />
            <NumberControl
              label={t('designer.inspector.fields.step')}
              value={configNumber(config, 'step', 1)}
              min={0}
              step={0.1}
              onChange={(step) => onConfigChange({ step: step > 0 ? step : undefined })}
            />
            <SelectControl
              label={t('designer.inspector.fields.keypad')}
              value={config.keypad === 'always' || config.keypad === 'never' ? config.keypad : 'auto'}
              options={[
                { value: 'auto', label: t('designer.inspector.fields.keypadAuto') },
                { value: 'always', label: t('designer.inspector.fields.keypadAlways') },
                { value: 'never', label: t('designer.inspector.fields.keypadNever') },
              ]}
              onChange={(keypad) => onConfigChange({ keypad: keypad === 'auto' ? undefined : keypad })}
            />
          </Section>
        )}
        {type === 'SELECT' && (
          <Section id="options" title={t('designer.inspector.groups.options')}>
            <OptionListEditor options={options} onChange={(next) => onConfigChange({ options: next })} />
          </Section>
        )}
        <Section id="data" title={t('designer.inspector.groups.designData')}>
          {/* Sign-in fields are not bound to tags and write nothing. */}
          {!isAuthField && (
            <InlineTagBinding
              widget={widget}
              property="value"
              label={t('designer.properties.bindingTag')}
              projectId={projectId}
              showMode
              onBindingsChange={bindingsChange}
            />
          )}
          {(isText || isAuthField) && (
            <NumberControl
              label={t('designer.inspector.fields.maxLength')}
              value={configNumber(config, 'maxLength', 0)}
              min={0}
              max={4000}
              onChange={(maxLength) => onConfigChange({ maxLength: maxLength || undefined })}
            />
          )}
          {!isAuthField && <WriteConfirmFields config={config} onConfigChange={onConfigChange} />}
        </Section>
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        typography={
          <TypographySection
            capabilities="basic"
            config={widget.config}
            onConfigChange={onConfigChange}
            colorFallback="#0f172a"
            sizeFallback={14}
          />
        }
        fill={{ unsetColor: '#ffffff' }}
        radius={{ fallback: 6 }}
        typeStyle={
          isText ? (
            <NumberControl
              label={t('designer.inspector.fields.padding')}
              value={configNumber(config, 'padding', 12)}
              min={0}
              max={48}
              unit="px"
              onChange={(padding) => onConfigChange({ padding })}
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

function SelectionControlDesign({ widget, onConfigChange, onChange, projectId, layout, effects }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const options = readOptions(config.options)
  const isRadio = widget.type.toUpperCase().includes('RADIO')

  return (
    <>
      <DesignGroup kind="content">
        <Section id="content" title={t('designer.inspector.groups.content')}>
          <TextControl
            enableSymbols
            label={t('designer.properties.label')}
            value={configString(config, 'label')}
            placeholder={t('designer.properties.noLabel', 'Không có nhãn')}
            onChange={(label) => onConfigChange({ label })}
          />
        </Section>
        <Section id="options" title={t('designer.inspector.groups.options')}>
          <OptionListEditor options={options} onChange={(next) => onConfigChange({ options: next })} />
          {options.length > 0 && (
            <>
              <SegmentedControl
                label={t('designer.inspector.fields.direction')}
                value={configString(config, 'orientation', 'horizontal')}
                options={[
                  { value: 'horizontal', label: t('designer.inspector.direction.horizontal') },
                  { value: 'vertical', label: t('designer.inspector.direction.vertical') },
                ]}
                onChange={(orientation) => onConfigChange({ orientation })}
              />
              <NumberControl
                label={t('designer.inspector.fields.gap')}
                value={configNumber(config, 'gap', 16)}
                min={0}
                max={64}
                unit="px"
                onChange={(gap) => onConfigChange({ gap })}
              />
            </>
          )}
        </Section>
        <Section id="data" title={t('designer.inspector.groups.designData')}>
          <InlineTagBinding
            widget={widget}
            property="value"
            label={t('designer.properties.bindingTag')}
            projectId={projectId}
            showMode
            onBindingsChange={(bindings) => onChange({ bindings })}
          />
          {options.length > 0 ? (
            <SelectControl
              label={t('designer.properties.value')}
              value={String(config.value ?? options[0]?.value ?? '')}
              options={options.filter((option) => option.value !== '')}
              onChange={(value) => onConfigChange({ value })}
            />
          ) : (
            <ToggleControl
              label={t('designer.inspector.fields.checked')}
              value={config.value === true}
              onChange={(value) => onConfigChange({ value })}
            />
          )}
          <WriteConfirmFields config={config} onConfigChange={onConfigChange} />
        </Section>
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={false}
        stroke={false}
        radius={false}
        typeStyle={
          <>
            <NumberControl
              label={t('designer.properties.size')}
              value={Math.round(Math.min(widget.width, widget.height))}
              min={10}
              max={512}
              unit="px"
              onChange={(boxSize) => {
                onChange({ width: boxSize, height: boxSize })
                onConfigChange({ boxSize, size: boxSize })
              }}
            />
            <ColorControl
              label={t('designer.inspector.fields.activeColor')}
              value={configString(config, 'activeColor', configString(config, 'checkedColor', HMI_COLORS.accent))}
              onChange={(activeColor) => onConfigChange({ activeColor, checkedColor: activeColor })}
            />
            <ColorControl
              label={t('designer.inspector.fields.inactiveColor')}
              value={configString(config, 'inactiveColor', configString(config, 'uncheckedColor', HMI_COLORS.neutral))}
              onChange={(inactiveColor) => onConfigChange({ inactiveColor, uncheckedColor: inactiveColor })}
            />
            <ColorControl
              label={t('designer.inspector.fields.checkColor')}
              value={configString(
                config,
                'checkColor',
                configString(
                  config,
                  'dotColor',
                  isRadio ? configString(config, 'activeColor', HMI_COLORS.accent) : '#ffffff',
                ),
              )}
              onChange={(checkColor) => onConfigChange({ checkColor, dotColor: checkColor })}
            />
            <ColorControl
              label={t('designer.properties.labelColor')}
              value={configString(config, 'labelColor', '#334155')}
              onChange={(labelColor) => onConfigChange({ labelColor })}
            />
          </>
        }
      />
      <DesignGroup kind="effects" configured={hasShadowEffect(config)}>
        {effects}
      </DesignGroup>
    </>
  )
}

function ProgressDesign({ widget, onConfigChange, onChange, projectId, layout, effects }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  return (
    <>
      <DesignGroup kind="content">
        <Section id="data" title={t('designer.inspector.groups.designData')}>
          <InlineTagBinding
            widget={widget}
            property="value"
            label={t('designer.properties.value')}
            projectId={projectId}
            fallback={String(configNumber(config, 'value', 0))}
            onBindingsChange={(bindings) => onChange({ bindings })}
          />
          <NumberControl
            label={t('designer.inspector.fields.staticValue')}
            value={configNumber(config, 'value', 0)}
            onChange={(value) => onConfigChange({ value })}
          />
        </Section>
        <Section id="range" title={t('designer.inspector.groups.range')}>
          <NumberControl
            label={t('designer.inspector.fields.min')}
            value={configNumber(config, 'min', 0)}
            onChange={(min) => onConfigChange({ min })}
          />
          <NumberControl
            label={t('designer.inspector.fields.max')}
            value={configNumber(config, 'max', 100)}
            onChange={(max) => onConfigChange({ max })}
          />
        </Section>
        <Section id="display" title={t('designer.inspector.groups.display')}>
          <ToggleControl
            label={t('designer.inspector.fields.showValue')}
            value={configBoolean(config, 'showValue', true)}
            onChange={(showValue) => onConfigChange({ showValue })}
          />
          <NumberControl
            label={t('designer.inspector.fields.decimals')}
            value={configNumber(config, 'decimals', DEFAULT_VALUE_DECIMALS)}
            min={0}
            max={6}
            onChange={(decimals) => onConfigChange({ decimals })}
          />
          <TextControl
            enableSymbols
            label={t('designer.properties.unit')}
            value={configString(config, 'unit', '%')}
            onChange={(unit) => onConfigChange({ unit })}
          />
          <SegmentedControl
            label={t('designer.inspector.fields.direction')}
            value={configString(config, 'orientation', 'horizontal')}
            options={[
              { value: 'horizontal', label: t('designer.inspector.direction.horizontal') },
              { value: 'vertical', label: t('designer.inspector.direction.vertical') },
            ]}
            onChange={(orientation) => onConfigChange({ orientation })}
          />
        </Section>
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={false}
        stroke={false}
        radius={false}
        typeStyle={
          <>
            <ColorControl
              label={t('designer.inspector.fields.progressColor')}
              value={configString(config, 'color', HMI_COLORS.accent)}
              onChange={(color) => onConfigChange({ color })}
            />
            <ColorControl
              label={t('designer.properties.trackColor')}
              value={configString(config, 'trackColor', '#e2e8f0')}
              onChange={(trackColor) => onConfigChange({ trackColor })}
            />
            <NumberControl
              label={t('designer.properties.cornerRadius')}
              value={configNumber(config, 'barRadius', 999)}
              min={0}
              max={999}
              onChange={(barRadius) => onConfigChange({ barRadius })}
            />
          </>
        }
      />
      <DesignGroup kind="effects" configured={hasShadowEffect(config)}>
        {effects}
      </DesignGroup>
    </>
  )
}

function ChartDesign({ widget, onConfigChange, onChange, projectId, layout, effects }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const type = widget.type.toUpperCase()
  const isTrend = type === 'REALTIME_TREND' || type === 'AREA_CHART'
  const isBar = type === 'CHART'
  const isPie = type === 'PIE_CHART' || type === 'DONUT_CHART'
  const isDonut = type === 'DONUT_CHART'
  const autoScale = configBoolean(config, 'autoScale', false)

  const series = useMemo(() => normalizeChartSeries(widget), [widget])
  const legend = chartLegendSettings(config, type, series.length)

  const handleSeriesChange = (newSeries: ChartSeriesConfig[], historyKey?: string) => {
    if (sameSeriesTags(newSeries, series)) {
      // Name, colour, order…: only the config changes, one undo step per edited field.
      onConfigChange(
        { series: newSeries },
        historyKey ? { historyGroup: `chart-series:${widget.id}:${historyKey}` } : undefined,
      )
      return
    }
    // A tag changed: series and bindings in one update (one undo step).
    onChange({
      config: { ...config, series: newSeries },
      bindings: syncSeriesBindings(widget.bindings ?? [], newSeries, widget.id, series),
    })
  }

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

function TableDesign({ widget, onChange, onConfigChange, projectId, layout, effects }: TypeDesignProps) {
  const config = widget.config
  return (
    <>
      <DesignGroup kind="content">
        <TagTableEditor widget={widget} projectId={projectId} onChange={onChange} />
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={{ unsetColor: '#ffffff' }}
        radius={{ fallback: 0 }}
      />
      <DesignGroup kind="effects" configured={hasShadowEffect(config)}>
        {effects}
      </DesignGroup>
    </>
  )
}

function DateTimeDesign({ widget, widgets, onChange, onConfigChange }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const timeSource = configString(config, 'timeSource', 'realtime')
  const currentFormat = configString(config, 'format', DEFAULT_DATE_TIME_FORMAT)
  const isCustomFormat = currentFormat === 'custom' || !DATE_TIME_FORMAT_PRESETS.some((p) => p.value === currentFormat)
  const formatSelectValue = isCustomFormat ? 'custom' : currentFormat
  const layoutMode = configString(config, 'layout', currentFormat === 'stacked' ? 'stacked' : 'inline')

  return (
    <>
      <DesignGroup kind="content">
        <SelectControl
          label={t('designer.properties.timeSource')}
          value={timeSource}
          options={[
            { value: 'realtime', label: t('designer.properties.timeSourceRealtime') },
            { value: 'custom', label: t('designer.properties.timeSourceCustom') },
          ]}
          onChange={(source) => onConfigChange({ timeSource: source })}
        />

        {timeSource === 'custom' && (
          <TextControl
            label={t('designer.properties.customTime')}
            value={configString(config, 'customTime')}
            placeholder="2026-10-09 14:30:00"
            onChange={(val) => onConfigChange({ customTime: val })}
          />
        )}

        <SelectControl
          label={t('designer.properties.dateFormat')}
          value={formatSelectValue}
          options={DATE_TIME_FORMAT_PRESETS.map((p) => ({
            value: p.value,
            label:
              p.value === 'custom'
                ? t('designer.properties.formatCustom')
                : p.value === 'stacked'
                  ? t('designer.properties.formatStacked')
                  : p.label,
          }))}
          onChange={(newFormat) => {
            if (newFormat === 'custom') {
              onConfigChange({ format: 'custom', customFormat: config.customFormat || currentFormat })
            } else if (newFormat === 'stacked') {
              onConfigChange({ format: 'stacked', layout: 'stacked' })
            } else {
              onConfigChange({ format: newFormat, layout: 'inline' })
            }
          }}
        />

        {formatSelectValue === 'custom' && (
          <>
            <TextControl
              label={t('designer.properties.customFormat')}
              value={configString(config, 'customFormat', currentFormat !== 'custom' ? currentFormat : '')}
              placeholder="HH:mm:ss DD/MM/YYYY"
              onChange={(val) => onConfigChange({ format: 'custom', customFormat: val })}
            />
          </>
        )}

        <SelectControl
          label={t('designer.properties.layout')}
          value={layoutMode}
          options={[
            { value: 'inline', label: t('designer.properties.layoutInline') },
            { value: 'stacked', label: t('designer.properties.layoutStacked') },
          ]}
          onChange={(layout) => onConfigChange({ layout })}
        />

        <SelectControl
          label={t('designer.properties.textAlign')}
          value={configString(config, 'textAlign', 'center')}
          options={[
            { value: 'left', label: t('designer.properties.alignLeft') },
            { value: 'center', label: t('designer.properties.alignCenter') },
            { value: 'right', label: t('designer.properties.alignRight') },
          ]}
          onChange={(align) => onConfigChange({ textAlign: align })}
        />
      </DesignGroup>

      <StandardLayoutGroup widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />

      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        typography={
          <InspectorSection id="dateTimeTypography" title={t('designer.properties.typography')}>
            <NumberControl
              label={t('designer.properties.fontSize')}
              value={configNumber(config, 'fontSize', 14)}
              min={9}
              max={72}
              unit="px"
              onChange={(fontSize) => onConfigChange({ fontSize })}
            />
            <ColorControl
              alpha
              label={t('designer.properties.textColor')}
              value={typeof config.textColor === 'string' ? config.textColor : undefined}
              fallback="#334155"
              onChange={(textColor) => onConfigChange({ textColor })}
              onClear={() => onConfigChange({ textColor: undefined })}
            />
            <ToggleControl
              label={t('designer.properties.bold')}
              value={config.bold === true}
              onChange={(bold) => onConfigChange({ bold })}
            />
          </InspectorSection>
        }
      />

      <StandardEffectsGroup widget={widget} onConfigChange={onConfigChange} />
    </>
  )
}

/** ALARM_LIST: alarms of the alarm engine (server) or rows of a bound tag. */
function AlarmListDesign({ widget, onConfigChange, onChange, layout, effects }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const server = config.source === 'server'
  return (
    <>
      <DesignGroup kind="content">
        <Section id="alarms" title={t('designer.inspector.groups.alarms')}>
          <SelectControl
            label={t('designer.inspector.fields.alarmSource')}
            value={server ? 'server' : 'tag'}
            options={[
              { value: 'server', label: t('designer.inspector.fields.alarmSourceServer') },
              { value: 'tag', label: t('designer.inspector.fields.alarmSourceTag') },
            ]}
            onChange={(source) => onConfigChange({ source: source === 'server' ? 'server' : undefined })}
          />
          {server && (
            <>
              <SelectControl
                label={t('designer.inspector.fields.alarmView')}
                value={config.alarmView === 'history' ? 'history' : 'active'}
                options={[
                  { value: 'active', label: t('designer.inspector.fields.alarmViewActive') },
                  { value: 'history', label: t('designer.inspector.fields.alarmViewHistory') },
                ]}
                onChange={(alarmView) => onConfigChange({ alarmView: alarmView === 'history' ? 'history' : undefined })}
              />
              <TextControl
                enableSymbols
                label={t('designer.properties.title')}
                value={configString(config, 'title')}
                onChange={(title) => onConfigChange({ title: title || undefined })}
              />
              <NumberControl
                label={t('designer.inspector.fields.maxRows')}
                value={configNumber(config, 'maxRows', 200)}
                min={1}
                max={1000}
                onChange={(maxRows) => onConfigChange({ maxRows })}
              />
              <ToggleControl
                label={t('designer.inspector.fields.allowAck')}
                value={config.allowAck !== false}
                onChange={(allowAck) => onConfigChange({ allowAck: allowAck ? undefined : false })}
              />
              <ToggleControl
                label={t('designer.inspector.fields.blinkUnacked')}
                value={config.blinkUnacked !== false}
                onChange={(blink) => onConfigChange({ blinkUnacked: blink ? undefined : false })}
              />
            </>
          )}
        </Section>
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
      <DesignGroup kind="effects" configured={hasShadowEffect(config)}>
        {effects}
      </DesignGroup>
    </>
  )
}
