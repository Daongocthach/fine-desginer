import { Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type {
  DesignerWidget,
  Model3DLabel,
  Model3DPart,
  Model3DSettings,
  Model3DVector,
  WidgetBinding,
  WidgetConfig,
} from '@/features/widgets/types'
import {
  DEFAULT_LABEL_FONT_SIZE,
  labelBindingProperty,
  MAX_LABEL_DECIMALS,
  MAX_LABEL_FONT_SIZE,
  MAX_LABELS,
  MIN_LABEL_FONT_SIZE,
  nextLabelId,
  parseLabelBindingProperty,
  withLabel,
} from '@/features/widgets/utils/model-3d-labels.utils'
import { InlineTagBinding } from './InlineTagBinding'
import { ColorControl, InspectorHint, NumberControl, TextControl } from './InspectorControls'

interface Model3DPartLabelsProps {
  widget: DesignerWidget
  part: Model3DPart
  settings: Model3DSettings
  projectId?: string
  onConfigChange: (patch: WidgetConfig) => void
  onBindingsChange: (bindings: WidgetBinding[]) => void
}

/**
 * Labels pinned above one part of a MODEL_3D widget: caption, the value of a
 * bound tag with unit and decimals, colours and an offset. Value and text
 * colour are ordinary bindings (`label_<id>_value`, `label_<id>_color`).
 */
export function Model3DPartLabels({
  widget,
  part,
  settings,
  projectId,
  onConfigChange,
  onBindingsChange,
}: Model3DPartLabelsProps) {
  const { t } = useTranslation()
  const labels = settings.labels.filter((label) => label.part === part.key)
  const setLabel = (id: string, patch: Partial<Model3DLabel> | null) =>
    onConfigChange({ labels: withLabel(settings.labels, id, patch) })
  const remove = (id: string) => {
    setLabel(id, null)
    const bindings = widget.bindings ?? []
    const kept = bindings.filter((binding) => parseLabelBindingProperty(binding.property)?.id !== id)
    if (kept.length !== bindings.length) onBindingsChange(kept)
  }
  return (
    <div className="space-y-2 border-t border-border p-3">
      <SimpleTooltip content={part.name}>
        <p className="truncate text-xs font-semibold text-foreground">
          {t('designer.model3d.label.title', { name: part.name })}
        </p>
      </SimpleTooltip>
      {labels.map((label, index) => (
        <LabelEditor
          key={label.id}
          index={index}
          label={label}
          widget={widget}
          projectId={projectId}
          onChange={(patch) => setLabel(label.id, patch)}
          onRemove={() => remove(label.id)}
          onBindingsChange={onBindingsChange}
        />
      ))}
      <Button
        type="button"
        size="xs"
        variant="outline"
        disabled={settings.labels.length >= MAX_LABELS}
        onClick={() => setLabel(nextLabelId(settings.labels), { part: part.key })}
      >
        <Plus size={12} aria-hidden="true" />
        {t('designer.model3d.label.add')}
      </Button>
      <InspectorHint>{t('designer.model3d.label.hint')}</InspectorHint>
    </div>
  )
}

function LabelEditor({
  index,
  label,
  widget,
  projectId,
  onChange,
  onRemove,
  onBindingsChange,
}: {
  index: number
  label: Model3DLabel
  widget: DesignerWidget
  projectId?: string
  onChange: (patch: Partial<Model3DLabel>) => void
  onRemove: () => void
  onBindingsChange: (bindings: WidgetBinding[]) => void
}) {
  const { t } = useTranslation()
  const offset = label.offset ?? [0, 0, 0]
  const changeOffset = (axis: number, value: number) => {
    const next = [...offset] as Model3DVector
    next[axis] = value
    onChange({ offset: next })
  }
  return (
    <div className="space-y-1.5 rounded-md bg-muted/40 p-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{t('designer.model3d.label.item', { index: index + 1 })}</p>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          className="h-6 w-6"
          aria-label={t('designer.model3d.label.remove')}
          onClick={onRemove}
        >
          <Trash2 size={12} aria-hidden="true" />
        </Button>
      </div>
      <TextControl
        label={t('designer.model3d.label.text')}
        value={label.text ?? ''}
        placeholder={t('designer.model3d.label.textPlaceholder')}
        commitOnBlur
        onChange={(text) => onChange({ text })}
      />
      <InlineTagBinding
        widget={widget}
        property={labelBindingProperty(label.id, 'value')}
        label={t('designer.model3d.label.value')}
        projectId={projectId}
        onBindingsChange={onBindingsChange}
      />
      <TextControl
        label={t('designer.model3d.label.unit')}
        value={label.unit ?? ''}
        commitOnBlur
        onChange={(unit) => onChange({ unit })}
      />
      <NumberControl
        label={t('designer.model3d.label.decimals')}
        value={label.decimals ?? 0}
        min={0}
        max={MAX_LABEL_DECIMALS}
        step={1}
        onChange={(decimals) => onChange({ decimals })}
      />
      <NumberControl
        label={t('designer.model3d.label.fontSize')}
        value={label.fontSize ?? DEFAULT_LABEL_FONT_SIZE}
        min={MIN_LABEL_FONT_SIZE}
        max={MAX_LABEL_FONT_SIZE}
        step={1}
        unit="px"
        onChange={(fontSize) => onChange({ fontSize })}
      />
      <ColorControl
        label={t('designer.model3d.label.color')}
        value={label.color}
        fallback="#ffffff"
        onChange={(color) => onChange({ color })}
        onClear={label.color ? () => onChange({ color: undefined }) : undefined}
      />
      <InlineTagBinding
        widget={widget}
        property={labelBindingProperty(label.id, 'color')}
        label={t('designer.model3d.label.colorTag')}
        projectId={projectId}
        onBindingsChange={onBindingsChange}
      />
      <ColorControl
        label={t('designer.model3d.label.background')}
        value={label.background}
        fallback="#0f172a"
        onChange={(background) => onChange({ background })}
        onClear={label.background ? () => onChange({ background: undefined }) : undefined}
      />
      {(['X', 'Y', 'Z'] as const).map((axis, position) => (
        <NumberControl
          key={axis}
          label={t('designer.model3d.label.offset', { axis })}
          value={offset[position]}
          step={0.01}
          onChange={(value) => changeOffset(position, value)}
        />
      ))}
    </div>
  )
}
