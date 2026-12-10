import { useTranslation } from 'react-i18next'
import { Palette, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { WidgetConfig } from '@/features/widgets/types'
import { cn } from '@/utils/cn'
import { FigmaNumberField } from '../FigmaField'
import { CompactSelect } from '../inspector/InspectorControls'
import { InspectorIconButton } from '../inspector/InspectorButtons'
import {
  activeColorPart,
  COLOR_RULE_KINDS,
  colorKindForTag,
  colorModelOf,
  colorRulesPatch,
  defaultColorModel,
  parseStateValue,
  type ColorRuleKind,
  type ColorRuleModel,
  type ColorRuleRow,
} from '../../utils/color-rules.utils'
import { ColorSwatchButton } from './ColorSwatchButton'

const P = 'designer.binding.colorRule'

/** Dot marking the part the live tag value currently selects. */
function LiveDot({ on }: { on: boolean }) {
  const { t } = useTranslation()
  if (!on) return <span className="size-1.5 shrink-0" />
  return (
    <SimpleTooltip content={t(`${P}.current`)}>
      <span role="img" aria-label={t(`${P}.current`)} className="size-1.5 shrink-0 rounded-full bg-success" />
    </SimpleTooltip>
  )
}

/**
 * Colour by tag, right in the binding row: two colours for an on/off tag,
 * `≥ n` rows for a number, `= v` rows for states, plus "otherwise". The full
 * editor (formulas, mixed rules) stays one click away.
 */
export function InlineColorRules({
  transform,
  tagDataType,
  liveValue,
  disabled,
  onChange,
  onAdvanced,
}: {
  transform: WidgetConfig
  tagDataType?: string | null
  /** Live tag value (simulator), to mark the colour in use. */
  liveValue?: unknown
  disabled: boolean
  onChange: (transform: WidgetConfig) => void
  onAdvanced: () => void
}) {
  const { t } = useTranslation()
  const model = colorModelOf(transform)
  const save = (next: ColorRuleModel) => onChange({ ...transform, ...colorRulesPatch(next) })
  const active = activeColorPart(model, liveValue)

  const advanced = (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      disabled={disabled}
      onClick={onAdvanced}
      className="h-5 gap-1 px-0 text-2xs font-normal text-muted-foreground hover:bg-transparent hover:text-primary"
    >
      <SlidersHorizontal size={11} aria-hidden="true" />
      {t(`${P}.advanced`)}
    </Button>
  )

  if (model.kind === 'none' || model.kind === 'custom') {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {model.kind === 'none' ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={disabled}
            onClick={() => save(defaultColorModel(colorKindForTag(tagDataType)))}
            className="h-5 gap-1 px-0 text-2xs font-normal text-primary hover:bg-transparent"
          >
            <Palette size={11} aria-hidden="true" />
            {t(`${P}.setColors`)}
          </Button>
        ) : (
          <span className="text-2xs text-foreground/80">{t(`${P}.custom`)}</span>
        )}
        {advanced}
      </div>
    )
  }

  const switchKind = (kind: ColorRuleKind) => {
    if (kind === model.kind) return
    save(defaultColorModel(kind))
  }

  const kindSelect = (
    <CompactSelect<ColorRuleKind>
      label={t(`${P}.kind`)}
      value={model.kind}
      disabled={disabled}
      className="h-6 w-auto shrink-0 gap-1 rounded-md border-transparent bg-transparent px-1 text-2xs text-muted-foreground hover:bg-muted/60"
      options={COLOR_RULE_KINDS.map((kind) => ({ value: kind, label: t(`${P}.kinds.${kind}`) }))}
      onChange={switchKind}
    />
  )

  if (model.kind === 'onOff') {
    return (
      <div className="space-y-1">
        <div className="flex items-center gap-3">
          {(['on', 'off'] as const).map((part) => (
            <span key={part} className="flex items-center gap-1.5 text-2xs text-muted-foreground">
              <LiveDot on={active === part} />
              {t(`${P}.${part}`)}
              <ColorSwatchButton
                color={model[part]}
                label={t(`${P}.colorOf`, { part: t(`${P}.${part}`) })}
                disabled={disabled}
                onChange={(color) => save({ ...model, [part]: color })}
              />
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {kindSelect}
          {advanced}
        </div>
      </div>
    )
  }

  const threshold = model.kind === 'threshold'
  const setRows = (rows: ColorRuleRow[]) => save({ ...model, rows })
  const setRow = (index: number, patch: Partial<ColorRuleRow>) =>
    setRows(model.rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  const addRow = () => {
    const values = model.rows.map((row) => Number(row.value)).filter(Number.isFinite)
    const next = values.length ? (threshold ? Math.min(...values) - 10 : Math.max(...values) + 1) : threshold ? 50 : 0
    setRows([...model.rows, { value: next, color: '#3b82f6' }])
  }

  return (
    <div className="space-y-1">
      <ul className="space-y-1">
        {model.rows.map((row, index) => (
          <li key={index} className="flex items-center gap-1.5">
            <LiveDot on={active === index} />
            <span className="w-3 shrink-0 text-center font-mono text-xs text-muted-foreground">
              {threshold ? '≥' : '='}
            </span>
            {threshold ? (
              <FigmaNumberField
                ariaLabel={t(`${P}.thresholdOf`, { index: index + 1 })}
                value={Number(row.value)}
                disabled={disabled}
                onChange={(value) => setRow(index, { value })}
                className="h-6 min-w-0 flex-1"
              />
            ) : (
              <Input
                aria-label={t(`${P}.stateOf`, { index: index + 1 })}
                defaultValue={String(row.value)}
                key={String(row.value)}
                disabled={disabled}
                onBlur={(event) => {
                  const value = parseStateValue(event.target.value)
                  if (value !== row.value && value !== '') setRow(index, { value })
                }}
                onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
                className="h-6 min-w-0 flex-1 rounded-md px-2 text-xs"
              />
            )}
            <ColorSwatchButton
              color={row.color}
              label={t(`${P}.colorOfRow`, { index: index + 1 })}
              disabled={disabled}
              onChange={(color) => setRow(index, { color })}
            />
            <InspectorIconButton
              tone="danger"
              aria-label={t(`${P}.removeRow`, { index: index + 1 })}
              disabled={disabled}
              onClick={() => setRows(model.rows.filter((_, i) => i !== index))}
            >
              <Trash2 size={12} />
            </InspectorIconButton>
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <LiveDot on={active === 'otherwise'} />
          <span className={cn('min-w-0 flex-1 pl-[1.125rem] text-2xs text-muted-foreground')}>
            {t(`${P}.otherwise`)}
          </span>
          <ColorSwatchButton
            color={model.otherwise}
            label={t(`${P}.colorOf`, { part: t(`${P}.otherwise`) })}
            disabled={disabled}
            onChange={(otherwise) => save({ ...model, otherwise })}
          />
          <span className="size-6 shrink-0" />
        </li>
      </ul>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={disabled}
          onClick={addRow}
          className="h-5 gap-1 px-0 text-2xs font-normal text-primary hover:bg-transparent"
        >
          <Plus size={11} aria-hidden="true" />
          {t(threshold ? `${P}.addThreshold` : `${P}.addState`)}
        </Button>
        {kindSelect}
        {advanced}
      </div>
    </div>
  )
}
