import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity, ArrowDown, ArrowUp, ArrowUpDown, Plus, Save, ScanSearch, Search, Settings2, X } from 'lucide-react'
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
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Input } from '@/common/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { toast } from '@/common/components/ui/sonner'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useDeleteTag, useProjectTags, useTagValues } from '@/features/tags/hooks'
import type { Tag } from '@/features/tags/types'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { MODBUS_AREAS, type ModbusArea } from '../../constants/modbus.constants'
import { useModbusTest, useModbusTestResult } from '../../hooks/useModbus'
import { useModbusStatusView } from '../../hooks/useModbusStatus'
import type { ModbusTagFormValues } from '../../schemas/modbus.schema'
import type { Datasource } from '../../types'
import { formatModbusTime, modbusApiErrorMessage } from '../../utils/modbus-messages.utils'
import {
  isModbusDataType,
  modbusConfigOf,
  modbusEndpointLabel,
  modbusRangeLabel,
  modbusTagDecoding,
  parseModbusAddress,
  type ModbusStatusKind,
} from '../../utils/modbus.utils'
import { ModbusRegisterReader } from './ModbusRegisterReader'
import { emptyModbusTagValues } from '../../utils/modbus.mapper'
import { LiveCells, ModbusTagRow } from './ModbusTagRow'
import { ModbusTestResultView } from './ModbusTestResultView'

export type ModbusManagerTab = 'tags' | 'reader'

type SortField = 'name' | 'address' | 'value'
type AreaFilter = 'ALL' | ModbusArea
/** A new row typed by hand, not saved yet. */
interface DraftRow {
  key: string
  values: ModbusTagFormValues
}

const AREA_CHIP: Record<ModbusArea, string> = {
  HR: 'bg-primary/10 text-primary ring-primary/20',
  IR: 'bg-primary/10 text-primary ring-primary/20',
  CO: 'bg-warning/10 text-warning ring-warning/20',
  DI: 'bg-success/10 text-success ring-success/20',
}

/** Dot on the connection icon; nothing while untested so the header stays quiet. */
const STATUS_DOT: Partial<Record<ModbusStatusKind, string>> = {
  testing: 'bg-info animate-pulse',
  readOk: 'bg-success',
  tcpOnly: 'bg-warning',
  exception: 'bg-warning',
  timeout: 'bg-destructive',
  refused: 'bg-destructive',
  config: 'bg-destructive',
  error: 'bg-destructive',
}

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
 * Modbus manager: live tag list edited in place (a new tag is a blank row
 * typed by hand), and a register reader to create many tags from a range
 * read on the PLC.
 */
