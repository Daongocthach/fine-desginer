import { useCallback, useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Cable, ChevronDown, ChevronRight, Database, Pencil, RefreshCw, Search, Trash2, X } from 'lucide-react'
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
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import type { TagListGroup, TagListItem, TagListPage } from '@/features/tags/types'
import {
  TAG_LIST_PAGE_SIZE,
  useDeleteTag,
  useProjectTagPages,
  useProjectTagSummary,
  useRefreshTagList,
} from '@/features/tags/hooks'
import { useDesignerStoreApi } from '@/features/designer/stores/designer.store'
import { useDebouncedValue, useStableCallback, useVirtualRows } from '@/hooks'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { DESIGNER_TAG_MIME } from '../../constants/palette.constants'
import type { TagDragPayload } from '../../utils/binding.utils'
import { buildTagListLayout, resolveTagListRow } from '../../utils/tag-list-layout.utils'
import { RenameTagDialog } from './RenameTagDialog'

export interface ProjectDataTabProps {
  projectId: string
  canEdit?: boolean
}

interface TableTagItem {
  id: string
  datasourceId: string
  name: string
  type: string
  address?: string
  source: string
  externalId?: string
  access?: string | null
  unit?: string | null
}

/** Row heights in px; must match the h-9 / h-10 classes below. */
const GROUP_ROW_HEIGHT = 36
const TAG_ROW_HEIGHT = 40
/** The search is sent once typing pauses. */
const SEARCH_DEBOUNCE_MS = 300
/** Pages not cached yet are fetched once scrolling pauses, not for every row passed. */
const SCROLL_SETTLE_MS = 120

const EMPTY_GROUPS: TagListGroup[] = []

function normalizeDataType(rawType?: string | null): string {
  const t = (rawType || '').toLowerCase()
  if (t.includes('int')) return 'int'
  if (t.includes('bool')) return 'bool'
  if (t.includes('float') || t.includes('real')) return 'float'
  if (t.includes('str') || t.includes('text')) return 'string'
  if (t.includes('double')) return 'float'
  return t || 'int'
}

function toTableItem(tag: TagListItem, source: string): TableTagItem {
  return {
    id: tag.id,
    datasourceId: tag.datasourceId,
    name: tag.name,
    type: normalizeDataType(tag.dataType),
    address: tag.address || undefined,
    source,
    externalId: tag.externalId,
    access: tag.access,
    unit: tag.unit,
  }
}

const pageKey = (datasourceId: string, offset: number) => `${datasourceId}:${offset}`
const pageOffset = (position: number) => Math.floor(position / TAG_LIST_PAGE_SIZE) * TAG_LIST_PAGE_SIZE

/** Tags dragged onto the canvas bind to the widget under the pointer or create value displays. */
function startTagDrag(event: DragEvent<HTMLElement>, tagIds: string[]) {
  const payload: TagDragPayload = { tagIds }
  event.dataTransfer.setData(DESIGNER_TAG_MIME, JSON.stringify(payload))
  event.dataTransfer.effectAllowed = 'copyLink'
}

/**
 * The tag manager. The list is laid out from per-connection counts
 * (`GET /projects/:id/tags/summary`) and only the pages under the visible rows
 * are loaded (`GET /projects/:id/tags/page`), so a project with 100k tags
 * never transfers or filters them all in the browser. Search runs on the server.
 */
