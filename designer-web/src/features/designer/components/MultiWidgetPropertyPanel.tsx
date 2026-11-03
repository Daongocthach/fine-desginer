import { memo, useMemo, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  Boxes,
  LayoutGrid,
  Link2,
} from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { ColorInput } from '@/common/components/ui/color-input'
import { Input } from '@/common/components/ui/input'
import { Separator } from '@/common/components/ui/separator'
import type { WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { INSPECTOR_SCROLL_CLASS_NAME } from '../constants/designer.constants'
import { useDesignerCommands } from '../hooks/useDesignerCommands'
import { useDesignerStore, useDesignerStoreApi } from '../stores/designer.store'
import { sharedConfigFields } from '../utils/multi-edit.utils'
import { FigmaIconButton } from './FigmaField'
import { InspectorCardList, InspectorSection } from './InspectorSection'
import { INSPECTOR_FIELD_CLASS, INSPECTOR_PAIR_CLASS } from './inspector/inspector-styles'
import { ToggleControl } from './inspector/InspectorControls'

const INSPECTOR_FIELD_LABEL_CLASS = 'text-2xs font-medium text-muted-foreground'

interface MultiWidgetPropertyPanelProps {
  onBulkBinding?: () => void
  onRepeatForTags?: () => void
  onSaveComponent?: () => void
}

function humanize(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (letter) => letter.toUpperCase())
}

function commitOnEnter(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key === 'Enter') event.currentTarget.blur()
}

/**
 * Inspector for several selected widgets: geometry, visibility and the config
 * fields they share. A field whose values differ shows "Mixed"; editing it
 * sets the value on every selected widget in one undo step.
 */