export function ModbusManagerDialog({ datasource, onClose, ...props }: ModbusManagerDialogProps) {
  // The body asks before closing while rows have unsaved changes.
  const requestCloseRef = useRef<(() => void) | null>(null)
  return (
    <Dialog
      open={datasource !== null}
      onOpenChange={(open) => {
        if (open) return
        if (requestCloseRef.current) requestCloseRef.current()
        else onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex h-[760px] max-h-[92dvh] w-[1180px] max-w-[96vw] flex-col gap-0 overflow-hidden rounded-xl border border-border bg-background p-0 shadow-xl sm:max-w-[96vw]"
      >
        {datasource && (
          <ManagerBody
            key={datasource.id}
            datasource={datasource}
            onClose={onClose}
            requestCloseRef={requestCloseRef}
            {...props}
          />
        )}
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
  requestCloseRef,
}: Omit<ModbusManagerDialogProps, 'datasource'> & {
  datasource: Datasource
  requestCloseRef: { current: (() => void) | null }
}) {
  const { t, i18n } = useTranslation()
  const config = modbusConfigOf(datasource)
  const [view, setView] = useState<ModbusManagerTab>(initialTab)
  const [search, setSearch] = useState('')
  const [areaFilter, setAreaFilter] = useState<AreaFilter>('ALL')
  const [sort, setSort] = useState<{ field: SortField; dir: 'asc' | 'desc' }>({ field: 'name', dir: 'asc' })
  const [drafts, setDrafts] = useState<DraftRow[]>([])
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const [dirtyKeys, setDirtyKeys] = useState<ReadonlySet<string>>(() => new Set())
  const [confirmClose, setConfirmClose] = useState(false)
  const [savingAll, setSavingAll] = useState(false)
  const [deleting, setDeleting] = useState<Tag | null>(null)
  const draftCounter = useRef(0)
  const savers = useRef(new Map<string, () => Promise<boolean>>())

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
        // A row being edited stays in view until it is saved or reverted.
        dirtyKeys.has(row.tag.id) ||
        ((areaFilter === 'ALL' || row.area === areaFilter) &&
          (!query ||
            row.tag.name.toLowerCase().includes(query) ||
            row.tag.address.toLowerCase().includes(query) ||
            row.addressLabel.toLowerCase().includes(query))),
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
  }, [areaFilter, dirtyKeys, query, rows, snapshot, sort])

  const toggleSort = (field: SortField) =>
    setSort((current) =>
      current.field === field ? { field, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { field, dir: 'asc' },
    )

  const onDirtyChange = useCallback((key: string, dirty: boolean) => {
    setDirtyKeys((current) => {
      if (current.has(key) === dirty) return current
      const next = new Set(current)
      if (dirty) next.add(key)
      else next.delete(key)
      return next
    })
  }, [])
  const registerSave = useCallback((key: string, save: (() => Promise<boolean>) | null) => {
    if (save) savers.current.set(key, save)
    else savers.current.delete(key)
  }, [])
  const removeDraft = useCallback((key: string) => setDrafts((current) => current.filter((row) => row.key !== key)), [])
  const onRowSaved = useCallback((key: string) => removeDraft(key), [removeDraft])

  /** Adds a blank row at the top of the table, in the filtered area if any. */
  const addRow = () => {
    draftCounter.current += 1
    const key = `draft-${draftCounter.current}`
    setDrafts((current) => [
      { key, values: emptyModbusTagValues(areaFilter === 'ALL' ? 'HR' : areaFilter) },
      ...current,
    ])
    setFocusKey(key)
  }

  // Untouched blank rows are not worth a save or a warning.
  const unsavedKeys = useMemo(() => [...dirtyKeys], [dirtyKeys])
  const unsavedCount = unsavedKeys.length

  const saveAll = async () => {
    if (savingAll) return
    setSavingAll(true)
    let saved = 0
    for (const key of unsavedKeys) {
      const save = savers.current.get(key)
      if (save && (await save())) saved += 1
    }
    setSavingAll(false)
    const failed = unsavedKeys.length - saved
    if (saved > 0) toast.success(t('modbus.manager.savedAll', { count: saved }))
    if (failed > 0) toast.error(t('modbus.manager.saveAllFailed', { count: failed }))
  }

  const requestClose = () => {
    if (unsavedCount > 0) setConfirmClose(true)
    else onClose()
  }
  useEffect(() => {
    requestCloseRef.current = requestClose
    return () => {
      requestCloseRef.current = null
    }
  })

  const confirmDelete = async () => {
    if (!deleting) return
    const id = deleting.id
    try {
      await deleteTag.mutateAsync({ id, projectId })
      onTagDeleted?.(id)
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
        <Button
          type="button"
          variant="ghost"
          onClick={() => toggleSort(field)}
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

  const lastUpdate = snapshot?.timestamp ? formatModbusTime(snapshot.timestamp, i18n.language) : null
  const showTable = drafts.length > 0 || visible.length > 0

  return (
    <>
      <DialogDescription className="sr-only">{t('modbus.manager.description')}</DialogDescription>

      {/* Header */}
      <header className="shrink-0 border-b border-border px-6 py-3">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <SimpleTooltip content={datasource.name}>
              <DialogTitle className="truncate text-base font-semibold text-foreground">{datasource.name}</DialogTitle>
            </SimpleTooltip>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {modbusEndpointLabel(datasource)} · {t('modbus.form.unitShort', { unitId: config.unitId })}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <DropdownMenu>
              <SimpleTooltip content={status.label}>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="relative"
                    aria-label={`${t('modbus.manager.connectionMenu')} · ${status.label}`}
                  >
                    <Settings2 className="size-4" aria-hidden="true" />
                    {STATUS_DOT[status.kind] && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          'absolute top-1 right-1 size-1.5 rounded-full ring-2 ring-background',
                          STATUS_DOT[status.kind],
                        )}
                      />
                    )}
                  </Button>
                </DropdownMenuTrigger>
              </SimpleTooltip>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="font-normal">
                  <span className="block truncate font-medium text-foreground">{modbusEndpointLabel(datasource)}</span>
                  <span className="mt-0.5 block truncate text-muted-foreground">
                    {t('modbus.form.unitShort', { unitId: config.unitId })}
                    <span aria-hidden="true"> · </span>
                    {t('modbus.manager.pollEvery', { ms: config.pollIntervalMs })}
                  </span>
                  <span className="mt-1.5 flex items-center gap-1.5 text-muted-foreground">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        STATUS_DOT[status.kind] ?? 'bg-muted-foreground/40',
                      )}
                    />
                    <span className="truncate">{status.label}</span>
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={runTest} disabled={test.isPending}>
                  <Activity className="size-4" aria-hidden="true" />
                  {t('modbus.manager.testConnection')}
                </DropdownMenuItem>
                {canEdit && onConfigure && (
                  <DropdownMenuItem onSelect={() => onConfigure(datasource)}>
                    <Settings2 className="size-4" aria-hidden="true" />
                    {t('modbus.manager.configure')}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button type="button" variant="ghost" size="icon-sm" onClick={requestClose} aria-label={t('common.close')}>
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
        <TabsList aria-label={t('modbus.manager.tabs')} className="shrink-0 gap-5 border-b border-border px-6">
          <TabsTrigger
            value="tags"
            className="-mb-px h-10 border-b-2 border-transparent text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground"
          >
            {t('modbus.manager.tabTags')}
          </TabsTrigger>
          <TabsTrigger
            value="reader"
            className="-mb-px h-10 border-b-2 border-transparent text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground"
          >
            {t('modbus.manager.tabReader')}
          </TabsTrigger>
        </TabsList>

        {/* Kept mounted so rows being typed survive a look at the reader. */}
        <TabsContent value="tags" forceMount className="flex min-h-0 flex-1 data-[state=inactive]:hidden">
          <div className="flex min-w-0 flex-1 flex-col">
            {/* Toolbar */}
            <div className="flex shrink-0 flex-wrap items-center gap-2 px-6 py-3">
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
                  <ToggleGroup
                    type="single"
                    value={areaFilter}
                    onValueChange={(next) => next && setAreaFilter(next as AreaFilter)}
                    aria-label={t('modbus.manager.filterArea')}
                    className="h-9 gap-0.5 rounded-xl bg-muted/60 p-1"
                  >
                    {(['ALL', ...MODBUS_AREAS] as const).map((item) => {
                      if (item !== 'ALL' && areaCounts[item] === 0) return null
                      return (
                        <SimpleTooltip key={item} content={item === 'ALL' ? undefined : t(`modbus.areas.${item}`)}>
                          <ToggleGroupItem
                            value={item}
                            className="h-7 min-w-0 px-2.5 text-xs font-medium text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs"
                          >
                            {item === 'ALL' ? t('modbus.manager.filterAll') : <span className="font-mono">{item}</span>}
                          </ToggleGroupItem>
                        </SimpleTooltip>
                      )
                    })}
                  </ToggleGroup>
                </>
              )}
              {canEdit && (
                <div className="ml-auto flex items-center gap-2">
                  {unsavedCount > 0 && (
                    <Button type="button" variant="outline" onClick={() => void saveAll()} disabled={savingAll}>
                      <Save className="size-4" aria-hidden="true" />
                      {savingAll ? t('common.saving') : t('modbus.manager.saveAll', { count: unsavedCount })}
                    </Button>
                  )}
                  <Button type="button" onClick={addRow}>
                    <Plus className="size-4" aria-hidden="true" />
                    {t('modbus.manager.addTag')}
                  </Button>
                </div>
              )}
            </div>

            {connectionError && (
              <Alert variant="destructive" className="mx-6 mb-2 w-auto py-2">
                <AlertDescription>{connectionError}</AlertDescription>
              </Alert>
            )}

            {/* List */}
            <div className="min-h-0 flex-1 overflow-auto px-6">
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
              ) : tags.length === 0 && drafts.length === 0 ? (
                <EmptyTags canEdit={canEdit} onRead={() => setView('reader')} />
              ) : !showTable ? (
                <p className="p-10 text-center text-sm text-muted-foreground">
                  {query ? t('modbus.manager.noMatch', { search }) : t('modbus.manager.noMatchFilter')}
                </p>
              ) : (
                <div className="border-t border-border/70">
                  <Table wrapperClassName="overflow-visible" className={canEdit ? 'min-w-[1080px]' : undefined}>
                    <TableHeader className="sticky top-0 z-10 bg-background/95 backdrop-blur [&_th]:text-xs [&_th]:font-medium [&_th]:tracking-normal [&_th]:normal-case">
                      {canEdit ? (
                        <TableRow className="hover:bg-transparent">
                          {sortHeader('name', t('modbus.columns.name'), 'min-w-40')}
                          {sortHeader('address', t('modbus.columns.address'), 'w-44 px-1.5')}
                          <TableHead className="h-10 w-28 px-1.5">{t('modbus.columns.type')}</TableHead>
                          <TableHead className="h-10 w-24 px-1.5">{t('modbus.columns.byteOrder')}</TableHead>
                          <TableHead className="h-10 w-48 px-1.5">{t('modbus.columns.conversion')}</TableHead>
                          <TableHead className="h-10 w-20 px-1.5">{t('modbus.columns.unit')}</TableHead>
                          <SimpleTooltip content={t('modbus.tag.allowWrite')}>
                            <TableHead className="h-10 w-12 px-1.5 text-center">{t('modbus.columns.write')}</TableHead>
                          </SimpleTooltip>
                          {sortHeader(
                            'value',
                            t('modbus.columns.value'),
                            'w-32 text-right [&>button]:flex-row-reverse',
                          )}
                          <TableHead className="h-10 w-32 px-3">{t('modbus.columns.quality')}</TableHead>
                          <TableHead className="h-10 w-16 px-2">
                            <span className="sr-only">{t('modbus.columns.actions')}</span>
                          </TableHead>
                        </TableRow>
                      ) : (
                        <TableRow className="hover:bg-transparent">
                          {sortHeader('name', t('modbus.columns.name'))}
                          {sortHeader('address', t('modbus.columns.address'), 'w-36')}
                          <TableHead className="h-10 w-28 px-3">{t('modbus.columns.type')}</TableHead>
                          <TableHead className="h-10 w-32 px-3">{t('modbus.columns.conversion')}</TableHead>
                          {sortHeader(
                            'value',
                            t('modbus.columns.value'),
                            'w-36 text-right [&>button]:flex-row-reverse',
                          )}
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
                            onRemoveDraft={removeDraft}
                            onDelete={setDeleting}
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
                            reading={snapshot?.values[row.tag.id]}
                            onSaved={onRowSaved}
                            onRemoveDraft={removeDraft}
                            onDelete={setDeleting}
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
                            <TableCell className="px-3 py-2.5 font-mono text-xs text-muted-foreground">
                              {row.dataType}
                            </TableCell>
                            <TableCell className="px-3 py-2.5 font-mono text-xs whitespace-nowrap text-muted-foreground">
                              {conversionLabel(row, i18n.language) || <span className="opacity-60">—</span>}
                            </TableCell>
                            <LiveCells reading={snapshot?.values[row.tag.id]} unit={row.tag.unit ?? undefined} />
                          </TableRow>
                        ),
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>

            {/* Status bar */}
            <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-border/70 px-6 py-2.5 text-2xs text-muted-foreground">
              <span className="tabular-nums">
                {visible.length === rows.length
                  ? t('modbus.manager.count', { count: rows.length })
                  : t('modbus.manager.countFiltered', { shown: visible.length, count: rows.length })}
              </span>
              {lastUpdate && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-success" />
                  {t('modbus.manager.updatedAt', { time: lastUpdate })}
                </span>
              )}
            </footer>
          </div>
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

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('modbus.unsaved.title')}</AlertDialogTitle>
            <AlertDialogDescription>{t('modbus.manager.unsavedClose', { count: unsavedCount })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('modbus.unsaved.keep')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmClose(false)
                onClose()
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

/** First run: PLC read option when no tags yet (add button is already in the top toolbar). */
function EmptyTags({ canEdit, onRead }: { canEdit: boolean; onRead: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-full flex-col items-center justify-center py-10 text-center">
      <h3 className="text-base font-semibold text-foreground">{t('modbus.manager.emptyTitle')}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{t('modbus.manager.emptyDescription')}</p>
      {canEdit && (
        <div className="mt-6 flex w-full max-w-sm justify-center">
          <EmptyChoice
            icon={<ScanSearch className="size-5" aria-hidden="true" />}
            title={t('modbus.manager.readRange')}
            description={t('modbus.manager.readRangeHint')}
            onClick={onRead}
            primary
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
      className="h-auto flex-col items-start gap-2 p-4 text-left whitespace-normal hover:border-primary/50 hover:bg-primary/5"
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
