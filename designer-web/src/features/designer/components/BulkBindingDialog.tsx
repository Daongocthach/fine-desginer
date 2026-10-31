import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Switch } from '@/common/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { toast } from '@/common/components/ui/sonner'
import { useProjectTags } from '@/features/tags/hooks'
import type { WidgetBindingType } from '@/features/widgets/types'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { useDesignerStore, useDesignerStoreApi } from '../stores/designer.store'
import {
  bindablePropertiesOf,
  bindTag,
  filterTagsByPattern,
  orderWidgets,
  pairWidgetsWithTags,
  type WidgetOrder,
} from '../utils/binding.utils'
import { isContainer } from '../utils/widget-arrange.utils'

interface BulkBindingDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId?: string
}

type TagOrder = 'name' | 'address' | 'list'

const PREVIEW_ROWS = 50
const PREVIEW_HEAD_CLASS = 'h-auto px-3 py-1.5 text-xs font-medium normal-case tracking-normal'
const PREVIEW_CELL_CLASS = 'px-3 py-1'

const naturalCompare = (left: string, right: string) =>
  left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' })

/**
 * Binds many widgets to many tags in one step: the selected widgets (in
 * reading, layer or name order) are paired with the filtered tags in order,
 * e.g. 30 LEDs to Tag0001…Tag0030.
 */
