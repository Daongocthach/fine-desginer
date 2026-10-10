import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity, Database, MoreHorizontal, Pencil, Plus, Search, Settings, Trash2, X } from 'lucide-react'
import { EmptyState } from '@/common/components/feedback'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Input } from '@/common/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { toast } from '@/common/components/ui/sonner'
import { useDeleteTag, useProjectTags, useTagValues } from '@/features/tags/hooks'
import type { Tag } from '@/features/tags/types'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { useModbusTest, useModbusTestResult } from '../../hooks/useModbus'
import { useModbusStatusView } from '../../hooks/useModbusStatus'
import type { Datasource } from '../../types'
import {
  formatModbusValue,
  modbusApiErrorMessage,
  modbusQualityLabel,
  modbusQualityTone,
} from '../../utils/modbus-messages.utils'
import { modbusConfigOf, modbusEndpointLabel, modbusRangeLabel, parseModbusAddress } from '../../utils/modbus.utils'
import { ModbusRegisterReader } from './ModbusRegisterReader'
import { ModbusStatusBadge } from './ModbusStatusBadge'
import { ModbusTagPanel } from './ModbusTagPanel'
import { ModbusTestResultView } from './ModbusTestResultView'

export type ModbusManagerTab = 'tags' | 'reader'

interface ModbusManagerDialogProps {
  datasource: Datasource | null
  projectId: string
  canEdit: boolean
  initialTab?: ModbusManagerTab
  onClose: () => void
  onConfigure: (datasource: Datasource) => void
  /** Called after a tag was deleted, e.g. to drop its bindings from the open screen. */
  onTagDeleted?: (tagId: string) => void
}

type PanelState = { kind: 'closed' } | { kind: 'tag'; tag: Tag | null }