export function ProjectDataTab({ projectId, canEdit = false }: ProjectDataTabProps) {
  const { t } = useTranslation()
  const deleteTag = useDeleteTag()
  const refreshTagList = useRefreshTagList(projectId)
  const store = useDesignerStoreApi()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS)
  const summaryQuery = useProjectTagSummary(projectId, debouncedSearch)
  const summary = summaryQuery.data
  // The search of the layout shown (the previous one while a new search loads).
  const q = summary?.q ?? debouncedSearch
  const groups = summary?.groups ?? EMPTY_GROUPS
  const [selected, setSelected] = useState<TableTagItem | null>(null)
  const [deletingTag, setDeletingTag] = useState<TableTagItem | null>(null)
  const [renamingTag, setRenamingTag] = useState<TableTagItem | null>(null)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})

  const layout = useMemo(() => buildTagListLayout(groups, collapsedGroups), [collapsedGroups, groups])
  const rowHeight = useCallback(
    (index: number) => (resolveTagListRow(layout, index).kind === 'group' ? GROUP_ROW_HEIGHT : TAG_ROW_HEIGHT),
    [layout],
  )
  const {
    scrollRef: setScrollContainer,
    onScroll: onVirtualScroll,
    totalHeight: virtualTotalHeight,
    rows: virtualRows,
    scrollToIndex,
  } = useVirtualRows({ count: layout.count, rowHeight })

  // A new search starts at the top of its results.
  const scrollToTop = useStableCallback(() => scrollToIndex(0))
  useEffect(() => {
    scrollToTop()
  }, [q, scrollToTop])

  // Pages under the visible rows. A connection small enough for one page also
  // loads it for its header, so the whole group can be dragged.
  const visiblePages = useMemo(() => {
    const pages = new Map<string, { datasourceId: string; offset: number }>()
    for (const { index } of virtualRows) {
      const row = resolveTagListRow(layout, index)
      const group = layout.groups[row.groupIndex]
      if (row.kind === 'group' && group.count > TAG_LIST_PAGE_SIZE) continue
      const offset = row.kind === 'tag' ? pageOffset(row.position) : 0
      pages.set(pageKey(group.datasourceId, offset), { datasourceId: group.datasourceId, offset })
    }
    return [...pages.values()]
  }, [layout, virtualRows])
  const visibleSignature = visiblePages.map((page) => pageKey(page.datasourceId, page.offset)).join('|')
  const settledSignature = useDebouncedValue(visibleSignature, SCROLL_SETTLE_MS)
  const pageRequests = useMemo(() => {
    const settled = new Set(settledSignature.split('|'))
    return visiblePages.map((page) => ({ ...page, fetch: settled.has(pageKey(page.datasourceId, page.offset)) }))
  }, [settledSignature, visiblePages])
  const pagesResult = useProjectTagPages(projectId, q, pageRequests)
  const pageByKey = useMemo(() => {
    const pages = new Map<string, TagListPage>()
    pageRequests.forEach((request, index) => {
      const page = pagesResult.pages[index]
      if (page) pages.set(pageKey(request.datasourceId, request.offset), page)
    })
    return pages
  }, [pageRequests, pagesResult.pages])

  const groupName = (group: TagListGroup) => group.name || t('designer.dataTab.unknownConnection')
  const tagAt = (group: TagListGroup, position: number): TableTagItem | undefined => {
    const offset = pageOffset(position)
    const item = pageByKey.get(pageKey(group.datasourceId, offset))?.items[position - offset]
    return item && toTableItem(item, groupName(group))
  }
  /** IDs of a whole connection when its only page is loaded. */
  const groupTagIds = (group: TagListGroup): string[] | undefined => {
    if (group.count > TAG_LIST_PAGE_SIZE) return undefined
    return pageByKey.get(pageKey(group.datasourceId, 0))?.items.map((item) => item.id)
  }

  const handleSelectRow = (tag: TableTagItem) => {
    setSelected(tag)
  }

  const removeTag = async () => {
    if (!deletingTag) return

    const tagId = deletingTag.id
    try {
      await deleteTag.mutateAsync({ id: tagId, projectId })

      // Bindings to the deleted tag are removed from the open document as well.
      const { widgets, actions } = store.getState()
      if (widgets.some((widget) => widget.bindings?.some((binding) => binding.tagId === tagId))) {
        actions.replaceWidgets(
          widgets.map((widget) => ({
            ...widget,
            bindings: widget.bindings?.filter((binding) => binding.tagId !== tagId),
          })),
        )
      }

      setSelected((current) => (current?.id === tagId ? null : current))
      setDeletingTag(null)
      toast.success(t('designer.dataTab.toast.deleted'))
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.dataTab.toast.deleteFailed')))
    }
  }

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((current) => ({ ...current, [groupId]: !current[groupId] }))
  }

  const refreshData = () => {
    void refreshTagList()
  }

  // The selection shows its reloaded row (e.g. after a rename) while that page is on screen.
  const loadedSelected = useMemo(() => {
    if (!selected) return undefined
    for (const page of pageByKey.values()) {
      const item = page.items.find((tag) => tag.id === selected.id)
      if (item) return toTableItem(item, selected.source)
    }
    return undefined
  }, [pageByKey, selected])
  const firstGroup = groups[0]
  const selectedTag = loadedSelected ?? selected ?? (firstGroup ? tagAt(firstGroup, 0) : undefined)
  const loading = summaryQuery.isFetching || pagesResult.isFetching

  return (
    <div className="flex h-full min-h-0 flex-col bg-white text-slate-800 dark:bg-[#080e1a] dark:text-slate-200">
      {/* Top Header Bar */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-5 pr-14 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Database size={15} className="text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t('designer.dataTab.title')}</h2>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {(summary?.total ?? 0).toLocaleString()}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={refreshData}
            disabled={loading}
            className="h-7 w-7 p-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            title={t('designer.dataTab.refresh')}
            aria-label={t('designer.dataTab.refresh')}
          >
            <RefreshCw size={13} className={cn(loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,1fr)_340px]">
        <section className="flex min-h-0 flex-col border-r border-slate-200 dark:border-slate-800">
          {/* Search Bar */}
          <div className="shrink-0 border-b border-slate-100 p-4 dark:border-slate-800/80">
            <div className="relative max-w-md">
              <Input
                id="tag-search-input"
                type="text"
                label={t('designer.dataTab.searchLabel')}
                startIcon={<Search size={14} />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('designer.dataTab.searchPlaceholder')}
                className="pr-8 text-xs"
              />
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSearch('')}
                  aria-label={t('common.clearSearch')}
                  className="absolute bottom-1.5 right-1.5 h-6 w-6 text-muted-foreground hover:text-foreground"
                >
                  <X size={12} />
                </Button>
              )}
            </div>
          </div>

          {/* Table Header */}
          <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_160px] border-b-2 border-cyan-600 bg-white px-4 py-2.5 text-[11px] font-bold tracking-wider text-slate-700 uppercase dark:bg-[#080e1a] dark:text-slate-300">
            <span>{t('designer.dataTab.fields.name')}</span>
            <span>{t('designer.dataTab.fields.type')}</span>
          </div>

          {/* Table Rows List */}
          <div
            ref={setScrollContainer}
            onScroll={onVirtualScroll}
            className="min-h-0 flex-1 select-none overflow-y-auto font-sans"
            aria-busy={loading}
          >
            {!summary && summaryQuery.isError ? (
              <div className="px-4 py-12 text-center text-xs text-rose-600 dark:text-rose-400" role="alert">
                {getErrorMessage(summaryQuery.error, t('designer.dataTab.loadError'))}
              </div>
            ) : !summary ? (
              <div className="py-12 text-center text-xs text-muted-foreground" role="status">
                {t('designer.dataTab.loadingTags')}
              </div>
            ) : groups.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                {q ? t('designer.dataTab.noMatch', { search: q }) : t('designer.dataTab.empty')}
              </div>
            ) : (
              // Only the rows in view are mounted; the spacer keeps the full scroll height.
              <div className="relative w-full" style={{ height: virtualTotalHeight }}>
                {virtualRows.map(({ index, top, height }) => {
                  const row = resolveTagListRow(layout, index)
                  const group = layout.groups[row.groupIndex]
                  const style = { position: 'absolute' as const, top, left: 0, right: 0, height }

                  if (row.kind === 'group') {
                    const collapsed = collapsedGroups[group.datasourceId] ?? false
                    const name = groupName(group)
                    const dragIds = groupTagIds(group)
                    return (
                      <Button
                        key={`group:${group.datasourceId}`}
                        style={style}
                        type="button"
                        variant="ghost"
                        onClick={() => toggleGroup(group.datasourceId)}
                        draggable={Boolean(dragIds)}
                        onDragStart={dragIds ? (event) => startTagDrag(event, dragIds) : undefined}
                        title={
                          group.count > TAG_LIST_PAGE_SIZE
                            ? t('designer.dataTab.groupDragLimit', { limit: TAG_LIST_PAGE_SIZE })
                            : undefined
                        }
                        aria-expanded={!collapsed}
                        aria-label={t('designer.dataTab.connectionGroup', { name })}
                        className="flex h-9 w-full justify-start gap-2 rounded-none border-b border-slate-200 bg-slate-50 px-4 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {collapsed ? (
                          <ChevronRight size={14} className="shrink-0 text-slate-500" />
                        ) : (
                          <ChevronDown size={14} className="shrink-0 text-slate-500" />
                        )}
                        <Cable size={14} className="shrink-0 text-cyan-600 dark:text-cyan-400" />
                        <span className="min-w-0 flex-1 truncate" title={name}>
                          {name}
                        </span>
                        <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                          {group.count.toLocaleString()}
                        </span>
                      </Button>
                    )
                  }

                  const tag = tagAt(group, row.position)
                  if (!tag) {
                    // Placeholder until the page of this row arrives.
                    return (
                      <div
                        key={`pending:${group.datasourceId}:${row.position}`}
                        style={style}
                        aria-hidden="true"
                        className="grid h-10 grid-cols-[minmax(0,1fr)_160px] items-center border-b border-slate-100 px-4 pl-10 dark:border-slate-800/70"
                      >
                        <span className="h-2.5 w-2/5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                        <span className="ml-auto h-2.5 w-10 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                      </div>
                    )
                  }
                  const isSelected = selected?.id === tag.id
                  return (
                    <Button
                      key={tag.id}
                      style={style}
                      draggable
                      onDragStart={(event) => startTagDrag(event, [tag.id])}
                      title={t('designer.tools.dragTagHint')}
                      onClick={() => handleSelectRow(tag)}
                      type="button"
                      variant="ghost"
                      className={cn(
                        'grid h-10 w-full grid-cols-[minmax(0,1fr)_160px] justify-start rounded-none border-b border-slate-100 px-4 pl-10 text-left text-xs font-normal transition-colors dark:border-slate-800/70',
                        isSelected
                          ? 'bg-[#cce5ff] font-medium text-slate-900 dark:bg-[#143152] dark:text-sky-100'
                          : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-850/40',
                      )}
                    >
                      <span className="truncate pr-4" title={tag.name}>
                        {tag.name}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 text-right',
                          isSelected ? 'text-slate-800 dark:text-sky-200' : 'text-slate-500 dark:text-slate-400',
                        )}
                      >
                        {tag.type}
                      </span>
                    </Button>
                  )
                })}
              </div>
            )}
          </div>
          {pagesResult.error && (
            <div
              className="shrink-0 border-t border-amber-200 bg-amber-50 px-4 py-2 text-[11px] text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300"
              role="alert"
            >
              {t('designer.dataTab.pageLoadError')}
            </div>
          )}
          <div className="shrink-0 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
            {t('designer.dataTab.summary', {
              tags: t('designer.dataTab.tagCount', { count: summary?.matched ?? 0 }),
              connections: t('designer.dataTab.connectionCount', { count: groups.length }),
            })}
          </div>
        </section>

        <aside className="min-h-0 overflow-y-auto bg-slate-50/50 dark:bg-[#09101d]">
          {selectedTag ? (
            <div>
              <div className="flex items-start justify-between gap-3 border-b border-border bg-background px-5 py-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-muted-foreground">{t('designer.dataTab.detailTitle')}</p>
                  <h3 className="mt-1 truncate text-base font-semibold" title={selectedTag.name}>
                    {selectedTag.name}
                  </h3>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setRenamingTag(selectedTag)}
                      className="h-8"
                    >
                      <Pencil size={14} aria-hidden="true" />
                      {t('designer.dataTab.renameTag')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDeletingTag(selectedTag)}
                      className="h-8 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      {t('designer.dataTab.deleteTag')}
                    </Button>
                  </div>
                )}
              </div>
              <DetailSection title={t('designer.dataTab.sections.general')}>
                <DetailRow label={t('designer.dataTab.fields.name')} value={selectedTag.name} />
                <DetailRow label={t('designer.dataTab.fields.type')} value={selectedTag.type} />
                <DetailRow label={t('designer.dataTab.fields.access')} value={selectedTag.access || '—'} />
                <DetailRow label={t('designer.dataTab.fields.unit')} value={selectedTag.unit || '—'} />
              </DetailSection>
              <DetailSection title={t('designer.dataTab.sections.source')}>
                <DetailRow label={t('designer.dataTab.fields.connection')} value={selectedTag.source} />
                <DetailRow label={t('designer.dataTab.fields.address')} value={selectedTag.address || '—'} mono />
                <DetailRow label={t('designer.dataTab.fields.externalId')} value={selectedTag.externalId || '—'} mono />
              </DetailSection>
            </div>
          ) : (
            <div className="grid h-full place-items-center px-6 text-center text-xs text-muted-foreground">
              {t('designer.dataTab.selectHint')}
            </div>
          )}
        </aside>
      </div>

      <RenameTagDialog projectId={projectId} tag={renamingTag} onClose={() => setRenamingTag(null)} />

      <AlertDialog open={Boolean(deletingTag)} onOpenChange={(open) => !open && setDeletingTag(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">{t('designer.dataTab.deleteDialog.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('designer.dataTab.deleteDialog.description', { name: deletingTag?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTag.isPending}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteTag.isPending}
              onClick={(event) => {
                event.preventDefault()
                void removeTag()
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteTag.isPending ? t('common.deleting') : t('designer.dataTab.deleteTag')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-border bg-background px-5 py-4">
      <h4 className="mb-3 flex items-center justify-between text-[11px] font-bold tracking-wide text-cyan-700 uppercase dark:text-cyan-400">
        {title}
        <ChevronDown size={14} />
      </h4>
      <dl className="space-y-3">{children}</dl>
    </section>
  )
}

function DetailRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="mb-1 text-[11px] text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'min-h-9 break-words rounded-md border border-border bg-muted/30 px-3 py-2 text-xs',
          mono && 'font-mono',
        )}
      >
        {value}
      </dd>
    </div>
  )
}
