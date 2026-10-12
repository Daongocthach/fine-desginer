import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Cpu,
  PencilLine,
  Plus,
  ScanSearch,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { toast } from '@/common/components/ui/sonner'
import { useDeleteTag, useProjectTags, useTagValues } from '@/features/tags/hooks'
import type { Tag } from '@/features/tags/types'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { MODBUS_AREAS, type ModbusArea } from '../../constants/modbus.constants'
import { useModbusTest, useModbusTestResult } from '../../hooks/useModbus'
import { useModbusStatusView } from '../../hooks/useModbusStatus'
import type { Datasource } from '../../types'
import {
  formatModbusTime,
  formatModbusValue,
  modbusApiErrorMessage,
  modbusQualityLabel,
  modbusQualityTone,
} from '../../utils/modbus-messages.utils'
import {
  isModbusDataType,
  modbusConfigOf,
  modbusEndpointLabel,
  modbusRangeLabel,
  modbusTagDecoding,
  parseModbusAddress,
} from '../../utils/modbus.utils'
import { ModbusRegisterReader } from './ModbusRegisterReader'
import { ModbusStatusBadge } from './ModbusStatusBadge'
import { ModbusTagPanel } from './ModbusTagPanel'
import { ModbusTestResultView } from './ModbusTestResultView'

export type ModbusManagerTab = 'tags' | 'reader'

type SortField = 'name' | 'address' | 'value'
type AreaFilter = 'ALL' | ModbusArea
/** Side panel: closed, adding a tag, or editing one. */
type PanelState = { mode: 'closed' } | { mode: 'add' } | { mode: 'edit'; tagId: string }

const AREA_CHIP: Record<ModbusArea, string> = {
  HR: 'bg-blue-500/10 text-blue-700 ring-blue-500/20 dark:text-blue-300',
  IR: 'bg-violet-500/10 text-violet-700 ring-violet-500/20 dark:text-violet-300',
  CO: 'bg-amber-500/10 text-amber-700 ring-amber-500/20 dark:text-amber-300',
  DI: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/20 dark:text-emerald-300',
}

const QUALITY_DOT = {
  good: 'bg-emerald-500',
  uncertain: 'bg-amber-500',
  bad: 'bg-rose-500',
  none: 'bg-muted-foreground/40',
} as const

const QUALITY_TEXT = {
  good: 'text-emerald-700 dark:text-emerald-300',
  uncertain: 'text-amber-700 dark:text-amber-300',
  bad: 'text-rose-700 dark:text-rose-300',
  none: 'text-muted-foreground',
} as const

interface TagRow {
  tag: Tag
  area: ModbusArea | null
  offset: number
  addressLabel: string
  dataType: string
  scale: number
  valueOffset: number
}

function toTagRow(tag: Tag): TagRow {
  const address = parseModbusAddress(tag.address)
  const dataType = tag.dataType.toUpperCase()
  const decoding = modbusTagDecoding(tag.config)
  return {
    tag,
    area: address?.area ?? null,
    offset: address?.offset ?? 0,
    addressLabel: address
      ? modbusRangeLabel(address.area, address.offset, isModbusDataType(dataType) ? dataType : 'INT16')
      : tag.address,
    dataType,
    scale: decoding.scale,
    valueOffset: decoding.valueOffset,
  }
}

/** "× 0,1 − 2"; empty when the raw value is used as is. */
function conversionLabel(row: TagRow, locale: string): string {
  if (row.dataType === 'BOOL' || (row.scale === 1 && row.valueOffset === 0)) return ''
  const format = (value: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }).format(value)
  const parts: string[] = []
  if (row.scale !== 1) parts.push(`× ${format(row.scale)}`)
  if (row.valueOffset !== 0) parts.push(`${row.valueOffset < 0 ? '−' : '+'} ${format(Math.abs(row.valueOffset))}`)
  return parts.join(' ')
}

interface ModbusManagerDialogProps {
  datasource: Datasource | null
  projectId: string
  canEdit: boolean
  initialTab?: ModbusManagerTab
  onClose: () => void
  onConfigure?: (datasource: Datasource) => void
  /** Called after a tag was deleted, e.g. to drop its bindings from the open screen. */
  onTagDeleted?: (tagId: string) => void
}

