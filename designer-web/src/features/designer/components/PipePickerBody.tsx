import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ColorInput } from '@/common/components/ui/color-input'
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import {
  PIPE_DEFAULTS,
  PIPE_FLOW_ANIMATIONS,
  PIPE_KEYS,
  PIPE_SHAPES,
  type PipeFlowAnimation,
  type PipeRenderStyle,
  type PipeShape,
  type PipeShapeKind,
} from '@/features/widgets/constants/flex-pipe.constants'
import { FlexPipeView } from '@/features/widgets/components/FlexPipeView'
import { Toggle } from '@/common/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

/** A flexible pipe: its shape plus the look chosen in the picker. */
export interface PipeIconSelection {
  iconSet: 'pipe'
  shape: PipeShape
  config: {
    pipeRender: PipeRenderStyle
    flowAnimation: PipeFlowAnimation
    flowColor: string
    pipeColor: string
  }
}

export interface PipePickerBodyProps {
  onOpenChange: (open: boolean) => void
  onSelect: (selection: PipeIconSelection) => void
  mode: 'insert' | 'replace'
  /** Shape currently used (marked in the grid). */
  current?: string
  initial?: Partial<PipeIconSelection['config']>
}

const KINDS: readonly PipeShapeKind[] = ['straight', 'elbow', 'tee', 'cross']

/** Preview frame of a shape in the grid (same proportions as the inserted frame, fitted). */
function previewFrame(size: { width: number; height: number }) {
  const scale = Math.min(96 / size.width, 72 / size.height, 1)
  return { width: Math.round(size.width * scale), height: Math.round(size.height * scale) }
}

/**
 * Picker of the flexible pipes: every shape with a live, animated preview, and the look
 * (3D/flat, flow effect, colors) applied to the inserted pipe. Everything stays editable
 * in the inspector afterwards.
 */
