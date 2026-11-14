import type { ReactNode } from 'react'
import { ChevronDown, ChevronUp, Eye, EyeOff, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { BLEND_MODES, FILL_TYPES, type FillLayer } from '@/features/widgets/types/frame-style.types'
import { cn } from '@/utils/cn'
import { configList, listOrUnset, moveBy, removeAt, replaceAt } from './layer-list.utils'
import { changeFillType, createFillLayer } from './fill-layer.defaults'
import { FillLayerFields } from './FillLayerFields'
import { CompactSelect, NumberControl, SelectControl } from '../InspectorControls'
import { INSPECTOR_LABEL_CLASS } from '../inspector-styles'
import type { FillSectionProps } from './figma-design.types'

/** Paint layers (`config.fills`), drawn over the solid `config.background`. */
export function FillLayersEditor({ widget, onConfigChange }: FillSectionProps) {
  const { t } = useTranslation()
  const layers = configList<FillLayer>(widget.config, 'fills')
  const write = (next: FillLayer[]) => onConfigChange({ fills: listOrUnset(next) })
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.frameStyle.fills')}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={t('designer.inspector.frameStyle.addFill')}
          className="text-muted-foreground hover:text-foreground"
          onClick={() => write([...layers, createFillLayer('linear')])}
        >
          <Plus size={13} />
        </Button>
      </div>
      {layers.map((layer, index) => (
        <FillLayerCard
          key={index}
          layer={layer}
          isFirst={index === 0}
          isLast={index === layers.length - 1}
          onChange={(next) => write(replaceAt(layers, index, next))}
          onMove={(delta) => write(moveBy(layers, index, delta))}
          onRemove={() => write(removeAt(layers, index))}
        />
      ))}
    </div>
  )
}

interface FillLayerCardProps {
  layer: FillLayer
  isFirst: boolean
  isLast: boolean
  onChange: (layer: FillLayer) => void
  onMove: (delta: number) => void
  onRemove: () => void
}

function FillLayerCard({ layer, isFirst, isLast, onChange, onMove, onRemove }: FillLayerCardProps) {
  const { t } = useTranslation()
  const hidden = layer.hidden === true
  const opacity = Math.round((layer.opacity ?? 1) * 100)
  const iconLabel = (key: string) => t(`designer.inspector.frameStyle.${key}`)
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-2 rounded-md border border-border/70 bg-field/40 p-2',
        hidden && 'opacity-60',
      )}
    >
      <div className="flex min-w-0 items-center gap-1">
        <CompactSelect
          label={iconLabel('type')}
          value={layer.type}
          className="min-w-0 flex-1"
          options={FILL_TYPES.map((type) => ({
            value: type,
            label: t(`designer.inspector.frameStyle.fillTypes.${type}`),
          }))}
          onChange={(type) => onChange(changeFillType(layer, type))}
        />
        <LayerIconButton
          label={iconLabel('toggleVisible')}
          onClick={() => onChange({ ...layer, hidden: hidden ? undefined : true })}
        >
          {hidden ? <EyeOff size={12} /> : <Eye size={12} />}
        </LayerIconButton>
        <LayerIconButton label={iconLabel('moveUp')} disabled={isFirst} onClick={() => onMove(-1)}>
          <ChevronUp size={12} />
        </LayerIconButton>
        <LayerIconButton label={iconLabel('moveDown')} disabled={isLast} onClick={() => onMove(1)}>
          <ChevronDown size={12} />
        </LayerIconButton>
        <LayerIconButton label={iconLabel('remove')} onClick={onRemove}>
          <Trash2 size={12} />
        </LayerIconButton>
      </div>
      <NumberControl
        label={iconLabel('layerOpacity')}
        value={opacity}
        unit="%"
        min={0}
        max={100}
        step={1}
        onChange={(next) => {
          const clamped = Math.min(100, Math.max(0, next))
          onChange({ ...layer, opacity: clamped >= 100 ? undefined : clamped / 100 })
        }}
      />
      <SelectControl
        label={iconLabel('blendMode')}
        value={layer.blendMode ?? 'normal'}
        options={BLEND_MODES.map((mode) => ({
          value: mode,
          label: t(`designer.inspector.frameStyle.blendModes.${mode}`),
        }))}
        onChange={(mode) => onChange({ ...layer, blendMode: mode === 'normal' ? undefined : mode })}
      />
      <FillLayerFields layer={layer} onChange={onChange} />
    </div>
  )
}

function LayerIconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      disabled={disabled}
      className="shrink-0 text-muted-foreground hover:text-foreground"
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
