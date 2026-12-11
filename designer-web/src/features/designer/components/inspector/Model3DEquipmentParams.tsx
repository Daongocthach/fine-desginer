import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import type { Model3DObject, Model3DParamSpec, Model3DParamValue } from '@/features/widgets/types'
import { useEquipmentKinds } from '../../hooks/useEquipmentKinds'
import { InspectorSection } from '../InspectorSection'
import { ColorControl, InspectorHint, NumberControl, SelectControl, ToggleControl } from './InspectorControls'

type Params = Record<string, Model3DParamValue>

function ParamControl({
  spec,
  value,
  onChange,
}: {
  spec: Model3DParamSpec
  value: Model3DParamValue
  onChange: (value: Model3DParamValue) => void
}) {
  const { t } = useTranslation()
  const label = t(`designer.model3d.library.params.${spec.key}`, { defaultValue: spec.key })
  if (spec.type === 'number')
    return (
      <NumberControl
        label={label}
        value={typeof value === 'number' ? value : spec.def}
        min={spec.min}
        max={spec.max}
        step={spec.max - spec.min > 20 ? 1 : 0.05}
        onChange={onChange}
      />
    )
  if (spec.type === 'enum')
    return (
      <SelectControl
        label={label}
        value={typeof value === 'string' ? value : spec.def}
        options={spec.values.map((item) => ({
          value: item,
          label: t(`designer.model3d.library.values.${item}`, { defaultValue: item }),
        }))}
        onChange={onChange}
      />
    )
  if (spec.type === 'boolean')
    return <ToggleControl label={label} value={typeof value === 'boolean' ? value : spec.def} onChange={onChange} />
  return (
    <ColorControl
      label={label}
      value={typeof value === 'string' ? value : spec.def}
      fallback={spec.def}
      onChange={(color) => color && onChange(color)}
    />
  )
}

/**
 * Sizes and options of a library component (tank volume, pipe diameter,
 * lamp count…). Applying generates the model again; its place, tag bindings
 * and labels stay.
 */
export function Model3DEquipmentParams({
  object,
  projectId,
  onApply,
}: {
  object: Model3DObject
  projectId: string | undefined
  onApply: (params: Params) => Promise<void>
}) {
  const { t } = useTranslation()
  const kinds = useEquipmentKinds(projectId)
  const saved = object.equipment?.params ?? {}
  const [draft, setDraft] = useState<Params>(saved)
  const [busy, setBusy] = useState(false)
  const spec = kinds.data?.find((kind) => kind.kind === object.equipment?.kind)
  if (!object.equipment) return null
  const changed = JSON.stringify(draft) !== JSON.stringify(saved)
  return (
    <InspectorSection id="model3d.equipment" title={t('designer.model3d.library.paramsTitle')}>
      {!spec ? (
        <InspectorHint>{kinds.isLoading ? t('designer.model3d.library.loading') : t('designer.model3d.library.loadFailed')}</InspectorHint>
      ) : (
        <>
          {spec.params.map((param) => (
            <ParamControl
              key={param.key}
              spec={param}
              value={draft[param.key] ?? param.def}
              onChange={(value) => setDraft((current) => ({ ...current, [param.key]: value }))}
            />
          ))}
          <div className="flex justify-end gap-1.5 pt-1">
            {changed && (
              <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={() => setDraft(saved)}>
                {t('common.cancel')}
              </Button>
            )}
            <Button
              type="button"
              size="xs"
              className="gap-1"
              disabled={!changed || busy}
              onClick={() => {
                setBusy(true)
                void onApply(draft).finally(() => setBusy(false))
              }}
            >
              {busy ? (
                <Spinner className="size-3" />
              ) : (
                <RefreshCw size={12} aria-hidden="true" />
              )}
              {t('designer.model3d.library.apply')}
            </Button>
          </div>
        </>
      )}
    </InspectorSection>
  )
}
