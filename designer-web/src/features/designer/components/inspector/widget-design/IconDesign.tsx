import { HMI_COLORS } from '@/features/widgets/constants/hmi-colors.constants'
import { useTranslation } from 'react-i18next'
import { DynamicIcon, type IconName } from 'lucide-react/dynamic'
import { Button } from '@/common/components/ui/button'
import {
  iconSetOf,
  scadaSymbol,
  scadaSymbolHeight,
  scadaSymbolZones,
  scadaSymbolUrl,
} from '@/features/widgets/utils/scada-symbols.utils'
import { DEFAULT_SVG_ICON_COLOR, svgIconUrl } from '@/features/widgets/utils/svg-icon.utils'
import { ScadaDialView } from '@/features/widgets/components/ScadaDialView'
import { dialStyleOf } from '@/features/widgets/utils/scada-dial.utils'
import { FlexPipeView } from '@/features/widgets/components/FlexPipeView'
import { pipeShapeOf } from '@/features/widgets/utils/flex-pipe.utils'
import { PIPE_KEYS } from '@/features/widgets/constants/flex-pipe.constants'
import { configBoolean, configNumber, configString } from '../../../utils/inspector.utils'
import { useIconSymbolPicker } from '../../../hooks/useIconSymbolPicker'
import { IconPickerDialog } from '../../IconPickerDialog'
import { DesignGroup } from '../DesignGroup'
import { ScadaColorControls, ScadaLevelControls, ScadaSizeControls } from '../ScadaSymbolControls'
import { PipeControls } from '../PipeControls'
import { DialControls } from '../DialControls'
import { ScadaAnimationControls } from '../ScadaAnimationControls'
import { ColorControl, NumberControl, SegmentedControl, ToggleControl } from '../InspectorControls'
import { StandardEffectsGroup, StandardLayoutGroup, StandardStyleGroup } from '../StandardGroups'
import { Section } from './DesignFields'
import type { TypeDesignProps } from './widget-design.types'

/** Symbol (ICON widget): a tintable Lucide glyph or a fixed-color SCADA symbol. */
export function IconDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const iconSet = iconSetOf(config)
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
  const { picker, openPicker, closePicker, selectSymbol } = useIconSymbolPicker(widget, onChange, onConfigChange)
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
        onOpenChange={(open) => !open && closePicker()}
        onSelect={selectSymbol}
      />
    </>
  )
}