/** Modbus manager: tags of one connection, a register reader, and the connection test. */
export function ModbusManagerDialog({ datasource, onClose, ...props }: ModbusManagerDialogProps) {
  const [dirty, setDirty] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const { t } = useTranslation()
  const requestClose = () => {
    if (dirty) setConfirmClose(true)
    else onClose()
  }
  return (
    <>
      <Dialog open={datasource !== null} onOpenChange={(open) => !open && requestClose()}>
        <DialogContent
          showCloseButton={false}
          className="flex h-[680px] max-h-[92dvh] w-[1000px] max-w-[96vw] flex-col gap-0 overflow-hidden rounded-2xl p-0"
        >
          {datasource && (
            <ManagerBody
              key={datasource.id}
              datasource={datasource}
              onClose={requestClose}
              onDirtyChange={setDirty}
              {...props}
            />
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('modbus.unsaved.title')}</AlertDialogTitle>
            <AlertDialogDescription>{t('modbus.unsaved.description')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('modbus.unsaved.keep')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setDirty(false)
                setConfirmClose(false)
                onClose()
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t('modbus.unsaved.discard')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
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
  onDirtyChange,
}: Omit<ModbusManagerDialogProps, 'datasource'> & { datasource: Datasource; onDirtyChange: (dirty: boolean) => void }) {
  const { t, i18n } = useTranslation()
  const config = modbusConfigOf(datasource)
  const [tab, setTab] = useState<ModbusManagerTab>(initialTab)
  const [panel, setPanel] = useState<PanelState>({ kind: 'closed' })
  const [panelDirty, setPanelDirty] = useState(false)
  const [pendingPanel, setPendingPanel] = useState<PanelState | null>(null)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Tag | null>(null)

  const tagsQuery = useProjectTags(projectId)
  const tags = useMemo(
    () =>
      (tagsQuery.data ?? [])
        .filter((tag) => tag.datasourceId === datasource.id)
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
    [datasource.id, tagsQuery.data],
  )
  const tagIds = useMemo(() => tags.map((tag) => tag.id), [tags])
  const values = useTagValues(projectId, { mode: 'live', consumer: 'designer', tagIds, enabled: tab === 'tags' })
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

  const handleDirty = useCallback(
    (dirty: boolean) => {
      setPanelDirty(dirty)
      onDirtyChange(dirty)
    },
    [onDirtyChange],
  )
  const openPanel = (next: PanelState) => {
    // Another tag replaces the open panel only after unsaved edits were confirmed.
    if (panelDirty) setPendingPanel(next)
    else setPanel(next)
  }
  const closePanel = () => openPanel({ kind: 'closed' })

  const query = search.trim().toLowerCase()
  const visible = query
    ? tags.filter((tag) => tag.name.toLowerCase().includes(query) || tag.address.toLowerCase().includes(query))
    : tags

  const confirmDelete = async () => {
    if (!deleting) return
    const id = deleting.id
    try {
      await deleteTag.mutateAsync({ id, projectId })
      onTagDeleted?.(id)
      setSelectedId((current) => (current === id ? null : current))
      if (panel.kind === 'tag' && panel.tag?.id === id) {
        setPanel({ kind: 'closed' })
        handleDirty(false)
      }
      setDeleting(null)
      toast.success(t('designer.dataTab.toast.deleted'))
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.dataTab.toast.deleteFailed')))
    }
  }

  const panelOpen = panel.kind !== 'closed'

  return (
    <>
      <DialogDescription className="sr-only">{t('modbus.manager.description')}</DialogDescription>
      <header className="shrink-0 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate text-base font-semibold" title={datasource.name}>
              {datasource.name}
            </DialogTitle>
            <p className="mt-0.5 font-mono text-xs text-muted-foreground">
              {modbusEndpointLabel(datasource)} · {t('modbus.form.unitShort', { unitId: config.unitId })}
            </p>
          </div>
          <ModbusStatusBadge kind={status.kind} label={status.label} />
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={runTest} disabled={test.isPending}>
              <Activity aria-hidden="true" />
              {t('modbus.manager.test')}
            </Button>
            {canEdit && (
              <Button type="button" variant="outline" size="sm" onClick={() => onConfigure(datasource)}>
                <Settings aria-hidden="true" />
                {t('modbus.manager.configure')}
              </Button>
            )}
            <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label={t('common.close')}>
              <X aria-hidden="true" />
            </Button>
          </div>
        </div>
        {testOpen && (
          <div className="mt-3 space-y-1.5">
            <ModbusTestResultView status={status} config={config} />
            {test.error && (
              <p role="alert" className="text-xs text-destructive">
                {modbusApiErrorMessage(t, test.error, t('modbus.test.failed'))}
              </p>
            )}
          </div>
        )}
      </header>

      <div className="flex min-h-0 flex-1">
        <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', panelOpen && 'max-[899px]:hidden')}>
          <Tabs value={tab} onValueChange={(next) => setTab(next as ModbusManagerTab)} className="min-h-0 flex-1">
            <TabsList className="shrink-0 gap-1 border-b border-border px-4" aria-label={t('modbus.manager.tabs')}>
              <TabsTrigger value="tags" className="px-3 py-2 text-sm data-[state=active]:font-semibold">
                {t('modbus.manager.tabTags')} <span className="ml-1 text-xs text-muted-foreground">{tags.length}</span>
              </TabsTrigger>
              <TabsTrigger value="reader" className="px-3 py-2 text-sm data-[state=active]:font-semibold">
                {t('modbus.manager.tabReader')}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="tags" className="flex min-h-0 flex-1 flex-col">
              <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-2.5">
                <Input
                  aria-label={t('modbus.manager.search')}
                  placeholder={t('modbus.manager.search')}
                  startIcon={<Search size={14} />}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  containerClassName="flex-1"
                />
                {canEdit && (
                  <Button type="button" onClick={() => openPanel({ kind: 'tag', tag: null })}>
                    <Plus aria-hidden="true" />
                    {t('modbus.manager.addTag')}
                  </Button>
                )}
              </div>
              {connectionError && (
                <p
                  role="alert"
                  className="mx-4 mt-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs text-destructive"
                >
                  {connectionError}
                </p>
              )}
              <div className="min-h-0 flex-1 overflow-auto">
                {tagsQuery.isLoading ? (
                  <p role="status" className="p-8 text-center text-sm text-muted-foreground">
                    {t('modbus.manager.loading')}
                  </p>
                ) : tagsQuery.isError ? (
                  <div role="alert" className="p-8 text-center text-sm text-destructive">
                    {getErrorMessage(tagsQuery.error, t('modbus.manager.loadError'))}
                    <div className="mt-3">
                      <Button type="button" variant="outline" size="sm" onClick={() => void tagsQuery.refetch()}>
                        {t('common.retry', { defaultValue: 'Retry' })}
                      </Button>
                    </div>
                  </div>
                ) : tags.length === 0 ? (
                  <EmptyState
                    icon={Database}
                    className="m-4 min-h-[260px] p-8"
                    title={t('modbus.manager.emptyTitle')}
                    description={t('modbus.manager.emptyDescription')}
                    action={
                      canEdit && (
                        <div className="mt-4 flex flex-wrap justify-center gap-2">
                          <Button type="button" onClick={() => openPanel({ kind: 'tag', tag: null })}>
                            <Plus aria-hidden="true" />
                            {t('modbus.manager.addTag')}
                          </Button>
                          <Button type="button" variant="outline" onClick={() => setTab('reader')}>
                            {t('modbus.manager.readRange')}
                          </Button>
                        </div>
                      )
                    }
                  />
                ) : visible.length === 0 ? (
                  <p className="p-8 text-center text-sm text-muted-foreground">
                    {t('modbus.manager.noMatch', { search })}
                  </p>
                ) : (
                  <Table className="min-w-[640px]" wrapperClassName="overflow-visible">
                    <TableHeader className="sticky top-0 z-10 bg-popover">
                      <TableRow>
                        <TableHead className="px-3">{t('modbus.columns.name')}</TableHead>
                        <TableHead className="px-3">{t('modbus.columns.address')}</TableHead>
                        <TableHead className="px-3">{t('modbus.columns.type')}</TableHead>
                        <TableHead className="px-3 text-right">{t('modbus.columns.value')}</TableHead>
                        <TableHead className="px-3">{t('modbus.columns.unit')}</TableHead>
                        <TableHead className="px-3">{t('modbus.columns.quality')}</TableHead>
                        <TableHead className="w-10 px-2">
                          <span className="sr-only">{t('modbus.columns.actions')}</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visible.map((tag) => {
                        const reading = snapshot?.values[tag.id]
                        const tone = modbusQualityTone(reading?.quality)
                        const address = parseModbusAddress(tag.address)
                        const type = tag.dataType.toUpperCase()
                        return (
                          <TableRow
                            key={tag.id}
                            data-state={selectedId === tag.id ? 'selected' : undefined}
                            aria-selected={selectedId === tag.id}
                            onClick={() => setSelectedId(tag.id)}
                            className={cn('cursor-pointer', selectedId === tag.id && 'bg-primary/10')}
                          >
                            <TableCell className="max-w-56 px-3 py-2 font-medium">
                              <span className="block truncate" title={tag.name}>
                                {tag.name}
                              </span>
                            </TableCell>
                            <TableCell className="px-3 py-2 font-mono whitespace-nowrap">
                              {address ? modbusRangeLabel(address.area, address.offset, type as never) : tag.address}
                            </TableCell>
                            <TableCell className="px-3 py-2 font-mono">{type}</TableCell>
                            <TableCell
                              className={cn(
                                'px-3 py-2 text-right font-mono tabular-nums',
                                tone !== 'good' && 'text-muted-foreground',
                              )}
                            >
                              {formatModbusValue(reading?.value, i18n.language)}
                            </TableCell>
                            <TableCell className="px-3 py-2">{tag.unit ?? ''}</TableCell>
                            <TableCell className="px-3 py-2">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1.5 text-[11px]',
                                  tone === 'good' && 'text-emerald-700 dark:text-emerald-300',
                                  tone === 'uncertain' && 'text-amber-700 dark:text-amber-300',
                                  tone === 'bad' && 'text-destructive',
                                  tone === 'none' && 'text-muted-foreground',
                                )}
                              >
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    'size-1.5 rounded-full',
                                    tone === 'good' && 'bg-emerald-500',
                                    tone === 'uncertain' && 'bg-amber-500',
                                    tone === 'bad' && 'bg-destructive',
                                    tone === 'none' && 'bg-muted-foreground/50',
                                  )}
                                />
                                {modbusQualityLabel(t, reading?.quality)}
                              </span>
                            </TableCell>
                            <TableCell className="px-2 py-1">
                              {canEdit && (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      aria-label={t('modbus.manager.rowMenu', { name: tag.name })}
                                      onClick={(event) => event.stopPropagation()}
                                    >
                                      <MoreHorizontal aria-hidden="true" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem onSelect={() => openPanel({ kind: 'tag', tag })}>
                                      <Pencil />
                                      {t('common.edit')}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onSelect={() => setDeleting(tag)}
                                      className="text-destructive focus:text-destructive"
                                    >
                                      <Trash2 />
                                      {t('common.delete')}
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                )}
              </div>
            </TabsContent>

            <TabsContent value="reader" className="min-h-0 flex-1">
              <ModbusRegisterReader
                projectId={projectId}
                datasource={datasource}
                existingTags={tags}
                canEdit={canEdit}
                onCreated={() => setTab('tags')}
              />
            </TabsContent>
          </Tabs>
        </div>

        {panel.kind === 'tag' && (
          <aside
            aria-label={t('modbus.tag.panelLabel')}
            className="flex min-h-0 w-full shrink-0 flex-col border-l border-border bg-muted/20 min-[900px]:w-[380px]"
          >
            <ModbusTagPanel
              key={panel.tag?.id ?? 'new'}
              projectId={projectId}
              datasource={datasource}
              tag={panel.tag}
              otherTags={tags.filter((tag) => tag.id !== panel.tag?.id)}
              canEdit={canEdit}
              onClose={closePanel}
              onSaved={(saved) => {
                setSelectedId(saved.id)
                handleDirty(false)
                setPanel({ kind: 'closed' })
              }}
              onDirtyChange={handleDirty}
            />
          </aside>
        )}
      </div>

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
                handleDirty(false)
                setPendingPanel(null)
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t('modbus.unsaved.discard')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
