import type { RefObject, Dispatch, SetStateAction, DragEvent, KeyboardEvent } from 'react'
import { GripVertical, Link2, Plus, Sparkles, Star, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Input } from '@/common/components/ui/input'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { cn } from '@/utils/cn'
import type { ProjectLanguage } from '../../types'
import { CELL_INPUT_CLASS, FOCUS_FRAME_CLASS, type GlossaryRow, type DropTarget } from './glossary-grid.utils'
import { isBlank } from './glossary-grid.utils'

interface GlossaryTableProps {
  gridRef: RefObject<HTMLTableElement | null>
  flush: () => void
  headerCell: string
  bodyCell: string
  allSelected: boolean
  selectedCount: number
  selectableRows: GlossaryRow[]
  setSelected: Dispatch<SetStateAction<ReadonlySet<number>>>
  languages: ProjectLanguage[]
  canEdit: boolean
  onSetDefaultLanguage?: (language: ProjectLanguage) => void
  onRemoveLanguage?: (language: ProjectLanguage) => void
  languagesPending: boolean
  dirty: boolean
  visibleRows: GlossaryRow[]
  keyErrors: Map<number, string | undefined>
  selected: ReadonlySet<number>
  translatingIds: ReadonlySet<number>
  searching: boolean
  flashId: number | null
  dragId: number | null
  dropTarget: DropTarget | null
  armedId: number | null
  setDragId: Dispatch<SetStateAction<number | null>>
  dragOver: (event: DragEvent<HTMLTableRowElement>, row: GlossaryRow) => void
  drop: (event: DragEvent<HTMLTableRowElement>) => void
  endDrag: () => void
  setArmedId: Dispatch<SetStateAction<number | null>>
  rowNumbers: Map<number, number>
  onAttachKey?: (key: string, texts: Record<string, string>) => void
  attachDisabledReason?: string
  changeRow: (id: number, change: (row: GlossaryRow) => GlossaryRow) => void
  moveFocus: (event: KeyboardEvent<HTMLInputElement>, rowIndex: number, column: number) => void
  targetLocales: string[]
  translateRows: (ids: ReadonlySet<number>) => Promise<void>
  deleteRows: (ids: ReadonlySet<number>) => void
}

