import { useTranslation } from 'react-i18next'
import { Download, RotateCcw, Unlink } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { GRID_PANEL_CARD_CLASS, GRID_SECTION_TITLE_CLASS } from '../../constants/table-grid.constants'
import type { TableGridEditor } from '../../hooks/useTableGridEditor'
import { ColorControl } from '../inspector/InspectorControls'
import { TagPicker } from '../TagPicker'

/** Selected cell: its variable (body cells) and its own text / background colors. */
export function TableGridCellSection({ editor, projectId }: { editor: TableGridEditor; projectId?: string }) {
  const { t } = useTranslation()
  const { focus, focusedRow, focusedBinding, focusedKey, focusedOverrides, tags, edits } = editor
  return (
    <section className={GRID_PANEL_CARD_CLASS} aria-label={t('designer.tableGrid.cellSection')}>
      <div className="flex items-center justify-between gap-2">
        <h3 className={GRID_SECTION_TITLE_CLASS}>{t('designer.tableGrid.cellSection')}</h3>
        <span
          role="status"
          className="min-w-0 truncate rounded-md bg-primary/10 px-2 py-0.5 text-2xs font-medium text-primary"
        >
          {editor.focusedCellLabel}
        </span>
      </div>
      {focusedRow ? (
        tags.tagsEnabled ? (
          <div className="flex items-end gap-1">
            <TagPicker
              key={`${focus.row}:${focus.column}:${focusedBinding?.tagId ?? ''}`}
              tags={tags.tags}
              value={focusedBinding?.tagId}
              label={t('designer.tableGrid.cellTag')}
              disabled={tags.tagsLoading}
              className="min-w-0 flex-1"
              onChange={(tagId) => edits.bindFocused(tagId)}
            />
            <SimpleTooltip content={t('designer.tableGrid.unbind')}>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={!focusedBinding}
                onClick={() => edits.unbindAt(focus.row, focus.column)}
                aria-label={t('designer.tableGrid.unbind')}
              >
                <Unlink size={13} />
              </Button>
            </SimpleTooltip>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            disabled={!projectId}
            onClick={tags.requestTags}
          >
            <Download size={13} aria-hidden="true" /> {t('designer.tableGrid.loadTags')}
          </Button>
        )
      ) : (
        <p className="text-xs text-muted-foreground">{t('designer.tableGrid.headerNoTag')}</p>
      )}
      {focusedKey && (
        <>
          <ColorControl
            label={t('designer.tableGrid.cellTextColor')}
            value={typeof focusedOverrides.color === 'string' ? focusedOverrides.color : editor.defaultTextColor}
            onChange={(color) => editor.setCellStyle({ color })}
          />
          <ColorControl
            label={t('designer.tableGrid.cellBackground')}
            value={
              typeof focusedOverrides.background === 'string' ? focusedOverrides.background : editor.defaultBackground
            }
            onChange={(background) => editor.setCellStyle({ background })}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full gap-1.5"
            disabled={focusedOverrides.color === undefined && focusedOverrides.background === undefined}
            onClick={() => editor.setCellStyle({ color: undefined, background: undefined })}
          >
            <RotateCcw size={12} aria-hidden="true" />
            {t('designer.tableGrid.resetCellColors')}
          </Button>
        </>
      )}
    </section>
  )
}
