import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useProjectTags } from '@/features/tags/hooks'
import type { DesignerWidget, WidgetBinding, WidgetBindingType, WidgetConfig } from '@/features/widgets/types'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { cn } from '@/utils/cn'
import { TAG_TOKEN_CLASS_NAME } from '../../constants/inspector.constants'
import { bindTag } from '../../utils/binding.utils'
import { isBindingWritable, WRITABLE_CONTROL_TYPES } from '@/features/widgets/utils/binding-write.utils'
import { TagManagerDialog } from '../TagManagerDialog'
import { TagSearchCommand } from '../text-template/TagSearchCommand'
import { PropRow, SegmentedControl } from './InspectorControls'
import { TagTokenDetails } from './TagTokenDetails'
import { InspectorButton } from './InspectorButtons'

interface InlineTagBindingProps {
  widget: DesignerWidget
  /** Widget property fed by the tag, e.g. `value`. */
  property: string
  label: string
  projectId?: string
  onBindingsChange: (bindings: WidgetBinding[]) => void
  /** Offer read / write / two-way (inputs and switches). */
  showMode?: boolean
  /** Static value shown before the token while nothing is bound (e.g. `50`). */
  fallback?: string
}

/**
 * Binds one widget property to a tag from the Design tab: `{ + }` while
 * unbound, `{Tag0001}` once bound. Clicking the token opens the tag search or
 * the token menu (current value, data type, change, format, unbind).
 */
