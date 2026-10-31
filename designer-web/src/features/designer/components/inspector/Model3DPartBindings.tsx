import { SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type {
  DesignerWidget,
  Model3DPart,
  Model3DPartProperty,
  Model3DSettings,
  WidgetBinding,
  WidgetConfig,
} from '@/features/widgets/types'
import {
  MAX_MOTION_TIME,
  MODEL_3D_PART_PROPERTIES,
  partBindingProperty,
  withPartStyle,
} from '@/features/widgets/utils/model-3d.utils'
import { BindingTransformEditor } from '../BindingTransformEditor'
import { InlineTagBinding } from './InlineTagBinding'
import { InspectorHint, NumberControl } from './InspectorControls'

interface Model3DPartBindingsProps {
  widget: DesignerWidget
  part: Model3DPart
  settings: Model3DSettings
  projectId?: string
  onConfigChange: (patch: WidgetConfig) => void
  onBindingsChange: (bindings: WidgetBinding[]) => void
}

/**
 * Tags of one part of a MODEL_3D widget: colour, visibility, angle, spin
 * speed and travel (around and along its joint, see `Model3DJointControls`), each an ordinary widget binding (`part_<path>_<property>`) with the
 * usual transform (scale, invert, value rules such as "1 → #16a34a").
 */
export function Model3DPartBindings({
  widget,
  part,
  settings,
  projectId,
  onConfigChange,
  onBindingsChange,
}: Model3DPartBindingsProps) {
  const { t } = useTranslation()
  const supported = Boolean(partBindingProperty(part.key, 'color'))
  return (
    <div className="space-y-2 border-t border-border p-3">
      <SimpleTooltip content={part.name}>
        <p className="truncate text-xs font-semibold text-foreground">
          {t('designer.model3d.binding.title', { name: part.name })}
        </p>
      </SimpleTooltip>
      {supported ? (
        <>
          {MODEL_3D_PART_PROPERTIES.map((property) => (
            <PartBindingRow
              key={property}
              widget={widget}
              partKey={part.key}
              property={property}
              projectId={projectId}
              onBindingsChange={onBindingsChange}
            />
          ))}
          <NumberControl
            label={t('designer.model3d.binding.motionTime')}
            value={settings.parts[part.key]?.motionTime ?? 0}
            min={0}
            max={MAX_MOTION_TIME}
            step={0.1}
            unit="s"
            onChange={(motionTime) =>
              onConfigChange({ parts: withPartStyle(settings.parts, part.key, { motionTime }) })
            }
          />
          <InspectorHint>{t('designer.model3d.binding.hint')}</InspectorHint>
        </>
      ) : (
        <InspectorHint>{t('designer.model3d.binding.tooDeep')}</InspectorHint>
      )}
    </div>
  )
}

function PartBindingRow({
  widget,
  partKey,
  property,
  projectId,
  onBindingsChange,
}: {
  widget: DesignerWidget
  partKey: string
  property: Model3DPartProperty
  projectId?: string
  onBindingsChange: (bindings: WidgetBinding[]) => void
}) {
  const { t } = useTranslation()
  const [rulesOpen, setRulesOpen] = useState(false)
  const name = partBindingProperty(partKey, property)
  if (!name) return null
  const bindings = widget.bindings ?? []
  const binding = bindings.find((item) => item.property === name && item.tagId)
  const label = t(`designer.model3d.binding.properties.${property}`)
  return (
    <Collapsible open={Boolean(binding) && rulesOpen} onOpenChange={setRulesOpen} className="space-y-1.5">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <InlineTagBinding
            widget={widget}
            property={name}
            label={label}
            projectId={projectId}
            onBindingsChange={onBindingsChange}
          />
        </div>
        {binding && (
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="h-6 w-6"
              aria-label={t('designer.model3d.binding.rules', { property: label })}
            >
              <SlidersHorizontal size={12} />
            </Button>
          </CollapsibleTrigger>
        )}
      </div>
      {binding && (
        <CollapsibleContent>
          <BindingTransformEditor
            transform={binding.transform ?? binding.config ?? {}}
            onChange={(transform) =>
              onBindingsChange(
                bindings.map((item) => (item === binding ? { ...item, transform, config: transform } : item)),
              )
            }
          />
        </CollapsibleContent>
      )}
    </Collapsible>
  )
}
