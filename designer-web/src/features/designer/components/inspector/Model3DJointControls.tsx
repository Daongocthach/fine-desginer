import { ArrowLeftRight, Crosshair, Cylinder, RotateCcw } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type {
  Model3DAxis,
  Model3DJointTest,
  Model3DPart,
  Model3DPickMode,
  Model3DSettings,
  Model3DVector,
  WidgetConfig,
} from '@/features/widgets/types'
import { jointParentOptions, partAxisOf, unitVector, withPartStyle } from '@/features/widgets/utils/model-3d.utils'
import { InspectorHint, NumberControl, SegmentedControl, SelectControl } from './InspectorControls'

interface Model3DJointControlsProps {
  part: Model3DPart
  tree: readonly Model3DPart[]
  settings: Model3DSettings
  /** What the next click on the model sets: the joint origin, or origin and axis from a round face. */
  picking: Model3DPickMode | false
  onPickingChange: (picking: Model3DPickMode | false) => void
  test: Model3DJointTest
  onTestChange: (test: Model3DJointTest) => void
  onConfigChange: (patch: WidgetConfig) => void
}

type AxisChoice = Model3DAxis | 'custom'

/** Vector axis a part starts with when `custom` is chosen. */
const DEFAULT_CUSTOM_AXIS: Model3DVector = [0, 1, 0]
/** Angle limits a part starts with when limits are turned on. */
const DEFAULT_LIMITS: [number, number] = [-180, 180]

/** Pick toggles: outline when off, filled like a primary button while picking. */
const PICK_TOGGLE_CLASS =
  'px-2.5 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/90'

/**
 * Joint of one part of a MODEL_3D widget: the part it hangs from (skeleton
 * link), the origin it turns around (picked on the model or typed), the
 * motion axis (an axis of the parent, a direction, or fitted on a round
 * face), the angle limits and a preview of the motion.
 */