export function InlineTagBinding({
  widget,
  property,
  label,
  projectId,
  onBindingsChange,
  showMode,
  fallback,
}: InlineTagBindingProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [managerOpen, setManagerOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const query = useProjectTags(projectId)
  const tags = useMemo(
    () => (query.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId)),
    [projectId, query.data],
  )
  const binding = (widget.bindings ?? []).find((item) => item.property === property && item.tagId)
  const liveTag = binding ? tags.find((item) => item.id.toLowerCase() === binding.tagId?.toLowerCase()) : undefined
  const tag = liveTag ?? binding?.tag
  // Loaded list without the tag: it was deleted (the embedded summary may still show its old name).
  const missing = Boolean(binding && query.isSuccess && !liveTag)
  const transform = (binding?.transform ?? binding?.config ?? {}) as WidgetConfig
  const decimals = typeof transform.decimals === 'number' ? transform.decimals : null

  const updateBinding = (patch: Partial<WidgetBinding>) => {
    if (!binding) return
    onBindingsChange((widget.bindings ?? []).map((item) => (item === binding ? { ...item, ...patch } : item)))
  }

  const tokenText = binding ? `{${tag?.name ?? binding.tagId}}` : '{ + }'
  return (
    <PropRow label={label}>
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next && !binding && projectId) {
            setManagerOpen(true)
            return
          }
          setOpen(next)
          if (!next) setSearching(false)
        }}
      >
        <div className="flex h-7 min-w-0 flex-1 items-center gap-1 rounded-md border border-input/60 bg-field/40 px-2 text-xs">
          {!binding && fallback && <span className="truncate text-muted-foreground">{fallback}</span>}
          <SimpleTooltip
            content={missing ? t('designer.problems.missingTagNamed', { tag: tag?.name ?? binding?.tagId }) : undefined}
          >
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                aria-label={
                  missing
                    ? t('designer.problems.missingTagNamed', { tag: tag?.name ?? binding?.tagId })
                    : binding
                      ? t('designer.inspector.token.boundTo', { property: label, tag: tag?.name ?? binding.tagId })
                      : t('designer.inspector.token.bind', { property: label })
                }
                className={cn(
                  TAG_TOKEN_CLASS_NAME,
                  'h-auto min-w-0 truncate p-0 hover:bg-transparent active:scale-100',
                  missing && 'text-destructive line-through decoration-destructive/70 hover:decoration-destructive',
                )}
              >
                <span className="truncate">{tokenText}</span>
              </Button>
            </PopoverTrigger>
          </SimpleTooltip>
        </div>
        <PopoverContent className="w-72" side="left" align="start" aria-label={label}>
          {binding?.tagId && !searching ? (
            <TagTokenDetails
              tagId={binding.tagId}
              tag={tag}
              decimals={decimals}
              onDecimalsChange={(next) => {
                const rest: WidgetConfig = { ...transform }
                delete rest.decimals
                updateBinding({ transform: next === null ? rest : { ...rest, decimals: next }, config: undefined })
              }}
              onChangeTag={() => {
                if (projectId) {
                  setOpen(false)
                  setManagerOpen(true)
                } else setSearching(true)
              }}
              onUnbind={() => {
                onBindingsChange((widget.bindings ?? []).filter((item) => item !== binding))
                setOpen(false)
              }}
            >
              {showMode &&
                (() => {
                  const widgetType = widget.type.toUpperCase()
                  const isWritableType = WRITABLE_CONTROL_TYPES.includes(widgetType)
                  const isValueProp = property === 'value'
                  const tagAccess = (tag as { access?: string | null })?.access?.toUpperCase()
                  const isTagWritable = tagAccess === undefined || tagAccess === 'WRITE' || tagAccess === 'READ_WRITE'
                  const canWriteMode = isWritableType && isValueProp && isTagWritable

                  const writeDisabledReason =
                    !isWritableType || !isValueProp
                      ? t('designer.binding.writeNotSupported')
                      : !isTagWritable
                        ? t('designer.binding.tagReadOnly')
                        : undefined

                  const hasRulesOrFormat = !isBindingWritable(binding)

                  return (
                    <div className="flex flex-col gap-1">
                      <SegmentedControl<WidgetBindingType>
                        label={t('designer.properties.bindingModeShort')}
                        value={binding.bindingType ?? 'READ'}
                        options={[
                          { value: 'READ', label: t('designer.inspector.token.read') },
                          {
                            value: 'WRITE',
                            label: t('designer.inspector.token.write'),
                            disabled: !canWriteMode,
                            title: writeDisabledReason,
                          },
                          {
                            value: 'TWO_WAY',
                            label: t('designer.inspector.token.twoWay'),
                            disabled: !canWriteMode,
                            title: writeDisabledReason,
                          },
                        ]}
                        onChange={(bindingType) => updateBinding({ bindingType })}
                      />
                      {hasRulesOrFormat && (binding.bindingType === 'WRITE' || binding.bindingType === 'TWO_WAY') && (
                        <p className="text-3xs text-warning">{t('designer.binding.writeWithRules')}</p>
                      )}
                    </div>
                  )
                })()}
            </TagTokenDetails>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold">{t('designer.textTemplate.chooseTag')}</p>
              <TagSearchCommand
                tags={tags}
                loading={query.isLoading}
                error={query.error ? t('designer.textTemplate.loadTagsError') : null}
                onRetry={() => void query.refetch()}
                selectedTagId={binding?.tagId}
                onSelect={(picked) => {
                  onBindingsChange(bindTag(widget, picked.id, property, showMode ? 'TWO_WAY' : 'READ'))
                  setOpen(false)
                  setSearching(false)
                }}
              />
            </div>
          )}
        </PopoverContent>
      </Popover>
      {projectId && binding && (
        <InspectorButton type="button" onClick={() => setManagerOpen(true)}>
          {t('tagManager.change')}
        </InspectorButton>
      )}
      {projectId && (
        <TagManagerDialog
          projectId={projectId}
          open={managerOpen}
          onOpenChange={setManagerOpen}
          attachedTagIds={binding?.tagId ? [binding.tagId] : []}
          onPickTag={(picked) => {
            onBindingsChange(
              bindTag(widget, picked.id, property, binding?.bindingType ?? (showMode ? 'TWO_WAY' : 'READ')),
            )
            setManagerOpen(false)
          }}
        />
      )}
    </PropRow>
  )
}
