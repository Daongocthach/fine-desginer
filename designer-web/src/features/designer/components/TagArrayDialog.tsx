import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { Settings2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { NumberInput } from '@/common/components/ui/number-input'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { Switch } from '@/common/components/ui/switch'
import { toast } from '@/common/components/ui/sonner'
import { useProjectTags } from '@/features/tags/hooks'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { useDesignerStore, useDesignerStoreApi } from '../stores/designer.store'
import { filterTagsByPattern } from '../utils/binding.utils'
import {
  createSymbolDefinition,
  generateTagArray,
  gridSize,
  TAG_PLACEHOLDERS,
  type SymbolDefinition,
} from '../utils/symbol.utils'
import { topLevelSelection } from '../utils/widget-arrange.utils'

interface TagArrayDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId?: string
  /** Template from the palette (a saved component) instead of the selection. */
  template?: { name: string; definition: SymbolDefinition } | null
}

/** Screens with more widgets than this get slow to edit and may exceed the save size limit. */
const LARGE_SCREEN_WIDGETS = 1500

const naturalCompare = (left: string, right: string) =>
  left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' })

/**
 * Repeats a template (the selection or a saved component) once per tag in a
 * grid, binding every copy to its tag. A dashboard of hundreds of tags is then
 * built from ordinary widgets that stay editable, instead of a custom widget.
 */
