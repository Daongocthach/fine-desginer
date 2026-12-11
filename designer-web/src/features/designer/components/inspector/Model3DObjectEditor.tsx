import { Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { GizmoMode } from '@/features/widgets/components/model-3d/model-3d-gizmo'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type {
  DesignerWidget,
  Model3DConveyor,
  Model3DObject,
  Model3DVector,
  WidgetBinding,
} from '@/features/widgets/types'
import {
  MODEL_3D_OBJECT_PROPERTIES,
  objectBindingProperty,
  objectSignalProperty,
} from '@/features/widgets/utils/model-3d-objects.utils'
import { InlineTagBinding } from './InlineTagBinding'
import { ColorControl, InspectorHint, NumberControl, SegmentedControl, TextControl } from './InspectorControls'
import { InspectorIconButton } from './InspectorButtons'
import { InspectorSection } from '../InspectorSection'

interface Model3DObjectEditorProps {
  widget: DesignerWidget
  object: Model3DObject
  projectId?: string
  onUpdate: (patch: Partial<Model3DObject>) => void
  onRemove: () => void
  onBindingsChange: (bindings: WidgetBinding[]) => void
}

const AXES = ['X', 'Y', 'Z'] as const

function VectorControls({
  label,
  value,
  step,
  min,
  onChange,
}: {
  label: (axis: string) => string
  value: Model3DVector
  step: number
  min?: number
  onChange: (value: Model3DVector) => void
}) {
  return (
    <>
      {AXES.map((axis, index) => (
        <NumberControl
          key={axis}
          label={label(axis)}
          value={value[index]}
          step={step}
          min={min}
          onChange={(next) => {
            const vector = [...value] as Model3DVector
            vector[index] = next
            onChange(vector)
          }}
        />
      ))}
    </>
  )
}

/**
 * One object of the 3D scene: its place (also set with the gizmo on the
 * canvas), size, colours, conveyor items and the tags that drive it.
 */
export function Model3DObjectEditor({ object, onUpdate, onRemove }: Omit<Model3DObjectEditorProps, 'widget' | 'projectId' | 'onBindingsChange'>) {
  const { t } = useTranslation()
  const gizmoMode = useModel3DEditorStore((state) => state.gizmoMode)
  const conveyor = object.conveyor
  const setConveyor = (patch: Partial<Model3DConveyor>) => conveyor && onUpdate({ conveyor: { ...conveyor, ...patch } })
  const sizeLabel = (axis: string) => t(`designer.model3d.objects.size.${object.kind}`, { axis })
  return (
    <InspectorSection
      id="model3d.object"
      title={t(`designer.model3d.objects.kinds.${object.kind}`)}
      action={
        <InspectorIconButton
          type="button"
          tone="danger"
          aria-label={t('designer.model3d.objects.remove')}
          onClick={onRemove}
        >
          <Trash2 size={12} aria-hidden="true" />
        </InspectorIconButton>
      }
    >
      <TextControl
        label={t('designer.model3d.objects.name')}
        value={object.name ?? ''}
        commitOnBlur
        onChange={(name) => onUpdate({ name: name || undefined })}
      />
      <SegmentedControl<GizmoMode>
        label={t('designer.model3d.objects.gizmo')}
        value={gizmoMode}
        options={(['translate', 'rotate', 'scale'] as const).map((mode) => ({
          value: mode,
          label: t(`designer.model3d.objects.gizmoModes.${mode}`),
        }))}
        onChange={(mode) => useModel3DEditorStore.getState().setGizmoMode(mode)}
      />
      <VectorControls
        label={(axis) => t('designer.model3d.objects.position', { axis })}
        value={object.position}
        step={0.05}
        onChange={(position) => onUpdate({ position })}
      />
      <VectorControls
        label={(axis) => t('designer.model3d.objects.rotation', { axis })}
        value={object.rotation}
        step={5}
        onChange={(rotation) => onUpdate({ rotation })}
      />
      <VectorControls
        label={sizeLabel}
        value={object.size}
        step={0.05}
        min={0.001}
        onChange={(size) => onUpdate({ size })}
      />
      <ColorControl
        label={t('designer.model3d.objects.color')}
        value={object.color}
        fallback="#94a3b8"
        onChange={(color) => onUpdate({ color })}
        onClear={object.color ? () => onUpdate({ color: undefined }) : undefined}
      />
      <NumberControl
        label={t('designer.model3d.look.opacity')}
        value={object.opacity ?? 100}
        min={0}
        max={100}
        step={5}
        unit="%"
        onChange={(opacity) => onUpdate({ opacity: opacity < 100 ? opacity : undefined })}
      />
      {conveyor && (
        <div className="space-y-1.5 rounded-md bg-muted/40 p-2">
          <p className="text-xs text-muted-foreground">{t('designer.model3d.objects.conveyor.title')}</p>
          <NumberControl
            label={t('designer.model3d.objects.conveyor.speed')}
            value={conveyor.speed}
            step={0.05}
            onChange={(speed) => setConveyor({ speed })}
          />
          <NumberControl
            label={t('designer.model3d.objects.conveyor.spacing')}
            value={conveyor.spacing}
            min={0.001}
            step={0.05}
            onChange={(spacing) => setConveyor({ spacing })}
          />
          <SegmentedControl<Model3DConveyor['itemShape']>
            label={t('designer.model3d.objects.conveyor.itemShape')}
            value={conveyor.itemShape}
            options={(['box', 'cylinder'] as const).map((shape) => ({
              value: shape,
              label: t(`designer.model3d.objects.kinds.${shape}`),
            }))}
            onChange={(itemShape) => setConveyor({ itemShape })}
          />
          <VectorControls
            label={(axis) => t('designer.model3d.objects.conveyor.itemSize', { axis })}
            value={conveyor.itemSize}
            step={0.01}
            min={0.001}
            onChange={(itemSize) => setConveyor({ itemSize })}
          />
          <ColorControl
            label={t('designer.model3d.objects.conveyor.itemColor')}
            value={conveyor.itemColor}
            fallback="#f59e0b"
            onChange={(itemColor) => setConveyor({ itemColor })}
          />
          <ColorControl
            label={t('designer.model3d.objects.conveyor.beltColor')}
            value={conveyor.beltColor}
            fallback="#1f2937"
            onChange={(beltColor) => setConveyor({ beltColor })}
          />
        </div>
      )}
    </InspectorSection>
  )
}

/** Tags that drive one scene object (colour, visibility, motion, conveyor speed). */
export function Model3DObjectBindings({
  widget,
  object,
  projectId,
  onBindingsChange,
}: Pick<Model3DObjectEditorProps, 'widget' | 'object' | 'projectId' | 'onBindingsChange'>) {
  const { t } = useTranslation()
  return (
    <InspectorSection id="model3d.objectBindings" title={t('designer.model3d.editor.sections.objectBindings')}>
      {MODEL_3D_OBJECT_PROPERTIES.filter((property) => property !== 'speed' || object.conveyor).map((property) => (
        <InlineTagBinding
          key={property}
          widget={widget}
          property={objectBindingProperty(object.id, property)}
          label={t(`designer.model3d.objects.properties.${property}`)}
          projectId={projectId}
          onBindingsChange={onBindingsChange}
        />
      ))}
      {(object.signals ?? []).map((signal) => (
        <InlineTagBinding
          key={signal.key}
          widget={widget}
          property={objectSignalProperty(object.id, signal.key)}
          label={`${t(`designer.model3d.library.signals.${signal.kind}`)} · ${t(`designer.model3d.library.parts.${signal.key}`, { defaultValue: signal.key })}`}
          projectId={projectId}
          onBindingsChange={onBindingsChange}
        />
      ))}
      {object.signals?.length ? <InspectorHint>{t('designer.model3d.library.signalHint')}</InspectorHint> : null}
    </InspectorSection>
  )
}