export function PipePickerBody({ onOpenChange, onSelect, mode, current, initial }: PipePickerBodyProps) {
  const { t } = useTranslation()
  const [render, setRender] = useState<PipeRenderStyle>(initial?.pipeRender ?? PIPE_DEFAULTS.render)
  const [animation, setAnimation] = useState<PipeFlowAnimation>(initial?.flowAnimation ?? PIPE_DEFAULTS.animation)
  const [flowColor, setFlowColor] = useState(initial?.flowColor ?? PIPE_DEFAULTS.flowColor)
  const [pipeColor, setPipeColor] = useState(initial?.pipeColor ?? PIPE_DEFAULTS.color)

  const select = (shape: PipeShape) => {
    onSelect({
      iconSet: 'pipe',
      shape,
      config: { pipeRender: render, flowAnimation: animation, flowColor, pipeColor },
    })
    onOpenChange(false)
  }

  const segment = (value: string, label: string) => (
    <ToggleGroupItem
      key={value}
      value={value}
      size="sm"
      className={cn(
        'h-7 min-w-0 px-1 text-2xs text-muted-foreground',
        'data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs data-[state=on]:hover:bg-background',
      )}
    >
      {label}
    </ToggleGroupItem>
  )

  return (
    <DialogContent className="flex h-[88vh] max-h-[820px] w-[min(1140px,calc(100vw-32px))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:rounded-xl">
      <DialogHeader className="border-b border-border/80 bg-muted/20 px-6 py-4">
        <DialogTitle className="text-base font-semibold text-foreground">
          {t('designer.palette.iconDialog.pipeTitle')}
        </DialogTitle>
        <DialogDescription className="mt-0.5 text-xs text-muted-foreground">
          {mode === 'replace'
            ? t('designer.palette.iconDialog.replaceDescription')
            : t('designer.palette.iconDialog.pipeDescription')}
        </DialogDescription>
      </DialogHeader>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        <aside className="w-full shrink-0 space-y-4 overflow-y-auto border-b border-border/80 bg-muted/30 p-4 md:w-72 md:border-r md:border-b-0">
          <div className="space-y-3.5 rounded-lg border border-border/80 bg-background p-4 shadow-xs">
            <span className="block border-b border-border/40 pb-1 text-sm font-semibold text-foreground">
              {t('designer.palette.iconDialog.customizer')}
            </span>
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-foreground">{t('designer.properties.pipeFlex.render')}</span>
              <ToggleGroup
                type="single"
                value={render}
                onValueChange={(value) => value && setRender(value as typeof render)}
                aria-label={t('designer.properties.pipeFlex.render')}
                className="grid grid-cols-2 gap-0.5 rounded-lg bg-muted/60 p-0.5"
              >
                {segment('3d', t('designer.properties.pipeFlex.render3d'))}
                {segment('flat', t('designer.properties.pipeFlex.renderFlat'))}
              </ToggleGroup>
            </div>
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-foreground">{t('designer.properties.pipeFlex.animation')}</span>
              <ToggleGroup
                type="single"
                value={animation}
                onValueChange={(value) => value && setAnimation(value as typeof animation)}
                aria-label={t('designer.properties.pipeFlex.animation')}
                className="grid grid-cols-3 gap-0.5 rounded-lg bg-muted/60 p-0.5"
              >
                {PIPE_FLOW_ANIMATIONS.map((value) =>
                  segment(value, t(`designer.properties.pipeFlex.animations.${value}`)),
                )}
              </ToggleGroup>
            </div>
            <ColorInput
              label={t('designer.properties.pipeFlex.color')}
              value={pipeColor}
              onValueChange={setPipeColor}
              showOpacity={false}
              className="h-8 font-mono text-xs"
              swatchClassName="h-8 w-8"
            />
            <ColorInput
              label={t('designer.properties.pipeFlex.flowColor')}
              value={flowColor}
              onValueChange={setFlowColor}
              showOpacity={false}
              className="h-8 font-mono text-xs"
              swatchClassName="h-8 w-8"
            />
          </div>
          <p className="px-1 text-xs text-muted-foreground">{t('designer.palette.iconDialog.pipeHint')}</p>
        </aside>

        <main className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          {KINDS.map((kind) => (
            <section key={kind} className="space-y-2">
              <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {t(`designer.palette.iconDialog.pipeKinds.${kind}`)}
              </h3>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2 p-1">
                {PIPE_SHAPES.filter((shape) => shape.kind === kind).map((shape) => {
                  const label = t(`designer.palette.iconDialog.pipeShapes.${shape.id}`)
                  const frame = previewFrame(shape.size)
                  const selected = shape.id === current
                  return (
                    <SimpleTooltip key={shape.id} content={label}>
                      <Toggle
                        aria-label={label}
                        pressed={selected}
                        onPressedChange={() => select(shape.id)}
                        className={cn(
                          'group h-auto w-full flex-col gap-1 border border-input/60 bg-background/80 p-1.5 transition-all',
                          'hover:border-primary/60 hover:bg-primary/5 hover:shadow-xs active:scale-95',
                          'data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-foreground data-[state=on]:ring-1 data-[state=on]:ring-primary',
                        )}
                      >
                        <span className="flex h-24 w-full items-center justify-center rounded-lg bg-hmi-surface">
                          <span className="block" style={frame}>
                            <FlexPipeView
                              config={{
                                [PIPE_KEYS.shape]: shape.id,
                                [PIPE_KEYS.diameter]: 14,
                                [PIPE_KEYS.render]: render,
                                [PIPE_KEYS.animation]: animation,
                                [PIPE_KEYS.flowColor]: flowColor,
                                [PIPE_KEYS.color]: pipeColor,
                                [PIPE_KEYS.speed]: 40,
                              }}
                              width={frame.width}
                              height={frame.height}
                              alt=""
                            />
                          </span>
                        </span>
                        <span className="w-full truncate text-center text-3xs font-normal text-muted-foreground">
                          {label}
                        </span>
                      </Toggle>
                    </SimpleTooltip>
                  )
                })}
              </div>
            </section>
          ))}
        </main>
      </div>
    </DialogContent>
  )
}