export function TagArrayDialog({ open, onOpenChange, projectId, template }: TagArrayDialogProps) {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const { screen, widgetCount, selectedIds } = useDesignerStore(
    useShallow((state) => ({
      screen: state.screen,
      widgetCount: state.widgets.length,
      selectedIds: state.selectedIds,
    })),
  )
  const tagsQuery = useProjectTags(projectId, open)
  const [pattern, setPattern] = useState('')
  const [skip, setSkip] = useState(0)
  const [limit, setLimit] = useState(0)
  const [columns, setColumns] = useState(0)
  const [gapX, setGapX] = useState(16)
  const [gapY, setGapY] = useState(16)
  const [replaceTemplate, setReplaceTemplate] = useState(true)

  // Read once per open: the dialog is modal, the selection cannot change meanwhile.
  const source = useMemo(() => {
    if (!open) return null
    if (template) return { definition: template.definition, origin: null, roots: [] as string[] }
    const { widgets } = store.getState()
    const roots = topLevelSelection(widgets, selectedIds)
    const definition = createSymbolDefinition(widgets, selectedIds)
    if (!definition || roots.length === 0) return null
    return {
      definition,
      origin: { x: Math.min(...roots.map((w) => w.x)), y: Math.min(...roots.map((w) => w.y)) },
      roots: roots.map((widget) => widget.id),
    }
  }, [open, selectedIds, store, template])

  const tags = useMemo(() => {
    const projectTags = (tagsQuery.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId))
    const result = filterTagsByPattern(projectTags, pattern)
    const sorted = [...result.tags].sort((left, right) => naturalCompare(left.name, right.name))
    const sliced = sorted.slice(Math.max(0, skip))
    return { tags: limit > 0 ? sliced.slice(0, limit) : sliced, error: result.error }
  }, [limit, pattern, projectId, skip, tagsQuery.data])

  const definition = source?.definition
  const keepTemplate = Boolean(source?.origin) && !replaceTemplate
  const autoColumns =
    definition && screen ? Math.max(1, Math.floor((screen.width + gapX) / (definition.width + gapX))) : 1
  const effectiveColumns = columns > 0 ? columns : autoColumns
  const origin = source?.origin ?? { x: 0, y: 0 }
  const cells = tags.tags.length + (keepTemplate ? 1 : 0)
  const grid = definition ? gridSize(cells, definition, { columns: effectiveColumns, gapX, gapY, origin }) : null
  const overflows = Boolean(
    grid && screen && (origin.x + grid.width > screen.width || origin.y + grid.height > screen.height),
  )
  const createdCount = definition ? definition.widgets.length * tags.tags.length : 0
  const resultingCount =
    widgetCount + createdCount - (keepTemplate || !source?.origin ? 0 : (definition?.widgets.length ?? 0))

  const apply = () => {
    if (!definition || !screen || tags.tags.length === 0) return
    const { widgets, actions } = store.getState()
    const baseZ = Math.max(0, ...widgets.map((widget) => widget.zIndex)) + 1
    const created = generateTagArray(
      definition,
      tags.tags,
      { columns: effectiveColumns, gapX, gapY, origin },
      screen.id,
      baseZ,
      keepTemplate ? 1 : 0,
    )
    const roots = created.filter((widget) => !widget.parentWidgetId).flatMap((widget) => (widget.id ? [widget.id] : []))
    actions.applyChanges({
      add: created,
      remove: source?.origin && replaceTemplate ? source.roots : [],
      select: roots,
    })
    toast.success(t('designer.tagArray.applied', { count: tags.tags.length }))
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-h-[85dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('designer.tagArray.title')}</DialogTitle>
          <DialogDescription className="sr-only">
            {t('designer.tagArray.description', { placeholders: TAG_PLACEHOLDERS.join(' ') })}
          </DialogDescription>
        </DialogHeader>
        {!definition ? (
          <p className="text-sm text-destructive" role="alert">
            {t('designer.tagArray.noTemplate')}
          </p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              {t('designer.tagArray.templateInfo', {
                name: template?.name ?? t('designer.tagArray.selection'),
                widgets: definition.widgets.length,
                width: definition.width,
                height: definition.height,
              })}
            </p>
            <div className="flex items-end gap-2">
              <Input
                label={t('designer.bulkBinding.tagFilter')}
                error={tags.error ? t('designer.bulkBinding.invalidPattern') : undefined}
                placeholder="Tag0 · /^Area_A\\./"
                value={pattern}
                onChange={(event) => setPattern(event.target.value)}
                containerClassName="min-w-0 flex-1"
              />
              <Popover>
                <PopoverTrigger asChild>
                  <Button type="button" variant="outline" size="icon-sm" aria-label={t('common.settings')}>
                    <Settings2 size={14} aria-hidden="true" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-80 space-y-3 p-3">
                  <div className="grid grid-cols-2 gap-3">
                    <NumberInput label={t('designer.bulkBinding.skip')} min={0} value={skip} onValueChange={setSkip} />
                    <NumberInput
                      label={t('designer.tagArray.limit')}
                      hint={t('designer.tagArray.limitHint')}
                      min={0}
                      value={limit}
                      onValueChange={setLimit}
                    />
                    <NumberInput
                      label={t('designer.tagArray.columns')}
                      hint={t('designer.tagArray.columnsHint', { count: autoColumns })}
                      min={0}
                      max={200}
                      value={columns}
                      onValueChange={setColumns}
                    />
                    <NumberInput
                      label={t('designer.tagArray.gapX')}
                      min={0}
                      value={gapX}
                      onValueChange={setGapX}
                      unit="px"
                    />
                    <NumberInput
                      label={t('designer.tagArray.gapY')}
                      min={0}
                      value={gapY}
                      onValueChange={setGapY}
                      unit="px"
                    />
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            {source?.origin && (
              <Label className="flex items-center gap-2 text-sm font-normal text-inherit">
                <Switch
                  checked={replaceTemplate}
                  onCheckedChange={setReplaceTemplate}
                  aria-label={t('designer.tagArray.replaceTemplate')}
                />
                {t('designer.tagArray.replaceTemplate')}
              </Label>
            )}
            <div className="space-y-1 text-xs" role="status">
              <p className="text-muted-foreground">
                {t('designer.tagArray.summary', {
                  tags: tags.tags.length,
                  widgets: createdCount,
                  columns: effectiveColumns,
                  width: grid?.width ?? 0,
                  height: grid?.height ?? 0,
                })}
              </p>
              {overflows && <p className="text-warning">{t('designer.tagArray.overflow')}</p>}
              {resultingCount > LARGE_SCREEN_WIDGETS && (
                <p className="text-warning">{t('designer.tagArray.large', { count: resultingCount })}</p>
              )}
            </div>
            {tags.tags.length > 0 && (
              <p className="truncate text-2xs text-muted-foreground">
                {tags.tags
                  .slice(0, 8)
                  .map((tag) => tag.name)
                  .join(', ')}
                {tags.tags.length > 8 ? ' …' : ''}
              </p>
            )}
          </>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" onClick={apply} disabled={!definition || tags.tags.length === 0}>
            {t('designer.tagArray.apply', { count: tags.tags.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
