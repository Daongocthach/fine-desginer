import { useTranslation } from 'react-i18next'
import { GripVertical, Link2, Search } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { TAG_DRAG_MIME } from '../../constants/table-grid.constants'
import type { TableGridEditor } from '../../hooks/useTableGridEditor'

/** The project's variables: click to bind the selected cell, or drag one onto a cell. */
export function TableGridTagsPanel({ editor, projectId }: { editor: TableGridEditor; projectId?: string }) {
  const { t } = useTranslation()
  const { focusedRow, focusedBinding, tags, edits } = editor
  if (!projectId) return <p className="text-xs text-muted-foreground">{t('designer.tableGrid.noProjectTags')}</p>
  return (
    <>
      <p
        role="status"
        className={cn(
          'rounded-lg border px-2.5 py-2 text-xs',
          focusedRow
            ? 'border-primary/30 bg-primary/5 font-medium text-primary'
            : 'border-dashed border-border text-muted-foreground',
        )}
      >
        {focusedRow
          ? t('designer.tableGrid.bindTarget', { cell: editor.focusedCellLabel })
          : t('designer.tableGrid.bindNeedsCell')}
      </p>
      <Input
        value={tags.tagSearch}
        onChange={(event) => tags.setTagSearch(event.target.value)}
        placeholder={t('designer.tableGrid.searchTags')}
        aria-label={t('designer.tableGrid.searchTags')}
        startIcon={<Search size={12} />}
        className="h-8 text-xs"
      />
      {tags.tagsLoading ? (
        <p role="status" className="text-xs text-muted-foreground">
          {t('designer.tableGrid.loadingTags')}
        </p>
      ) : tags.tagsError ? (
        <p role="alert" className="text-xs text-destructive">
          {t('designer.tableGrid.loadTagsError')}
        </p>
      ) : (
        <ul
          aria-label={t('designer.tableGrid.tagsSection')}
          className="min-h-0 flex-1 space-y-0.5 overflow-y-auto rounded-lg border border-border p-1"
        >
          {tags.visibleTags.map((tag) => {
            const current = focusedBinding?.tagId === tag.id
            const used = tags.usedTagIds.has(tag.id)
            return (
              <li key={tag.id}>
                <SimpleTooltip content={t('designer.tableGrid.tagItemHint')}>
                  <Button
                    type="button"
                    variant="ghost"
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData(TAG_DRAG_MIME, tag.id)
                      event.dataTransfer.effectAllowed = 'copy'
                    }}
                    onClick={() => edits.bindFocused(tag.id, true)}
                    className={cn(
                      'h-auto w-full cursor-grab justify-start gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-normal transition-colors hover:bg-accent active:scale-100 active:cursor-grabbing',
                      current && 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary',
                    )}
                  >
                    <GripVertical size={11} aria-hidden="true" className="shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate font-mono">{tag.name}</span>
                    {tag.unit && <span className="shrink-0 text-3xs text-muted-foreground">{tag.unit}</span>}
                    {used && (
                      <Link2
                        size={11}
                        role="img"
                        aria-label={t('designer.tableGrid.tagUsed')}
                        className="shrink-0 text-primary"
                      />
                    )}
                  </Button>
                </SimpleTooltip>
              </li>
            )
          })}
          {tags.visibleTags.length === 0 && (
            <li className="px-2 py-3 text-center text-xs text-muted-foreground">{t('designer.tableGrid.noTags')}</li>
          )}
        </ul>
      )}
      <p className="text-2xs leading-snug text-muted-foreground">{t('designer.tableGrid.tagItemHint')}</p>
    </>
  )
}