export function GlossaryTable({
  gridRef,
  flush,
  headerCell,
  bodyCell,
  allSelected,
  selectedCount,
  selectableRows,
  setSelected,
  languages,
  canEdit,
  onSetDefaultLanguage,
  onRemoveLanguage,
  languagesPending,
  dirty,
  visibleRows,
  keyErrors,
  selected,
  translatingIds,
  searching,
  flashId,
  dragId,
  dropTarget,
  armedId,
  setDragId,
  dragOver,
  drop,
  endDrag,
  setArmedId,
  rowNumbers,
  onAttachKey,
  attachDisabledReason,
  changeRow,
  moveFocus,
  targetLocales,
  translateRows,
  deleteRows,
}: GlossaryTableProps) {
  const { t } = useTranslation()
  return (
    <div className="min-h-0 flex-1 overflow-auto bg-card">
      <Table
        onBlurCapture={flush}
        ref={gridRef}
        wrapperClassName="overflow-visible"
        className="w-max min-w-full border-separate border-spacing-0"
      >
        <TableHeader className="sticky top-0 z-20 [&_tr]:border-0">
          <TableRow className="border-0 hover:bg-transparent">
            <TableHead
              className={cn(headerCell, 'sticky left-0 z-30 w-[84px] min-w-[84px] px-2 [&:has([role=checkbox])]:pr-2')}
            >
              <div className="flex h-9 items-center gap-1">
                <span className="w-5" aria-hidden="true" />
                <span className="flex w-4 justify-center">
                  <Checkbox
                    aria-label={t('localization.glossary.selectAll')}
                    checked={allSelected ? true : selectedCount > 0 ? 'indeterminate' : false}
                    disabled={selectableRows.length === 0}
                    onCheckedChange={(checked) =>
                      setSelected(checked === true ? new Set(selectableRows.map((row) => row.id)) : new Set())
                    }
                  />
                </span>
                <span className="w-6" aria-hidden="true" />
              </div>
            </TableHead>
            <TableHead className={cn(headerCell, 'w-[220px] min-w-[220px]')}>
              {t('localization.glossary.keyLabel')}
            </TableHead>
            {languages.map((language) => (
              <TableHead key={language.locale} className={cn(headerCell, 'group/column w-[260px] min-w-[260px]')}>
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-semibold text-foreground">{language.displayName}</span>
                    <span className="shrink-0 font-mono text-3xs font-normal text-muted-foreground">
                      {language.locale}
                    </span>
                    {language.isDefault && (
                      <Badge
                        variant="active"
                        size="sm"
                        shape="pill"
                        className="h-4.5 px-1.5 text-3xs font-semibold tracking-wider"
                      >
                        {t('localization.defaultBadge')}
                      </Badge>
                    )}
                  </div>
                  {!language.isDefault && canEdit && (
                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover/column:opacity-100">
                      {onSetDefaultLanguage && (
                        <SimpleTooltip content={t('localization.setDefaultTitle', { name: language.displayName })}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="h-6 w-6 text-muted-foreground hover:bg-primary/10 hover:text-primary"
                            disabled={languagesPending || dirty}
                            onClick={() => onSetDefaultLanguage(language)}
                            aria-label={t('localization.setDefaultTitle', { name: language.displayName })}
                          >
                            <Star size={12} />
                          </Button>
                        </SimpleTooltip>
                      )}
                      {onRemoveLanguage && (
                        <SimpleTooltip content={t('localization.removeLanguageTitle', { name: language.displayName })}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="h-6 w-6 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            disabled={languagesPending}
                            onClick={() => onRemoveLanguage(language)}
                            aria-label={t('localization.removeLanguageTitle', { name: language.displayName })}
                          >
                            <Trash2 size={12} />
                          </Button>
                        </SimpleTooltip>
                      )}
                    </div>
                  )}
                </div>
              </TableHead>
            ))}
            <TableHead className={cn(headerCell, 'w-[88px] min-w-[88px] border-r-0 text-center')}>
              {t('localization.glossary.actions')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y-0">
          {visibleRows.map((row, rowIndex) => {
            const blank = isBlank(row)
            const label = row.key.trim() || '—'
            const error = keyErrors.get(row.id)
            const isSelected = selected.has(row.id)
            const translating = translatingIds.has(row.id)
            const dragLabel = searching
              ? t('localization.glossary.dragDisabled')
              : t('localization.glossary.dragHandle', { key: label })
            return (
              <TableRow
                key={row.id}
                data-row-id={row.id}
                className={cn(
                  'border-0 hover:bg-transparent',
                  isSelected ? '[&>td]:bg-primary/5' : 'hover:[&>td]:bg-muted/40',
                  flashId === row.id && '[&>td]:bg-info/10',
                  dragId === row.id && 'opacity-40',
                  dropTarget?.id === row.id &&
                    (dropTarget.position === 'before'
                      ? '[&>td]:shadow-[inset_0_2px_0_0_var(--color-primary)]'
                      : '[&>td]:shadow-[inset_0_-2px_0_0_var(--color-primary)]'),
                )}
                draggable={armedId === row.id && !blank}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move'
                  event.dataTransfer.setData('text/plain', String(row.id))
                  setDragId(row.id)
                }}
                onDragOver={(event) => dragOver(event, row)}
                onDrop={drop}
                onDragEnd={endDrag}
              >
                <TableCell
                  className={cn(bodyCell, 'sticky left-0 z-10 bg-card px-1.5 [&:has([role=checkbox])]:pr-1.5')}
                >
                  <div className="flex h-9 items-center gap-1">
                    {blank ? (
                      <span className="grid w-5 place-items-center">
                        <Plus size={14} className="text-muted-foreground/60" aria-hidden="true" />
                      </span>
                    ) : (
                      <>
                        <SimpleTooltip content={dragLabel}>
                          <span
                            role="button"
                            tabIndex={-1}
                            aria-label={dragLabel}
                            className={cn(
                              'grid h-7 w-5 place-items-center rounded text-muted-foreground/50',
                              canEdit && !searching
                                ? 'cursor-grab hover:bg-muted hover:text-foreground active:cursor-grabbing'
                                : 'cursor-not-allowed',
                            )}
                            onMouseDown={() => canEdit && !searching && setArmedId(row.id)}
                            onMouseUp={() => dragId === null && setArmedId(null)}
                          >
                            <GripVertical size={14} aria-hidden="true" />
                          </span>
                        </SimpleTooltip>
                        <span className="flex w-4 justify-center">
                          <Checkbox
                            aria-label={t('localization.glossary.selectRow', { key: label })}
                            checked={isSelected}
                            onCheckedChange={(checked) =>
                              setSelected((current) => {
                                const next = new Set(current)
                                if (checked === true) next.add(row.id)
                                else next.delete(row.id)
                                return next
                              })
                            }
                          />
                        </span>
                        <span className="w-6 text-right font-mono text-2xs text-muted-foreground">
                          {rowNumbers.get(row.id)}
                        </span>
                      </>
                    )}
                  </div>
                </TableCell>
                <SimpleTooltip content={error}>
                  <TableCell className={cn(bodyCell, FOCUS_FRAME_CLASS, error && 'bg-destructive/5')}>
                    <Input
                      data-cell={`${rowIndex}:0`}
                      aria-label={t('localization.glossary.keyLabel')}
                      aria-invalid={error ? true : undefined}
                      value={row.key}
                      placeholder={blank ? t('localization.glossary.newKeyPlaceholder') : undefined}
                      disabled={!canEdit}
                      onChange={(event) => changeRow(row.id, (current) => ({ ...current, key: event.target.value }))}
                      onKeyDown={(event) => moveFocus(event, rowIndex, 0)}
                      className={cn(
                        CELL_INPUT_CLASS,
                        'font-mono text-xs',
                        error && 'text-destructive',
                        onAttachKey && !blank && 'pr-9',
                      )}
                    />
                    {onAttachKey && !blank && !error && (
                      <SimpleTooltip
                        content={
                          attachDisabledReason ?? t('localization.glossary.attachTitle', { key: row.key.trim() })
                        }
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="absolute right-1 top-1 h-7 w-7 text-muted-foreground opacity-0 transition-opacity hover:bg-info/10 hover:text-info focus-visible:opacity-100 group-hover:opacity-100 disabled:pointer-events-auto"
                          disabled={Boolean(attachDisabledReason)}
                          aria-label={t('localization.glossary.attachAria', { key: row.key.trim() })}
                          onClick={() => onAttachKey(row.key.trim(), row.texts)}
                        >
                          <Link2 size={13} />
                        </Button>
                      </SimpleTooltip>
                    )}
                    {error && (
                      <span
                        className="pointer-events-none absolute right-0 top-0 size-0 border-l-[7px] border-t-[7px] border-l-transparent border-t-destructive"
                        aria-hidden="true"
                      />
                    )}
                  </TableCell>
                </SimpleTooltip>
                {languages.map((language, languageIndex) => (
                  <TableCell key={language.locale} className={cn(bodyCell, FOCUS_FRAME_CLASS)}>
                    <Input
                      data-cell={`${rowIndex}:${languageIndex + 1}`}
                      aria-label={t('localization.glossary.textLabel', { language: language.displayName })}
                      value={row.texts[language.locale] ?? ''}
                      disabled={!canEdit}
                      onChange={(event) =>
                        changeRow(row.id, (current) => ({
                          ...current,
                          texts: { ...current.texts, [language.locale]: event.target.value },
                        }))
                      }
                      onKeyDown={(event) => moveFocus(event, rowIndex, languageIndex + 1)}
                      className={CELL_INPUT_CLASS}
                    />
                  </TableCell>
                ))}
                <TableCell className={cn(bodyCell, 'border-r-0 px-1')}>
                  {!blank && (
                    <div className="flex h-9 items-center justify-center gap-0.5">
                      <SimpleTooltip content={t('localization.glossary.translateRow', { key: label })}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="h-7 w-7 text-muted-foreground hover:text-primary"
                          disabled={!canEdit || targetLocales.length === 0 || translating}
                          aria-label={t('localization.glossary.translateRow', { key: label })}
                          onClick={() => void translateRows(new Set([row.id]))}
                        >
                          {translating ? <Spinner size={13} className="size-[13px]" /> : <Sparkles size={13} />}
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content={t('localization.glossary.deleteAria', { key: label })}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          disabled={!canEdit}
                          aria-label={t('localization.glossary.deleteAria', { key: label })}
                          onClick={() => deleteRows(new Set([row.id]))}
                        >
                          <Trash2 size={13} />
                        </Button>
                      </SimpleTooltip>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
          {searching && visibleRows.length === 0 && (
            <TableRow className="border-0 hover:bg-transparent">
              <TableCell colSpan={languages.length + 3} className="p-8 text-center text-sm text-muted-foreground">
                {t('localization.noResults.title')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}
