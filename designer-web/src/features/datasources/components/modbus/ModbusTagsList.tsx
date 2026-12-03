import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { Tag, TagValueState } from '@/features/tags/types'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import type { Datasource } from '../../types'
import { ModbusEmptyTags } from './ModbusEmptyTags'
import { AREA_CHIP, conversionLabel, type DraftRow, type SortField, type TagRow } from './ModbusManagerDialog.utils'
import { LiveCells, ModbusTagRow } from './ModbusTagRow'

export interface ModbusSort {
  field: SortField
  dir: 'asc' | 'desc'
}

function SortHead({
  field,
  label,
  sort,
  onSort,
  className,
}: {
  field: SortField
  label: string
  sort: ModbusSort
  onSort: (field: SortField) => void
  className?: string
}) {
  const active = sort.field === field
  const Icon = active ? (sort.dir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown
  return (
    <TableHead
      className={cn('h-10 px-3', className)}
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      <Button
        type="button"
        variant="ghost"
        onClick={() => onSort(field)}
        className={cn(
          'h-auto gap-1 rounded-md p-0 text-[length:inherit] font-semibold text-muted-foreground hover:bg-transparent hover:text-foreground active:scale-100',
          active && 'text-foreground',
        )}
      >
        {label}
        <Icon aria-hidden="true" className={cn('size-3', !active && 'opacity-50')} />
      </Button>
    </TableHead>
  )
}

interface ModbusTagsListProps {
  query: {
    isLoading: boolean
    isError: boolean
    error: unknown
    refetch: () => unknown
  }
  projectId: string
  datasource: Datasource
  canEdit: boolean
  tags: readonly Tag[]
  drafts: DraftRow[]
  visible: TagRow[]
  values: Record<string, TagValueState> | undefined
  focusKey: string | null
  sort: ModbusSort
  search: string
  /** Trimmed, lower-cased search text. */
  searchQuery: string
  onSort: (field: SortField) => void
  onRead: () => void
  onDelete: (tag: Tag) => void
  onRowSaved: (rowKey: string) => void
  onRemoveDraft: (rowKey: string) => void
  onDirtyChange: (rowKey: string, dirty: boolean) => void
  registerSave: (rowKey: string, save: (() => Promise<boolean>) | null) => void
}

/** Loading / error / empty states, or the (editable) tag table. */
export function ModbusTagsList({
  query,
  projectId,
  datasource,
  canEdit,
  tags,
  drafts,
  visible,
  values,
  focusKey,
  sort,
  search,
  searchQuery,
  onSort,
  onRead,
  onDelete,
  onRowSaved,
  onRemoveDraft,
  onDirtyChange,
  registerSave,
}: ModbusTagsListProps) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const showTable = drafts.length > 0 || visible.length > 0
  return (
    <div className="flex min-h-0 flex-1 flex-col px-6 pb-2">
      {query.isLoading ? (
        <p role="status" className="p-10 text-center text-sm text-muted-foreground">
          {t('modbus.manager.loading')}
        </p>
      ) : query.isError ? (
        <div role="alert" className="p-10 text-center text-sm text-destructive">
          {getErrorMessage(query.error, t('modbus.manager.loadError'))}
          <div className="mt-3">
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
              {t('common.retry')}
            </Button>
          </div>
        </div>
      ) : tags.length === 0 && drafts.length === 0 ? (
        <ModbusEmptyTags canEdit={canEdit} onRead={onRead} />
      ) : !showTable ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          {searchQuery ? t('modbus.manager.noMatch', { search }) : t('modbus.manager.noMatchFilter')}
        </p>
      ) : (
        <Table className={canEdit ? 'min-w-[1080px]' : undefined}>
          <TableHeader className="sticky top-0 z-10 bg-card [&_tr]:bg-primary/10 [&_th]:text-xs [&_th]:font-medium [&_th]:tracking-normal [&_th]:normal-case">
            {canEdit ? (
              <TableRow className="hover:bg-transparent">
                <SortHead
                  field="name"
                  label={t('modbus.columns.name')}
                  sort={sort}
                  onSort={onSort}
                  className="min-w-40"
                />
                <SortHead
                  field="address"
                  label={t('modbus.columns.address')}
                  sort={sort}
                  onSort={onSort}
                  className="w-44 px-1.5"
                />
                <TableHead className="h-10 w-28 px-1.5">{t('modbus.columns.type')}</TableHead>
                <TableHead className="h-10 w-24 px-1.5">{t('modbus.columns.byteOrder')}</TableHead>
                <TableHead className="h-10 w-48 px-1.5">{t('modbus.columns.conversion')}</TableHead>
                <TableHead className="h-10 w-20 px-1.5">{t('modbus.columns.unit')}</TableHead>
                <SimpleTooltip content={t('modbus.tag.allowWrite')}>
                  <TableHead className="h-10 w-12 px-1.5 text-center">{t('modbus.columns.write')}</TableHead>
                </SimpleTooltip>
                <SortHead
                  field="value"
                  label={t('modbus.columns.value')}
                  sort={sort}
                  onSort={onSort}
                  className="w-32 text-right [&>button]:flex-row-reverse"
                />
                <TableHead className="h-10 w-32 px-3">{t('modbus.columns.quality')}</TableHead>
                <TableHead className="h-10 w-16 px-2">
                  <span className="sr-only">{t('modbus.columns.actions')}</span>
                </TableHead>
              </TableRow>
            ) : (
              <TableRow className="hover:bg-transparent">
                <SortHead field="name" label={t('modbus.columns.name')} sort={sort} onSort={onSort} />
                <SortHead
                  field="address"
                  label={t('modbus.columns.address')}
                  sort={sort}
                  onSort={onSort}
                  className="w-36"
                />
                <TableHead className="h-10 w-28 px-3">{t('modbus.columns.type')}</TableHead>
                <TableHead className="h-10 w-32 px-3">{t('modbus.columns.conversion')}</TableHead>
                <SortHead
                  field="value"
                  label={t('modbus.columns.value')}
                  sort={sort}
                  onSort={onSort}
                  className="w-36 text-right [&>button]:flex-row-reverse"
                />
                <TableHead className="h-10 w-36 px-3">{t('modbus.columns.quality')}</TableHead>
              </TableRow>
            )}
          </TableHeader>
          <TableBody>
            {canEdit &&
              drafts.map((draft) => (
                <ModbusTagRow
                  key={draft.key}
                  rowKey={draft.key}
                  projectId={projectId}
                  datasource={datasource}
                  tag={null}
                  draftValues={draft.values}
                  allTags={tags}
                  autoFocus={focusKey === draft.key}
                  onSaved={onRowSaved}
                  onRemoveDraft={onRemoveDraft}
                  onDelete={onDelete}
                  onDirtyChange={onDirtyChange}
                  registerSave={registerSave}
                />
              ))}
            {visible.map((row) =>
              canEdit ? (
                <ModbusTagRow
                  key={row.tag.id}
                  rowKey={row.tag.id}
                  projectId={projectId}
                  datasource={datasource}
                  tag={row.tag}
                  allTags={tags}
                  reading={values?.[row.tag.id]}
                  onSaved={onRowSaved}
                  onRemoveDraft={onRemoveDraft}
                  onDelete={onDelete}
                  onDirtyChange={onDirtyChange}
                  registerSave={registerSave}
                />
              ) : (
                <TableRow key={row.tag.id} className="border-border/70">
                  <TableCell className="max-w-0 px-3 py-2.5">
                    <SimpleTooltip content={row.tag.name}>
                      <span className="block truncate font-medium text-foreground">{row.tag.name}</span>
                    </SimpleTooltip>
                  </TableCell>
                  <TableCell className="px-3 py-2.5 whitespace-nowrap">
                    {row.area ? (
                      <span className="inline-flex items-center gap-1.5">
                        <SimpleTooltip content={t(`modbus.areas.${row.area}`)}>
                          <span
                            className={cn(
                              'inline-flex h-5 items-center rounded-md px-1.5 font-mono text-2xs font-semibold ring-1 ring-inset',
                              AREA_CHIP[row.area],
                            )}
                          >
                            {row.area}
                          </span>
                        </SimpleTooltip>
                        <span className="font-mono text-xs text-foreground tabular-nums">
                          {row.addressLabel.slice(row.area.length + 1)}
                        </span>
                      </span>
                    ) : (
                      <span className="font-mono text-xs">{row.tag.address}</span>
                    )}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-xs text-muted-foreground">{row.dataType}</TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-xs whitespace-nowrap text-muted-foreground">
                    {conversionLabel(row, language) || <span className="opacity-60">—</span>}
                  </TableCell>
                  <LiveCells reading={values?.[row.tag.id]} unit={row.tag.unit ?? undefined} />
                </TableRow>
              ),
            )}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