export function BulkBindingDialog({ open, onOpenChange, projectId }: BulkBindingDialogProps) {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const selected = useDesignerStore(
    useShallow((state) =>
      state.widgets.filter((widget) => state.selectedIds.includes(widget.id) && !isContainer(widget)),
    ),
  )
  const tagsQuery = useProjectTags(projectId, open)
  const [widgetOrder, setWidgetOrder] = useState<WidgetOrder>('position')
  const [tagOrder, setTagOrder] = useState<TagOrder>('name')
  const [pattern, setPattern] = useState('')
  const [offset, setOffset] = useState(0)
  const [property, setProperty] = useState<string>('')
  const [mode, setMode] = useState<WidgetBindingType>('READ')
  const [rename, setRename] = useState(false)

  const properties = useMemo(() => {
    const lists = selected.map(bindablePropertiesOf)
    if (lists.length === 0) return []
    return lists.reduce((common, list) => common.filter((item) => list.includes(item)))
  }, [selected])
  const effectiveProperty = property && properties.includes(property) ? property : (properties[0] ?? 'value')

  const filtered = useMemo(() => {
    const projectTags = (tagsQuery.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId))
    const result = filterTagsByPattern(projectTags, pattern)
    const tags =
      tagOrder === 'list'
        ? result.tags
        : [...result.tags].sort((left, right) =>
            tagOrder === 'name'
              ? naturalCompare(left.name, right.name)
              : naturalCompare(left.address ?? '', right.address ?? ''),
          )
    return { tags: tags.slice(Math.max(0, offset)), error: result.error }
  }, [offset, pattern, projectId, tagOrder, tagsQuery.data])

  const ordered = useMemo(() => orderWidgets(selected, widgetOrder), [selected, widgetOrder])
  const pairs = useMemo(() => pairWidgetsWithTags(ordered, filtered.tags), [filtered.tags, ordered])

  const apply = () => {
    if (pairs.length === 0) return
    store.getState().actions.applyChanges({
      patches: pairs.map(({ widget, tag }) => ({
        id: widget.id,
        patch: {
          bindings: bindTag(widget, tag.id, effectiveProperty, mode),
          ...(rename ? { name: tag.name } : {}),
        },
      })),
    })
    toast.success(t('designer.bulkBinding.applied', { count: pairs.length }))
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(780px,calc(100dvh-32px))] w-[min(860px,calc(100vw-32px))] max-w-none overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('designer.bulkBinding.title')}</DialogTitle>
          <DialogDescription>{t('designer.bulkBinding.description')}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-3">
          <Select value={widgetOrder} onValueChange={(value) => setWidgetOrder(value as WidgetOrder)}>
            <SelectTrigger label={t('designer.bulkBinding.widgetOrder')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="position">{t('designer.bulkBinding.orderPosition')}</SelectItem>
              <SelectItem value="layer">{t('designer.bulkBinding.orderLayer')}</SelectItem>
              <SelectItem value="name">{t('designer.bulkBinding.orderName')}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={effectiveProperty} onValueChange={setProperty} disabled={properties.length === 0}>
            <SelectTrigger label={t('designer.properties.bindingProperty')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {properties.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={mode} onValueChange={(value) => setMode(value as WidgetBindingType)}>
            <SelectTrigger label={t('designer.properties.bindingModeShort')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="READ">{t('designer.properties.bindingRead')}</SelectItem>
              <SelectItem value="WRITE">{t('designer.properties.bindingWrite')}</SelectItem>
              <SelectItem value="TWO_WAY">{t('designer.properties.bindingTwoWay')}</SelectItem>
            </SelectContent>
          </Select>
          <Input
            label={t('designer.bulkBinding.tagFilter')}
            hint={t('designer.bulkBinding.tagFilterHint')}
            error={filtered.error ? t('designer.bulkBinding.invalidPattern') : undefined}
            placeholder="Tag0 · /^Area_A\\./"
            value={pattern}
            onChange={(event) => setPattern(event.target.value)}
            containerClassName="sm:col-span-1"
          />
          <Select value={tagOrder} onValueChange={(value) => setTagOrder(value as TagOrder)}>
            <SelectTrigger label={t('designer.bulkBinding.tagOrder')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="name">{t('designer.bulkBinding.tagOrderName')}</SelectItem>
              <SelectItem value="address">{t('designer.bulkBinding.tagOrderAddress')}</SelectItem>
              <SelectItem value="list">{t('designer.bulkBinding.tagOrderList')}</SelectItem>
            </SelectContent>
          </Select>
          <NumberInput
            label={t('designer.bulkBinding.skip')}
            hint={t('designer.bulkBinding.skipHint')}
            min={0}
            value={offset}
            onValueChange={setOffset}
          />
        </div>
        <Label className="flex items-center gap-2 font-normal leading-normal">
          <Switch checked={rename} onCheckedChange={setRename} aria-label={t('designer.bulkBinding.rename')} />
          {t('designer.bulkBinding.rename')}
        </Label>

        <p className="text-xs text-muted-foreground" role="status">
          {t('designer.bulkBinding.summary', {
            widgets: ordered.length,
            tags: filtered.tags.length,
            pairs: pairs.length,
          })}
        </p>
        {ordered.length === 0 && (
          <p className="text-xs text-destructive" role="alert">
            {t('designer.bulkBinding.noWidgets')}
          </p>
        )}
        {pairs.length > 0 && (
          <div className="max-h-64 overflow-auto rounded-lg border border-border">
            <Table wrapperClassName="overflow-visible" className="text-xs">
              <TableHeader className="sticky top-0 bg-muted">
                <TableRow className="hover:bg-transparent">
                  <TableHead className={PREVIEW_HEAD_CLASS}>#</TableHead>
                  <TableHead className={PREVIEW_HEAD_CLASS}>{t('designer.bulkBinding.widget')}</TableHead>
                  <TableHead className={PREVIEW_HEAD_CLASS}>{t('designer.properties.bindingTag')}</TableHead>
                  <TableHead className={PREVIEW_HEAD_CLASS}>{t('designer.bulkBinding.address')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pairs.slice(0, PREVIEW_ROWS).map(({ widget, tag }, index) => (
                  <TableRow key={widget.id}>
                    <TableCell className={`${PREVIEW_CELL_CLASS} font-mono text-muted-foreground`}>
                      {index + 1}
                    </TableCell>
                    <TableCell className={PREVIEW_CELL_CLASS}>{widget.name || widget.type}</TableCell>
                    <TableCell className={`${PREVIEW_CELL_CLASS} font-medium`}>{tag.name}</TableCell>
                    <TableCell className={`${PREVIEW_CELL_CLASS} font-mono text-muted-foreground`}>
                      {tag.address}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {pairs.length > PREVIEW_ROWS && (
              <p className="px-3 py-1.5 text-2xs text-muted-foreground">
                {t('designer.bulkBinding.more', { count: pairs.length - PREVIEW_ROWS })}
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" onClick={apply} disabled={pairs.length === 0}>
            {t('designer.bulkBinding.apply', { count: pairs.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
