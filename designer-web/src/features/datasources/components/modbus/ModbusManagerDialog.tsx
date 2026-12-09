import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pencil, Trash2, Undo2 } from 'lucide-react'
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
import { Dialog, DialogBar, DialogContent } from '@/common/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { toast } from '@/common/components/ui/sonner'
import { useDeleteTag, useProjectTags, useTagValues } from '@/features/tags/hooks'
import type { Tag } from '@/features/tags/types'
import { getErrorMessage } from '@/services/api'
import { MODBUS_AREAS, type ModbusArea } from '../../constants/modbus.constants'
import { useModbusTest, useModbusTestResult } from '../../hooks/useModbus'
import { useModbusStatusView } from '../../hooks/useModbusStatus'
import type { Datasource } from '../../types'
import { formatModbusTime } from '../../utils/modbus-messages.utils'
import { modbusConfigOf } from '../../utils/modbus.utils'
import { ModbusRegisterReader } from './ModbusRegisterReader'
import { emptyModbusTagValues } from '../../utils/modbus.mapper'
import { ModbusConnectionBar } from './ModbusConnectionBar'
import { toTagRow, type AreaFilter, type DraftRow, type SortField } from './ModbusManagerDialog.utils'
import { ModbusTagsList, type ModbusSort } from './ModbusTagsList'
import { ModbusTagsToolbar } from './ModbusTagsToolbar'
import { WORKSPACE_DIALOG_SIZE } from '@/common/components/ui/dialog-sizes'
import { cn } from '@/utils/cn'

export type ModbusManagerTab = 'tags' | 'reader'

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
        aria-describedby={undefined}
        className={cn(WORKSPACE_DIALOG_SIZE, 'flex flex-col gap-0 overflow-hidden p-0')}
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
  const [sort, setSort] = useState<ModbusSort>({ field: 'name', dir: 'asc' })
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

  const lastUpdate = snapshot?.timestamp ? formatModbusTime(snapshot.timestamp, i18n.language) : null

  return (
    <>
      <DialogBar title={datasource.name} onClose={requestClose} />

      <ModbusConnectionBar
        datasource={datasource}
        config={config}
        status={status}
        canEdit={canEdit}
        testing={test.isPending}
        testOpen={testOpen}
        testError={test.error}
        onRunTest={runTest}
        onHideTest={() => setTestOpen(false)}
        onConfigure={onConfigure}
      />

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
            <ModbusTagsToolbar
              hasRows={rows.length > 0}
              search={search}
              onSearchChange={setSearch}
              areaFilter={areaFilter}
              onAreaFilterChange={setAreaFilter}
              areaCounts={areaCounts}
              canEdit={canEdit}
              unsavedCount={unsavedCount}
              savingAll={savingAll}
              onSaveAll={() => void saveAll()}
              onAddRow={addRow}
            />

            {connectionError && (
              <Alert variant="destructive" className="mx-6 mb-2 w-auto py-2">
                <AlertDescription>{connectionError}</AlertDescription>
              </Alert>
            )}

            <ModbusTagsList
              query={tagsQuery}
              projectId={projectId}
              datasource={datasource}
              canEdit={canEdit}
              tags={tags}
              drafts={drafts}
              visible={visible}
              values={snapshot?.values}
              focusKey={focusKey}
              sort={sort}
              search={search}
              searchQuery={query}
              onSort={toggleSort}
              onRead={() => setView('reader')}
              onDelete={setDeleting}
              onRowSaved={onRowSaved}
              onRemoveDraft={removeDraft}
              onDirtyChange={onDirtyChange}
              registerSave={registerSave}
            />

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
            <AlertDialogCancel icon={<Pencil size={16} aria-hidden="true" />}>
              {t('modbus.unsaved.keep')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmClose(false)
                onClose()
              }}
            >
              <Undo2 size={16} aria-hidden="true" />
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
              <Trash2 size={16} aria-hidden="true" />
              {deleteTag.isPending ? t('common.deleting') : t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
