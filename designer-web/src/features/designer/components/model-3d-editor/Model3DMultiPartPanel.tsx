import { Eye, EyeOff, Link2, RotateCcw, Unlink } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { toast } from '@/common/components/ui/sonner'
import { useProjectTags } from '@/features/tags/hooks'
import type {
  DesignerWidget,
  Model3DPartProperty,
  Model3DPartStyle,
  Model3DSettings,
  WidgetBinding,
  WidgetConfig,
} from '@/features/widgets/types'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import {
  DEFAULT_BLINK_COLOR,
  MODEL_3D_PART_PROPERTIES,
  partBindingProperty,
  withPartStyle,
} from '@/features/widgets/utils/model-3d.utils'
import { bindTag } from '../../utils/binding.utils'
import type { Model3DPartCommands } from '../../hooks/useModel3DPartCommands'
import { InspectorSection } from '../InspectorSection'
import { InspectorButton } from '../inspector/InspectorButtons'
import { ColorControl, InspectorHint, NumberControl, SelectControl } from '../inspector/InspectorControls'
import { TagSearchCommand } from '../text-template/TagSearchCommand'

/** The value every key shares, or `undefined` when they differ. */
function common<T>(keys: readonly string[], read: (key: string) => T): T | undefined {
  const first = read(keys[0])
  return keys.every((key) => read(key) === first) ? first : undefined
}

/**
 * Inspector of several selected parts: colour, opacity and glow set on all
 * of them, hide/show, and one tag bound to the same property of each part
 * (e.g. an alarm tag that makes a whole group of parts blink).
 */
export function Model3DMultiPartPanel({
  widget,
  keys,
  settings,
  projectId,
  commands,
  onConfigChange,
  onBindingsChange,
}: {
  widget: DesignerWidget
  keys: string[]
  settings: Model3DSettings
  projectId?: string
  commands: Model3DPartCommands
  onConfigChange: (patch: WidgetConfig) => void
  onBindingsChange: (bindings: WidgetBinding[]) => void
}) {
  const { t } = useTranslation()
  const [property, setProperty] = useState<Model3DPartProperty>('blink')
  const [picking, setPicking] = useState(false)
  const tagsQuery = useProjectTags(projectId)
  const tags = useMemo(
    () => (tagsQuery.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId)),
    [projectId, tagsQuery.data],
  )
  const styleOf = (key: string): Model3DPartStyle => settings.parts[key] ?? {}
  const setAll = (patch: Model3DPartStyle) => {
    let parts = settings.parts
    for (const key of keys) parts = withPartStyle(parts, key, patch)
    onConfigChange({ parts })
  }
  const allHidden = commands.allHidden(keys)
  const names = keys.map((key) => partBindingProperty(key, property))
  const boundCount = names.filter((name) => (widget.bindings ?? []).some((item) => item.property === name)).length

  const bindAll = (tagId: string, tagName: string) => {
    let next: DesignerWidget = widget
    for (const name of names) if (name) next = { ...next, bindings: bindTag(next, tagId, name) }
    onBindingsChange(next.bindings ?? [])
    const skipped = names.filter((name) => !name).length
    toast.success(t('designer.model3d.editor.multi.bound', { tag: tagName, count: keys.length - skipped }))
    if (skipped) toast.info(t('designer.model3d.editor.multi.tooDeep', { count: skipped }))
  }
  const unbindAll = () =>
    onBindingsChange((widget.bindings ?? []).filter((binding) => !names.includes(binding.property)))

  return (
    <>
      <InspectorSection id="model3d.bulkLook" title={t('designer.model3d.editor.sections.bulkLook')}>
        <InspectorHint>{t('designer.model3d.editor.multi.hint')}</InspectorHint>
        <ColorControl
          label={t('designer.model3d.look.color')}
          value={common(keys, (key) => styleOf(key).color)}
          fallback="#b8bfcc"
          onChange={(color) => setAll({ color })}
          onClear={() => setAll({ color: undefined })}
        />
        <NumberControl
          label={t('designer.model3d.look.opacity')}
          value={common(keys, (key) => styleOf(key).opacity ?? 100) ?? 100}
          min={0}
          max={100}
          step={5}
          unit="%"
          onChange={(opacity) => setAll({ opacity })}
        />
        <ColorControl
          label={t('designer.model3d.look.blinkColor')}
          value={common(keys, (key) => styleOf(key).blinkColor)}
          fallback={DEFAULT_BLINK_COLOR}
          onChange={(blinkColor) => setAll({ blinkColor })}
        />
        <div className="flex flex-wrap gap-1">
          <InspectorButton type="button" onClick={() => commands.toggleHidden(keys)}>
            {allHidden ? <Eye size={12} aria-hidden="true" /> : <EyeOff size={12} aria-hidden="true" />}
            {t(`designer.model3d.editor.actions.${allHidden ? 'show' : 'hide'}`)}
          </InspectorButton>
          {commands.canReset(keys) && (
            <InspectorButton type="button" onClick={() => commands.reset(keys)}>
              <RotateCcw size={12} aria-hidden="true" />
              {t('designer.model3d.editor.actions.reset')}
            </InspectorButton>
          )}
        </div>
      </InspectorSection>
      <InspectorSection id="model3d.bulkBinding" title={t('designer.model3d.editor.sections.bulkBinding')}>
        <SelectControl
          label={t('designer.model3d.editor.multi.property')}
          value={property}
          options={MODEL_3D_PART_PROPERTIES.map((value) => ({
            value,
            label: t(`designer.model3d.binding.properties.${value}`),
          }))}
          onChange={setProperty}
        />
        <div className="flex flex-wrap gap-1">
          <Popover open={picking} onOpenChange={setPicking}>
            <PopoverTrigger asChild>
              <InspectorButton type="button" disabled={!projectId}>
                <Link2 size={12} aria-hidden="true" />
                {t('designer.model3d.editor.multi.bindTag')}
              </InspectorButton>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-0" side="left" align="start">
              <TagSearchCommand
                tags={tags}
                loading={tagsQuery.isLoading}
                error={tagsQuery.error ? String(tagsQuery.error) : null}
                onRetry={() => void tagsQuery.refetch()}
                onSelect={(tag) => {
                  bindAll(tag.id, tag.name)
                  setPicking(false)
                }}
              />
            </PopoverContent>
          </Popover>
          {boundCount > 0 && (
            <InspectorButton type="button" onClick={unbindAll}>
              <Unlink size={12} aria-hidden="true" />
              {t('designer.model3d.editor.multi.unbind')}
            </InspectorButton>
          )}
        </div>
      </InspectorSection>
    </>
  )
}
