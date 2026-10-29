import { useTranslation } from 'react-i18next'
import { Link2, MousePointerClick, Paintbrush } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { GRID_TAB_CLASS } from '../../constants/table-grid.constants'
import type { TableGridEditor } from '../../hooks/useTableGridEditor'
import type { GridSidePanel } from '../../types/table-grid.types'
import { TableStyleFields } from '../inspector/TableStyleFields'
import { TableGridCellSection } from './TableGridCellSection'
import { TableGridColumnSection } from './TableGridColumnSection'
import { TableGridTagsPanel } from './TableGridTagsPanel'

/** Side panel of the editor: selected cell & column, the project's variables and the table style. */
export function TableGridSidePanel({ editor, projectId }: { editor: TableGridEditor; projectId?: string }) {
  const { t } = useTranslation()
  const { tags, focusedColumn } = editor
  return (
    <aside className="flex min-h-0 flex-col border-t border-border bg-card lg:border-l lg:border-t-0">
      <Tabs
        value={tags.panel}
        onValueChange={(value) => tags.selectPanel(value as GridSidePanel)}
        className="min-h-0 flex-1"
      >
        <div className="flex h-11 shrink-0 items-center border-b border-border">
          <TabsList aria-label={t('designer.tableGrid.title')} className="grid h-full w-full grid-cols-3">
            <TabsTrigger value="cell" className={GRID_TAB_CLASS}>
              <MousePointerClick size={13} aria-hidden="true" />
              {t('designer.tableGrid.cellTab')}
            </TabsTrigger>
            <TabsTrigger value="tags" className={GRID_TAB_CLASS}>
              <Link2 size={13} aria-hidden="true" />
              {t('designer.tableGrid.tagsSection')}
            </TabsTrigger>
            <TabsTrigger value="style" className={GRID_TAB_CLASS}>
              <Paintbrush size={13} aria-hidden="true" />
              {t('designer.tableGrid.styleTab')}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="cell" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {focusedColumn && (
            <>
              <TableGridCellSection editor={editor} projectId={projectId} />
              <TableGridColumnSection editor={editor} column={focusedColumn} />
            </>
          )}
        </TabsContent>

        <TabsContent value="tags" className="flex min-h-0 flex-1 flex-col gap-2.5 p-4">
          <TableGridTagsPanel editor={editor} projectId={projectId} />
        </TabsContent>

        <TabsContent value="style" className="min-h-0 flex-1 overflow-y-auto p-4">
          <TableStyleFields
            compact
            config={editor.viewConfig}
            onConfigChange={(patch) => editor.draft.updateConfig(patch)}
          />
        </TabsContent>
      </Tabs>
    </aside>
  )
}