export function Model3DJointControls({
  part,
  tree,
  settings,
  picking,
  onPickingChange,
  test,
  onTestChange,
  onConfigChange,
}: Model3DJointControlsProps) {
  const { t } = useTranslation()
  const style = settings.parts[part.key]
  const pivot = style?.pivot
  const vectorAxis = typeof style?.axis === 'object' ? style.axis : undefined
  const limits = style?.limits
  const setStyle = (patch: Parameters<typeof withPartStyle>[2]) =>
    onConfigChange({ parts: withPartStyle(settings.parts, part.key, patch) })
  const parentOptions = useMemo(
    () => [
      { value: '', label: t('designer.model3d.joint.parentTree') },
      ...jointParentOptions(tree, part.key, settings.parts).map((option) => ({
        value: option.key,
        label: `${option.name} · ${option.key}`,
      })),
    ],
    [part.key, settings.parts, t, tree],
  )
  const changePivot = (index: number, value: number) => {
    const next = [...(pivot ?? [0, 0, 0])] as [number, number, number]
    next[index] = value
    setStyle({ pivot: next })
  }
  const changeAxis = (index: number, value: number) => {
    const next = [...(vectorAxis ?? DEFAULT_CUSTOM_AXIS)] as Model3DVector
    next[index] = value
    const axis = unitVector(next)
    if (axis) setStyle({ axis })
  }
  const changeLimit = (index: 0 | 1, value: number) => {
    const next = [...(limits ?? DEFAULT_LIMITS)] as [number, number]
    next[index] = value
    if (index === 0) next[1] = Math.max(next[1], value)
    else next[0] = Math.min(next[0], value)
    setStyle({ limits: next })
  }
  return (
    <div className="space-y-2 border-t border-border p-3">
      <SimpleTooltip content={part.name}>
        <p className="truncate text-xs font-semibold text-foreground">
          {t('designer.model3d.joint.title', { name: part.name })}
        </p>
      </SimpleTooltip>
      <SelectControl
        label={t('designer.model3d.joint.parent')}
        value={style?.parent ?? ''}
        options={parentOptions}
        onChange={(parent) => setStyle({ parent: parent || undefined })}
      />
      <SegmentedControl<AxisChoice>
        label={t('designer.model3d.binding.axis')}
        value={partAxisOf(style)}
        options={[
          ...(['x', 'y', 'z'] as const).map((axis) => ({ value: axis, label: axis.toUpperCase() })),
          { value: 'custom' as const, label: t('designer.model3d.joint.axisCustom') },
        ]}
        onChange={(axis) => setStyle({ axis: axis === 'custom' ? (vectorAxis ?? DEFAULT_CUSTOM_AXIS) : axis })}
      />
      {vectorAxis && (
        <div className="space-y-1.5">
          {(['X', 'Y', 'Z'] as const).map((axis, index) => (
            <NumberControl
              key={axis}
              label={t('designer.model3d.joint.axisComponent', { axis })}
              value={vectorAxis[index]}
              min={-1}
              max={1}
              step={0.01}
              onChange={(value) => changeAxis(index, value)}
            />
          ))}
          <Button
            type="button"
            size="xs"
            variant="ghost"
            onClick={() => setStyle({ axis: vectorAxis.map((value) => -value) as Model3DVector })}
          >
            <ArrowLeftRight size={12} aria-hidden="true" />
            {t('designer.model3d.joint.flipAxis')}
          </Button>
        </div>
      )}
      <div className="space-y-1.5">
        <p className="text-xs text-muted-foreground">{t('designer.model3d.joint.pivot')}</p>
        {pivot ? (
          (['X', 'Y', 'Z'] as const).map((axis, index) => (
            <NumberControl
              key={axis}
              label={t('designer.model3d.joint.pivotAxis', { axis })}
              value={pivot[index]}
              step={0.001}
              onChange={(value) => changePivot(index, value)}
            />
          ))
        ) : (
          <InspectorHint>{t('designer.model3d.joint.pivotCenter')}</InspectorHint>
        )}
        <div className="flex flex-wrap gap-1">
          <ToggleGroup
            type="single"
            variant="outline"
            size="xs"
            value={picking || ''}
            onValueChange={(mode) => onPickingChange(mode ? (mode as Model3DPickMode) : false)}
            aria-label={t('designer.model3d.joint.pivot')}
            className="flex-wrap gap-1"
          >
            <SimpleTooltip content={t('designer.model3d.joint.pickAxisHint')}>
              <ToggleGroupItem value="cylinder" className={PICK_TOGGLE_CLASS}>
                <Cylinder size={12} aria-hidden="true" />
                {t('designer.model3d.joint.pickAxis')}
              </ToggleGroupItem>
            </SimpleTooltip>
            <ToggleGroupItem value="pivot" className={PICK_TOGGLE_CLASS}>
              <Crosshair size={12} aria-hidden="true" />
              {t('designer.model3d.joint.pickPivot')}
            </ToggleGroupItem>
          </ToggleGroup>
          {pivot && (
            <Button type="button" size="xs" variant="ghost" onClick={() => setStyle({ pivot: undefined })}>
              <RotateCcw size={12} aria-hidden="true" />
              {t('designer.model3d.joint.resetPivot')}
            </Button>
          )}
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="text-xs text-muted-foreground">{t('designer.model3d.joint.limits')}</p>
        {limits ? (
          <>
            <NumberControl
              label={t('designer.model3d.joint.limitMin')}
              value={limits[0]}
              min={-3600}
              max={3600}
              step={5}
              unit="°"
              onChange={(value) => changeLimit(0, value)}
            />
            <NumberControl
              label={t('designer.model3d.joint.limitMax')}
              value={limits[1]}
              min={-3600}
              max={3600}
              step={5}
              unit="°"
              onChange={(value) => changeLimit(1, value)}
            />
            <Button type="button" size="xs" variant="ghost" onClick={() => setStyle({ limits: undefined })}>
              <RotateCcw size={12} aria-hidden="true" />
              {t('designer.model3d.joint.clearLimits')}
            </Button>
          </>
        ) : (
          <Button type="button" size="xs" variant="outline" onClick={() => setStyle({ limits: DEFAULT_LIMITS })}>
            {t('designer.model3d.joint.addLimits')}
          </Button>
        )}
      </div>
      <div className="space-y-1.5 rounded-md bg-muted/40 p-2">
        <p className="text-xs text-muted-foreground">{t('designer.model3d.joint.test')}</p>
        <NumberControl
          label={t('designer.model3d.joint.testAngle')}
          value={test.angle}
          min={-360}
          max={360}
          step={5}
          unit="°"
          onChange={(angle) => onTestChange({ ...test, angle })}
        />
        <NumberControl
          label={t('designer.model3d.joint.testMove')}
          value={test.move}
          min={-100}
          max={100}
          step={1}
          unit="%"
          onChange={(move) => onTestChange({ ...test, move })}
        />
        {(test.angle !== 0 || test.move !== 0) && (
          <Button type="button" size="xs" variant="ghost" onClick={() => onTestChange({ angle: 0, move: 0 })}>
            <RotateCcw size={12} aria-hidden="true" />
            {t('designer.model3d.joint.resetTest')}
          </Button>
        )}
      </div>
      <InspectorHint>{t('designer.model3d.joint.hint')}</InspectorHint>
    </div>
  )
}