export const MultiWidgetPropertyPanel = memo(function MultiWidgetPropertyPanel({
  onBulkBinding,
  onRepeatForTags,
  onSaveComponent,
}: MultiWidgetPropertyPanelProps) {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const selected = useDesignerStore(
    useShallow((state) => state.widgets.filter((widget) => state.selectedIds.includes(widget.id))),
  )
  const fields = useMemo(() => sharedConfigFields(selected), [selected])
  const typeCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const widget of selected) counts.set(widget.type, (counts.get(widget.type) ?? 0) + 1)
    return [...counts.entries()].sort((left, right) => right[1] - left[1])
  }, [selected])

  const { align, distribute } = useDesignerCommands()
  const selectedCount = useDesignerStore((state) => state.selectedIds.length)

  const patchAll = (patch: WidgetPatch) =>
    store.getState().actions.applyChanges({
      patches: selected
        .filter((widget) => !widget.locked || 'locked' in patch)
        .map((widget) => ({ id: widget.id, patch })),
    })
  const configAll = (config: WidgetConfig) =>
    store.getState().actions.applyChanges({
      patches: selected.filter((widget) => !widget.locked).map((widget) => ({ id: widget.id, config })),
    })

  const common = <K extends 'x' | 'y' | 'width' | 'height' | 'rotation'>(key: K) => {
    const values = selected.map((widget) => widget[key])
    return values.every((value) => value === values[0]) ? values[0] : undefined
  }
  const geometryField = (key: 'x' | 'y' | 'width' | 'height' | 'rotation', label: string) => {
    const value = common(key)
    return (
      <Input
        key={`${key}:${value ?? 'mixed'}`}
        label={label}
        inputMode="decimal"
        defaultValue={value === undefined ? '' : String(value)}
        placeholder={t('designer.multiEdit.mixed')}
        onKeyDown={commitOnEnter}
        onBlur={(event) => {
          const text = event.target.value.trim()
          const next = Number(text)
          if (!text || !Number.isFinite(next) || next === value) return
          const minimum = key === 'width' || key === 'height' ? 1 : key === 'rotation' ? -360 : 0
          patchAll({ [key]: Math.max(minimum, Math.round(next * 10) / 10) })
        }}
        className={INSPECTOR_FIELD_CLASS}
        labelClassName={INSPECTOR_FIELD_LABEL_CLASS}
      />
    )
  }
  const allVisible = selected.every((widget) => widget.visible !== false)
  const allLocked = selected.every((widget) => widget.locked)

  return (
    <div className="flex h-full min-h-0 w-full select-none flex-col bg-background text-xs text-foreground">
      <div className={INSPECTOR_SCROLL_CLASS_NAME}>
        <InspectorCardList flat>
          <div className="flex flex-wrap gap-1 border-b border-border px-3.5 py-3">
            {typeCounts.map(([type, count]) => (
              <Badge key={type} variant="secondary" size="sm" className="font-mono text-3xs">
                {type} × {count}
              </Badge>
            ))}
          </div>

          <InspectorSection id="multi.layout" title={t('designer.multiEdit.layout')}>
            <div className="flex items-center justify-between rounded-md border border-input/60 bg-field/40 p-0.5">
              <FigmaIconButton title={t('designer.properties.alignLeft')} onClick={() => align('left')}>
                <AlignStartHorizontal size={14} />
              </FigmaIconButton>
              <FigmaIconButton title={t('designer.properties.alignCenterHorizontal')} onClick={() => align('hcenter')}>
                <AlignCenterHorizontal size={14} />
              </FigmaIconButton>
              <FigmaIconButton title={t('designer.properties.alignRight')} onClick={() => align('right')}>
                <AlignEndHorizontal size={14} />
              </FigmaIconButton>
              <Separator orientation="vertical" className="mx-0.5 h-3.5 bg-border/60" />
              <FigmaIconButton title={t('designer.properties.alignTop')} onClick={() => align('top')}>
                <AlignStartVertical size={14} />
              </FigmaIconButton>
              <FigmaIconButton title={t('designer.properties.alignCenterVertical')} onClick={() => align('vcenter')}>
                <AlignCenterVertical size={14} />
              </FigmaIconButton>
              <FigmaIconButton title={t('designer.properties.alignBottom')} onClick={() => align('bottom')}>
                <AlignEndVertical size={14} />
              </FigmaIconButton>
              <Separator orientation="vertical" className="mx-0.5 h-3.5 bg-border/60" />
              {/* Distributing needs at least three widgets (the outer two stay in place). */}
              <FigmaIconButton
                title={t('designer.tools.distributeHorizontal')}
                aria-label={t('designer.tools.distributeHorizontal')}
                disabled={selectedCount < 3}
                onClick={() => distribute('horizontal')}
              >
                <AlignHorizontalDistributeCenter size={14} />
              </FigmaIconButton>
              <FigmaIconButton
                title={t('designer.tools.distributeVertical')}
                aria-label={t('designer.tools.distributeVertical')}
                disabled={selectedCount < 3}
                onClick={() => distribute('vertical')}
              >
                <AlignVerticalDistributeCenter size={14} />
              </FigmaIconButton>
            </div>
            <div className={INSPECTOR_PAIR_CLASS}>
              {geometryField('x', 'X')}
              {geometryField('y', 'Y')}
              {geometryField('width', t('designer.multiEdit.width'))}
              {geometryField('height', t('designer.multiEdit.height'))}
              {geometryField('rotation', t('designer.multiEdit.rotation'))}
            </div>
            <ToggleControl
              label={t('designer.canvas.show')}
              value={allVisible}
              onChange={(checked) => patchAll({ visible: checked })}
            />
            <ToggleControl
              label={t('designer.canvas.lock')}
              value={allLocked}
              onChange={(checked) => patchAll({ locked: checked })}
            />
          </InspectorSection>

          <InspectorSection id="multi.shared" title={t('designer.multiEdit.shared')}>
            {fields.length === 0 && <p className="text-muted-foreground">{t('designer.multiEdit.noShared')}</p>}
            {fields.map((field) => {
              const label = humanize(field.key)
              if (field.kind === 'boolean')
                return (
                  <ToggleControl
                    key={field.key}
                    label={field.value === undefined ? `${label} (${t('designer.multiEdit.mixed')})` : label}
                    value={field.value === true}
                    onChange={(checked) => configAll({ [field.key]: checked })}
                  />
                )
              if (field.kind === 'color')
                return (
                  <ColorInput
                    key={`${field.key}:${String(field.value ?? '')}`}
                    label={label}
                    value={field.value === undefined ? '' : String(field.value)}
                    placeholder={t('designer.multiEdit.mixed')}
                    onValueChange={(value) => {
                      if (value.trim()) configAll({ [field.key]: value })
                    }}
                    className={INSPECTOR_FIELD_CLASS}
                    labelClassName={INSPECTOR_FIELD_LABEL_CLASS}
                  />
                )
              return (
                <Input
                  key={`${field.key}:${String(field.value ?? 'mixed')}`}
                  label={label}
                  inputMode={field.kind === 'number' ? 'decimal' : undefined}
                  defaultValue={field.value === undefined ? '' : String(field.value)}
                  placeholder={t('designer.multiEdit.mixed')}
                  onKeyDown={commitOnEnter}
                  onBlur={(event) => {
                    const text = event.target.value
                    if (field.kind === 'number') {
                      const next = Number(text)
                      if (text.trim() && Number.isFinite(next) && next !== field.value) configAll({ [field.key]: next })
                    } else if (text !== (field.value ?? '') && !(field.value === undefined && text === '')) {
                      configAll({ [field.key]: text })
                    }
                  }}
                  className={INSPECTOR_FIELD_CLASS}
                  labelClassName={INSPECTOR_FIELD_LABEL_CLASS}
                />
              )
            })}
          </InspectorSection>

          <InspectorSection id="multi.dataTools" title={t('designer.multiEdit.dataTools')}>
            {onBulkBinding && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-start gap-2"
                onClick={onBulkBinding}
              >
                <Link2 size={13} /> {t('designer.bulkBinding.open')}
              </Button>
            )}
            {onRepeatForTags && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-start gap-2"
                onClick={onRepeatForTags}
              >
                <LayoutGrid size={13} /> {t('designer.tagArray.open')}
              </Button>
            )}
            {onSaveComponent && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-start gap-2"
                onClick={onSaveComponent}
              >
                <Boxes size={13} /> {t('designer.symbols.save')}
              </Button>
            )}
          </InspectorSection>
        </InspectorCardList>
      </div>
    </div>
  )
})