/**
 * Modbus manager: live tag list with a side panel to add or edit one tag,
 * and a register reader to create many tags from a range read on the PLC.
 */
export function ModbusManagerDialog({ datasource, onClose, ...props }: ModbusManagerDialogProps) {
  return (
    <Dialog open={datasource !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[760px] max-h-[92dvh] w-[1180px] max-w-[96vw] flex-col gap-0 overflow-hidden rounded-2xl border border-border bg-background p-0 shadow-2xl sm:max-w-[96vw]"
      >
        {datasource && <ManagerBody key={datasource.id} datasource={datasource} onClose={onClose} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function ManagerBody({
  datasource,
  projectId,
  canEdit,
  initialTab = 'tags',
  onClose,
  onConfigure,
  onTagDeleted,
}: Omit<ModbusManagerDialogProps, 'datasource'> & { datasource: Datasource }) {
  const { t, i18n } = useTranslation()
  const config = modbusConfigOf(datasource)
  const [view, setView] = useState<ModbusManagerTab>(initialTab)
  const [search, setSearch] = useState('')
  const [areaFilter, setAreaFilter] = useState<AreaFilter>('ALL')
  const [sort, setSort] = useState<{ field: SortField; dir: 'asc' | 'desc' }>({ field: 'name', dir: 'asc' })
  const [panel, setPanel] = useState<PanelState>({ mode: 'closed' })
  const [panelDirty, setPanelDirty] = useState(false)
  const [pendingPanel, setPendingPanel] = useState<PanelState | null>(null)
  const [deleting, setDeleting] = useState<Tag | null>(null)

  const tagsQuery = useProjectTags(projectId)
  const tags = useMemo(
    () =>
      (tagsQuery.data ?? [])
        .filter((tag) => tag.datasourceId === datasource.id)
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
    [datasource.id, tagsQuery.data],
  )
  const rows = useMemo(() => tags.map(toTagRow), [tags])
  const tagIds = useMemo(() => tags.map((tag) => tag.id), [tags])
  const values = useTagValues(projectId, { mode: 'live', consumer: 'designer', tagIds, enabled: view === 'tags' })
  const snapshot = values.data
  const connectionError = snapshot?.errors.find((error) => error.datasourceId === datasource.id)?.message

  const test = useModbusTest(projectId)
  const stored = useModbusTestResult(projectId, datasource.id)
  const status = useModbusStatusView(datasource, stored.data, test.isPending)
  const [testOpen, setTestOpen] = useState(false)
  const runTest = () => {
    setTestOpen(true)
    test.mutate({ datasourceId: datasource.id })
  }

  const deleteTag = useDeleteTag()

  const areaCounts = useMemo(() => {
    const counts: Record<ModbusArea, number> = { CO: 0, DI: 0, HR: 0, IR: 0 }
    for (const row of rows) if (row.area) counts[row.area] += 1
    return counts
  }, [rows])

  const query = search.trim().toLowerCase()
  const visible = useMemo(() => {
    const filtered = rows.filter(
      (row) =>
        (areaFilter === 'ALL' || row.area === areaFilter) &&
        (!query ||
          row.tag.name.toLowerCase().includes(query) ||
          row.tag.address.toLowerCase().includes(query) ||
          row.addressLabel.toLowerCase().includes(query)),
    )
    const areaRank = (area: ModbusArea | null) => (area ? MODBUS_AREAS.indexOf(area) : -1)
    const numeric = (value: unknown) => (typeof value === 'number' ? value : typeof value === 'boolean' ? +value : NaN)
    return filtered.sort((a, b) => {
      let comp: number
      if (sort.field === 'name') comp = a.tag.name.localeCompare(b.tag.name)
      else if (sort.field === 'address') comp = areaRank(a.area) - areaRank(b.area) || a.offset - b.offset
      else {
        const va = numeric(snapshot?.values[a.tag.id]?.value)
        const vb = numeric(snapshot?.values[b.tag.id]?.value)
        // Tags without a reading go last in both directions.
        if (Number.isNaN(va) || Number.isNaN(vb)) return Number.isNaN(va) ? (Number.isNaN(vb) ? 0 : 1) : -1
        comp = va - vb
      }
      return sort.dir === 'asc' ? comp : -comp
    })
  }, [areaFilter, query, rows, snapshot, sort])

  const toggleSort = (field: SortField) =>
    setSort((current) =>
      current.field === field ? { field, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { field, dir: 'asc' },
    )

  /** Opens another panel, asking first when the current form has unsaved changes. */
  const requestPanel = (next: PanelState) => {
    if (panel.mode !== 'closed' && panelDirty) setPendingPanel(next)
    else setPanel(next)
  }
  const editingTag = panel.mode === 'edit' ? (tags.find((tag) => tag.id === panel.tagId) ?? null) : null
  const panelOpen = panel.mode === 'add' || (panel.mode === 'edit' && editingTag !== null)
  const otherTags = useMemo(() => tags.filter((tag) => tag.id !== editingTag?.id), [editingTag?.id, tags])

  const confirmDelete = async () => {
    if (!deleting) return
    const id = deleting.id
    try {
      await deleteTag.mutateAsync({ id, projectId })
      onTagDeleted?.(id)
      if (panel.mode === 'edit' && panel.tagId === id) setPanel({ mode: 'closed' })
      setDeleting(null)
      toast.success(t('designer.dataTab.toast.deleted'))
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.dataTab.toast.deleteFailed')))
    }
  }

  const sortHeader = (field: SortField, label: string, className?: string) => {
    const active = sort.field === field
    const Icon = active ? (sort.dir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown
    return (
      <TableHead
        className={cn('h-10 px-3', className)}
        aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
      >
        <button
          type="button"
          onClick={() => toggleSort(field)}
          className={cn(
            'inline-flex cursor-pointer items-center gap-1 rounded-md uppercase transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            active && 'text-foreground',
          )}
        >
          {label}
          <Icon aria-hidden="true" className={cn('size-3', !active && 'opacity-50')} />
        </button>
      </TableHead>
    )
  }

  const lastUpdate = snapshot?.timestamp ? formatModbusTime(snapshot.timestamp, i18n.language) : null

  return (
    <>
      <DialogDescription className="sr-only">{t('modbus.manager.description')}</DialogDescription>

      {/* Header */}
      <header className="shrink-0 border-b border-border px-5 pt-4 pb-3">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20 ring-inset">
              <Cpu className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <DialogTitle className="truncate text-base font-semibold text-foreground" title={datasource.name}>
                  {datasource.name}
                </DialogTitle>
                <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-muted-foreground">
                  MODBUS TCP
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                <span className="font-mono">{modbusEndpointLabel(datasource)}</span>
                <span aria-hidden="true"> · </span>
                {t('modbus.form.unitShort', { unitId: config.unitId })}
                <span aria-hidden="true"> · </span>
                {t('modbus.manager.pollEvery', { ms: config.pollIntervalMs })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ModbusStatusBadge kind={status.kind} label={status.label} className="h-8 px-3" />
            <Button type="button" variant="outline" size="sm" onClick={runTest} disabled={test.isPending}>
              <Activity className={cn('size-4', test.isPending && 'animate-pulse')} aria-hidden="true" />
              {t('modbus.manager.test')}
            </Button>
            {canEdit && onConfigure && (
              <Button type="button" variant="outline" size="sm" onClick={() => onConfigure(datasource)}>
                <Settings2 className="size-4" aria-hidden="true" />
                {t('modbus.manager.configure')}
              </Button>
            )}
            <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label={t('common.close')}>
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {testOpen && (
          <div className="relative mt-3">
            <ModbusTestResultView status={status} config={config} className="pr-10" />
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setTestOpen(false)}
              aria-label={t('modbus.manager.hideTest')}
              className="absolute top-1.5 right-1.5 text-muted-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
            {test.error && (
              <p role="alert" className="mt-1.5 text-xs text-destructive">
                {modbusApiErrorMessage(t, test.error, t('modbus.test.failed'))}
              </p>
            )}
          </div>
        )}
      </header>

      <Tabs
        value={view}
        onValueChange={(next) => setView(next as ModbusManagerTab)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList aria-label={t('modbus.manager.tabs')} className="shrink-0 gap-5 border-b border-border px-5">
          <TabsTrigger
            value="tags"
            className="-mb-px h-10 border-b-2 border-transparent text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground"
          >
            {t('modbus.manager.tabTags')}
            <span className="rounded-full bg-muted px-1.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
              {tags.length}
            </span>
          </TabsTrigger>
          <TabsTrigger
            value="reader"
            className="-mb-px h-10 border-b-2 border-transparent text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground"
          >
            <ScanSearch className="size-4" aria-hidden="true" />
            {t('modbus.manager.tabReader')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tags" className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            {/* Toolbar */}
            <div className="flex shrink-0 flex-wrap items-center gap-2 px-5 py-3">
              {rows.length > 0 && (
                <>
                  <Input
                    aria-label={t('modbus.manager.search')}
                    placeholder={t('modbus.manager.search')}
                    startIcon={<Search className="size-4 text-muted-foreground" aria-hidden="true" />}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    containerClassName="w-64"
                  />
                  <div
                    role="radiogroup"
                    aria-label={t('modbus.manager.filterArea')}
                    className="flex h-9 items-center gap-0.5 rounded-xl bg-muted/60 p-1"
                  >
                    {(['ALL', ...MODBUS_AREAS] as const).map((item) => {
                      const active = areaFilter === item
                      const count = item === 'ALL' ? rows.length : areaCounts[item]
                      if (item !== 'ALL' && count === 0) return null
                      return (
                        <Button
                          key={item}
                          type="button"
                          variant="ghost"
                          role="radio"
                          aria-checked={active}
                          title={item === 'ALL' ? undefined : t(`modbus.areas.${item}`)}
                          onClick={() => setAreaFilter(item)}
                          className={cn(
                            'h-7 gap-1.5 rounded-lg px-2.5 text-xs font-medium shadow-none',
                            active
                              ? 'bg-background text-foreground shadow-xs hover:bg-background'
                              : 'text-muted-foreground hover:bg-transparent hover:text-foreground',
                          )}
                        >
                          {item === 'ALL' ? t('modbus.manager.filterAll') : <span className="font-mono">{item}</span>}
                          <span className="text-[11px] text-muted-foreground tabular-nums">{count}</span>
                        </Button>
                      )
                    })}
                  </div>
                </>
              )}
              {canEdit && (
                <Button type="button" className="ml-auto" onClick={() => requestPanel({ mode: 'add' })}>
                  <Plus className="size-4" aria-hidden="true" />
                  {t('modbus.manager.addTag')}
                </Button>
              )}
            </div>

            {connectionError && (
              <p
                role="alert"
                className="mx-5 mb-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {connectionError}
              </p>
            )}

            {/* List */}
            <div className="min-h-0 flex-1 overflow-auto px-5">
              {tagsQuery.isLoading ? (
                <p role="status" className="p-10 text-center text-sm text-muted-foreground">
                  {t('modbus.manager.loading')}
                </p>
              ) : tagsQuery.isError ? (
                <div role="alert" className="p-10 text-center text-sm text-destructive">
                  {getErrorMessage(tagsQuery.error, t('modbus.manager.loadError'))}
                  <div className="mt-3">
                    <Button type="button" variant="outline" size="sm" onClick={() => void tagsQuery.refetch()}>
                      {t('common.retry')}
                    </Button>
                  </div>
                </div>
              ) : tags.length === 0 ? (
                <EmptyTags
                  canEdit={canEdit}
                  onAdd={() => requestPanel({ mode: 'add' })}
                  onRead={() => setView('reader')}
                />
              ) : visible.length === 0 ? (
                <p className="p-10 text-center text-sm text-muted-foreground">
                  {query ? t('modbus.manager.noMatch', { search }) : t('modbus.manager.noMatchFilter')}
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-border">
                  <Table wrapperClassName="overflow-visible">
                    <TableHeader className="sticky top-0 z-10 bg-muted/70 backdrop-blur">
                      <TableRow className="hover:bg-transparent">
                        {sortHeader('name', t('modbus.columns.name'))}
                        {sortHeader('address', t('modbus.columns.address'), 'w-36')}
                        {!panelOpen && <TableHead className="h-10 w-28 px-3">{t('modbus.columns.type')}</TableHead>}
                        {!panelOpen && (
                          <TableHead className="h-10 w-32 px-3">{t('modbus.columns.conversion')}</TableHead>
                        )}
                        {sortHeader('value', t('modbus.columns.value'), 'w-36 text-right [&>button]:flex-row-reverse')}
                        <TableHead className="h-10 w-36 px-3">{t('modbus.columns.quality')}</TableHead>
                        <TableHead className="h-10 w-20 px-3">
                          <span className="sr-only">{t('modbus.columns.actions')}</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visible.map((row) => {
                        const { tag } = row
                        const reading = snapshot?.values[tag.id]
                        const tone = modbusQualityTone(reading?.quality)
                        const selected = panel.mode === 'edit' && panel.tagId === tag.id
                        const conversion = conversionLabel(row, i18n.language)
                        const hasValue = reading?.value !== undefined && reading?.value !== null
                        return (
                          <TableRow
                            key={tag.id}
                            data-state={selected ? 'selected' : undefined}
                            onClick={canEdit ? () => requestPanel({ mode: 'edit', tagId: tag.id }) : undefined}
                            className={cn(
                              'border-border/70',
                              canEdit && 'cursor-pointer',
                              selected && 'bg-primary/5 hover:bg-primary/10',
                            )}
                          >
                            <TableCell className="max-w-0 px-3 py-2.5">
                              <span className="block truncate font-medium text-foreground" title={tag.name}>
                                {tag.name}
                              </span>
                            </TableCell>
                            <TableCell className="px-3 py-2.5 whitespace-nowrap">
                              {row.area ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <span
                                    className={cn(
                                      'inline-flex h-5 items-center rounded-md px-1.5 font-mono text-[11px] font-semibold ring-1 ring-inset',
                                      AREA_CHIP[row.area],
                                    )}
                                    title={t(`modbus.areas.${row.area}`)}
                                  >
                                    {row.area}
                                  </span>
                                  <span className="font-mono text-xs text-foreground tabular-nums">
                                    {row.addressLabel.slice(row.area.length + 1)}
                                  </span>
                                </span>
                              ) : (
                                <span className="font-mono text-xs">{tag.address}</span>
                              )}
                            </TableCell>
                            {!panelOpen && (
                              <TableCell className="px-3 py-2.5 font-mono text-xs text-muted-foreground">
                                {row.dataType}
                              </TableCell>
                            )}
                            {!panelOpen && (
                              <TableCell className="px-3 py-2.5 font-mono text-xs whitespace-nowrap text-muted-foreground">
                                {conversion || <span className="opacity-60">—</span>}
                              </TableCell>
                            )}
                            <TableCell className="px-3 py-2.5 text-right whitespace-nowrap">
                              <span
                                className={cn(
                                  'font-mono tabular-nums',
                                  hasValue ? 'font-semibold text-foreground' : 'text-muted-foreground',
                                )}
                              >
                                {formatModbusValue(reading?.value, i18n.language)}
                              </span>
                              {tag.unit && hasValue && (
                                <span className="ml-1 text-xs text-muted-foreground">{tag.unit}</span>
                              )}
                            </TableCell>
                            <TableCell className="px-3 py-2.5">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap',
                                  QUALITY_TEXT[tone],
                                )}
                              >
                                <span
                                  aria-hidden="true"
                                  className={cn('size-2 shrink-0 rounded-full', QUALITY_DOT[tone])}
                                />
                                {modbusQualityLabel(t, reading?.quality)}
                              </span>
                            </TableCell>
                            <TableCell className="px-2 py-1.5">
                              {canEdit && (
                                <div className="flex items-center justify-end gap-0.5 opacity-60 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label={t('modbus.manager.editTag', { name: tag.name })}
                                    title={t('common.edit')}
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      requestPanel({ mode: 'edit', tagId: tag.id })
                                    }}
                                    className="text-muted-foreground hover:text-foreground"
                                  >
                                    <PencilLine className="size-3.5" aria-hidden="true" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label={t('modbus.manager.deleteTag', { name: tag.name })}
                                    title={t('common.delete')}
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      setDeleting(tag)
                                    }}
                                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                  >
                                    <Trash2 className="size-3.5" aria-hidden="true" />
                                  </Button>
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>

            {/* Status bar */}
            <footer className="flex shrink-0 items-center justify-between gap-3 px-5 py-2.5 text-[11px] text-muted-foreground">
              <span className="tabular-nums">
                {visible.length === rows.length
                  ? t('modbus.manager.count', { count: rows.length })
                  : t('modbus.manager.countFiltered', { shown: visible.length, count: rows.length })}
              </span>
              {lastUpdate && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                  {t('modbus.manager.updatedAt', { time: lastUpdate })}
                </span>
              )}
            </footer>
          </div>

          {panelOpen && (
            <aside
              aria-label={t('modbus.tag.panelLabel')}
              className="flex w-[400px] max-w-[45%] shrink-0 flex-col border-l border-border bg-muted/20"
            >
              <ModbusTagPanel
                key={panel.mode === 'edit' ? panel.tagId : 'new'}
                projectId={projectId}
                datasource={datasource}
                tag={editingTag}
                otherTags={otherTags}
                canEdit={canEdit}
                onClose={() => requestPanel({ mode: 'closed' })}
                onSaved={(saved) => {
                  setPanelDirty(false)
                  setPanel(panel.mode === 'add' ? { mode: 'closed' } : { mode: 'edit', tagId: saved.id })
                }}
                onDirtyChange={setPanelDirty}
              />
            </aside>
          )}
        </TabsContent>

        <TabsContent value="reader" className="flex min-h-0 flex-1 flex-col">
          <ModbusRegisterReader
            projectId={projectId}
            datasource={datasource}
            existingTags={tags}
            canEdit={canEdit}
            onCreated={() => setView('tags')}
          />
        </TabsContent>
      </Tabs>

      <AlertDialog open={pendingPanel !== null} onOpenChange={(open) => !open && setPendingPanel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('modbus.unsaved.title')}</AlertDialogTitle>
            <AlertDialogDescription>{t('modbus.unsaved.description')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('modbus.unsaved.keep')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingPanel) setPanel(pendingPanel)
                setPanelDirty(false)
                setPendingPanel(null)
              }}
            >
              {t('modbus.unsaved.discard')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('designer.dataTab.deleteTag')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('modbus.manager.deleteDescription', { name: deleting?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTag.isPending}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteTag.isPending}
              onClick={(event) => {
                event.preventDefault()
                void confirmDelete()
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteTag.isPending ? t('common.deleting') : t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/** First run: the two ways to create tags, side by side. */
function EmptyTags({ canEdit, onAdd, onRead }: { canEdit: boolean; onAdd: () => void; onRead: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-full flex-col items-center justify-center py-10 text-center">
      <h3 className="text-base font-semibold text-foreground">{t('modbus.manager.emptyTitle')}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{t('modbus.manager.emptyDescription')}</p>
      {canEdit && (
        <div className="mt-6 grid w-full max-w-xl gap-3 sm:grid-cols-2">
          <EmptyChoice
            icon={<ScanSearch className="size-5" aria-hidden="true" />}
            title={t('modbus.manager.readRange')}
            description={t('modbus.manager.readRangeHint')}
            onClick={onRead}
            primary
          />
          <EmptyChoice
            icon={<Plus className="size-5" aria-hidden="true" />}
            title={t('modbus.manager.addTag')}
            description={t('modbus.manager.addTagHint')}
            onClick={onAdd}
          />
        </div>
      )}
    </div>
  )
}

function EmptyChoice({
  icon,
  title,
  description,
  onClick,
  primary,
}: {
  icon: ReactNode
  title: string
  description: string
  onClick: () => void
  primary?: boolean
}) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      className="h-auto flex-col items-start gap-2 rounded-2xl p-4 text-left whitespace-normal hover:border-primary/50 hover:bg-primary/5"
    >
      <span
        className={cn(
          'flex size-9 items-center justify-center rounded-xl',
          primary ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
        )}
      >
        {icon}
      </span>
      <span className="text-sm font-semibold text-foreground">{title}</span>
      <span className="text-xs leading-relaxed font-normal text-muted-foreground">{description}</span>
    </Button>
  )
}
