import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  BellRing,
  Cable,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ListTree,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Variable,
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
import { DetailBadge, DetailList, DetailSection } from '@/common/components/ui/detail-list'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import type { TagListGroup, TagListItem, TagListPage } from '@/features/tags/types'
import {
  TAG_LIST_PAGE_SIZE,
  useDeleteTag,
  useProjectTagPages,
  useProjectTagSummary,
  useRefreshTagList,
  useTagValues,
} from '@/features/tags/hooks'
import { VariableFormDialog } from '@/features/variables/components/VariableFormDialog'
import { useProjectVariables } from '@/features/variables/hooks'
import type { ProjectVariable } from '@/features/variables/types'
import { formatVariableValue } from '@/features/variables/utils/variable.utils'
import { useDesignerStore } from '@/features/designer/stores/designer.store'
import { useDebouncedValue, useStableCallback, useVirtualRows } from '@/hooks'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { DESIGNER_TAG_MIME } from '../../constants/palette.constants'
import type { TagDragPayload } from '../../utils/binding.utils'
import { buildTagListLayout, resolveTagListRow } from '../../utils/tag-list-layout.utils'
import { RenameTagDialog } from './RenameTagDialog'
import { TagMonitoringDialog } from '@/features/monitoring/components/TagMonitoringDialog'
import { TagUsagesDialog } from '../TagUsagesDialog'
import { TagDeleteImpactNotice } from './TagDeleteImpactNotice'
import { screenKeys } from '@/features/screens/screens.keys'
import { tagUsageKeys } from '../../designer.keys'
import { isDesignerDocumentClean } from '../../utils/design-sync.utils'

export interface ProjectDataTabProps {
  projectId: string
  canEdit?: boolean
  onPickTag?: (tag: { id: string; name: string; unit?: string | null }) => void
  attachedTagIds?: readonly string[]
  /** Shows a close button in the header when the tab is hosted in a dialog. */
  onClose?: () => void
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

/** Row heights in px; must match the layout classes below and virtual scroll maths. */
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
  if (t.includes('json')) return 'json'
  return t || 'int'
}

function typeLabel(type: string): string {
  const t = type.toLowerCase()
  if (t === 'boolean') return 'BOOL'
  if (t === 'real' || t === 'double') return 'FLOAT'
  if (t === 'str') return 'STRING'
  return type.toUpperCase()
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
export function ProjectDataTab({
  projectId,
  canEdit = false,
  onPickTag,
  attachedTagIds = [],
  onClose,
}: ProjectDataTabProps) {
  const { t } = useTranslation()
  const deleteTag = useDeleteTag()
  const refreshTagList = useRefreshTagList(projectId)
  const screenId = useDesignerStore((state) => state.screen?.id)
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS)
  const summaryQuery = useProjectTagSummary(projectId, debouncedSearch)
  const summary = summaryQuery.data
  // The search of the layout shown (the previous one while a new search loads).
  const q = summary?.q ?? debouncedSearch
  const groups = summary?.groups ?? EMPTY_GROUPS
  const [selected, setSelected] = useState<TableTagItem | null>(null)
  const [deletingTag, setDeletingTag] = useState<TableTagItem | null>(null)
  // Deleting rewrites the documents bound to the tag: the open screen must be saved first, or its next save conflicts.
  const openScreenBusy = useDesignerStore(
    (state) =>
      Boolean(deletingTag) &&
      !isDesignerDocumentClean(state) &&
      state.widgets.some((widget) => widget.bindings?.some((binding) => binding.tagId === deletingTag?.id)),
  )
  const [renamingTag, setRenamingTag] = useState<TableTagItem | null>(null)
  const [monitoringTag, setMonitoringTag] = useState<TableTagItem | null>(null)
  const [usagesTagId, setUsagesTagId] = useState<string>()
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})
  const [copiedSnippet, setCopiedSnippet] = useState(false)

  // Internal variables are tags of the project's INTERNAL connection, listed here as their own group.
  const [variableForm, setVariableForm] = useState<{ variable: ProjectVariable | null } | null>(null)
  const variablesQuery = useProjectVariables(projectId)
  const variableById = useMemo(
    () => new Map((variablesQuery.data ?? []).map((variable) => [variable.id, variable])),
    [variablesQuery.data],
  )
  const internalDatasourceId = variablesQuery.data?.[0]?.datasourceId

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

  const groupName = (group: TagListGroup) =>
    group.datasourceId === internalDatasourceId
      ? t('variables.title')
      : group.name || t('designer.dataTab.unknownConnection')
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
      const result = await deleteTag.mutateAsync({ id: tagId, projectId })

      // The server removed the bindings from the screen documents: the open
      // designer (saved, see `openScreenBusy`) loads its new version at once.
      void queryClient.invalidateQueries({ queryKey: screenKeys.all })
      void queryClient.invalidateQueries({ queryKey: tagUsageKeys.project(projectId) })

      setSelected((current) => (current?.id === tagId ? null : current))
      setDeletingTag(null)
      const cleanup = result.cleanup
      toast.success(
        cleanup?.bindings
          ? t('designer.dataTab.toast.deletedWithBindings', {
              count: cleanup.bindings,
              screens: cleanup.screenIds.length,
            })
          : t('designer.dataTab.toast.deleted'),
      )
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
  const selectedVariable = selectedTag ? variableById.get(selectedTag.id) : undefined
  const visibleTagIds = useMemo(() => {
    const ids = new Set<string>()
    for (const { index } of virtualRows) {
      const row = resolveTagListRow(layout, index)
      if (row.kind !== 'tag') continue
      const group = layout.groups[row.groupIndex]
      const offset = pageOffset(row.position)
      const tag = pageByKey.get(pageKey(group.datasourceId, offset))?.items[row.position - offset]
      if (tag) ids.add(tag.id)
    }
    if (selectedVariable) ids.add(selectedVariable.id)
    return [...ids]
  }, [layout, pageByKey, selectedVariable, virtualRows])
  const variableValues = useTagValues(projectId, {
    mode: 'live',
    consumer: 'designer',
    tagIds: visibleTagIds,
  })
  const variableReading = selectedVariable ? variableValues.data?.values[selectedVariable.id] : undefined

  const copySetVar = async (name: string) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(`await ctx.setVar(${JSON.stringify(name)}, value)`)
      setCopiedSnippet(true)
      setTimeout(() => setCopiedSnippet(false), 2000)
      toast.success(t('variables.snippetCopied'))
    } catch {
      toast.error(t('variables.copyFailed'))
    }
  }

  const isSelectedTagVariable = Boolean(
    selectedVariable || (selectedTag && selectedTag.datasourceId === internalDatasourceId),
  )

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground select-none">
      {/* Header */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-6 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-base font-semibold text-foreground">{t('designer.dataTab.title')}</h2>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
              {(summary?.total ?? 0).toLocaleString()}
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {t('designer.dataTab.connectionCount', { count: groups.length })}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            onClick={refreshData}
            disabled={loading}
            className="text-muted-foreground hover:text-foreground"
            title={t('designer.dataTab.refresh')}
            aria-label={t('designer.dataTab.refresh')}
          >
            <RefreshCw size={14} className={cn(loading && 'animate-spin')} />
          </Button>
          {canEdit && (
            <Button type="button" onClick={() => setVariableForm({ variable: null })}>
              <Plus className="size-4" aria-hidden="true" />
              <span>{t('variables.add')}</span>
            </Button>
          )}
          {onClose && (
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground"
              aria-label={t('common.close')}
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,1fr)_360px]">
        {/* List */}
        <section className="flex min-h-0 flex-col border-r border-border">
          <div className="shrink-0 px-4 pt-4 pb-2">
            <div className="relative">
              <Input
                id="tag-search-input"
                type="text"
                label={t('designer.dataTab.searchLabel')}
                labelClassName="sr-only"
                startIcon={<Search size={14} className="text-muted-foreground" />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('designer.dataTab.searchPlaceholder')}
                className="pr-8"
              />
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSearch('')}
                  aria-label={t('common.clearSearch')}
                  className="absolute top-1/2 right-1.5 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X size={12} />
                </Button>
              )}
            </div>
          </div>

          {/* Column headings */}
          <div className="mx-4 grid shrink-0 grid-cols-[minmax(0,1fr)_96px_minmax(110px,0.8fr)] items-center border-b border-border/70 px-3 py-2 text-xs font-medium text-muted-foreground">
            <span className="pl-6">{t('designer.dataTab.fields.name')}</span>
            <span>{t('designer.dataTab.fields.type')}</span>
            <span>{t('designer.properties.value')}</span>
          </div>

          {/* Virtual group and tag rows */}
          <div
            ref={setScrollContainer}
            onScroll={onVirtualScroll}
            className="min-h-0 flex-1 overflow-y-auto px-4"
            aria-busy={loading}
          >
            {!summary && summaryQuery.isError ? (
              <div className="space-y-3 px-6 py-16 text-center" role="alert">
                <p className="text-xs font-medium text-destructive">
                  {getErrorMessage(summaryQuery.error, t('designer.dataTab.loadError'))}
                </p>
                <Button variant="outline" size="sm" onClick={refreshData}>
                  {t('designer.dataTab.refresh')}
                </Button>
              </div>
            ) : !summary ? (
              <div className="flex items-center justify-center gap-2 py-16 text-xs text-muted-foreground" role="status">
                <RefreshCw size={14} className="animate-spin" aria-hidden="true" />
                {t('designer.dataTab.loadingTags')}
              </div>
            ) : groups.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <p className="text-xs font-medium text-foreground">
                  {q ? t('designer.dataTab.noMatch', { search: q }) : t('designer.dataTab.empty')}
                </p>
                <p className="mx-auto mt-1 max-w-xs text-[11px] text-muted-foreground">
                  {q ? t('designer.sidebar.clearFilter') : t('designer.dataTab.selectHint')}
                </p>
              </div>
            ) : (
              <div className="relative w-full" style={{ height: virtualTotalHeight }}>
                {virtualRows.map(({ index, top, height }) => {
                  const row = resolveTagListRow(layout, index)
                  const group = layout.groups[row.groupIndex]
                  const style = { position: 'absolute' as const, top, left: 0, right: 0, height }

                  if (row.kind === 'group') {
                    const collapsed = collapsedGroups[group.datasourceId] ?? false
                    const name = groupName(group)
                    const dragIds = groupTagIds(group)
                    const isInternal = group.datasourceId === internalDatasourceId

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
                        className="flex h-full w-full items-center justify-start gap-2 rounded-lg px-3 text-left hover:bg-muted/60"
                      >
                        {collapsed ? (
                          <ChevronRight size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                        ) : (
                          <ChevronDown size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                        )}
                        {isInternal && <Variable size={13} className="shrink-0 text-primary" aria-hidden="true" />}
                        <span className="min-w-0 truncate text-[13px] font-semibold text-foreground" title={name}>
                          {name}
                        </span>
                        <span className="shrink-0 text-xs font-semibold text-muted-foreground tabular-nums">
                          {group.count.toLocaleString()}
                        </span>
                      </Button>
                    )
                  }

                  const tag = tagAt(group, row.position)
                  if (!tag) {
                    return (
                      <div
                        key={`pending:${group.datasourceId}:${row.position}`}
                        style={style}
                        aria-hidden="true"
                        className="grid grid-cols-[minmax(0,1fr)_96px_minmax(110px,0.8fr)] items-center border-b border-border/60 pr-3 pl-9"
                      >
                        <span className="h-3 w-2/5 animate-pulse rounded bg-muted" />
                        <span className="h-3 w-10 animate-pulse rounded bg-muted" />
                      </div>
                    )
                  }

                  const isSelected = selectedTag?.id === tag.id
                  const reading = variableValues.data?.values[tag.id]
                  const hasValue = reading && !/^bad/i.test(reading.quality) && reading.value !== undefined
                  const valueText = hasValue ? formatVariableValue(reading.value, 120) : '—'

                  return (
                    <div key={tag.id} style={style} className="relative">
                      <Button
                        draggable
                        onDragStart={(event) => startTagDrag(event, [tag.id])}
                        title={t('designer.tools.dragTagHint')}
                        onClick={() => handleSelectRow(tag)}
                        type="button"
                        variant="ghost"
                        className={cn(
                          'grid h-full w-full grid-cols-[minmax(0,1fr)_96px_minmax(110px,0.8fr)] items-center justify-start rounded-none border-b border-border/60 pr-3 pl-9 text-left text-xs font-normal',
                          onPickTag && 'pr-24',
                          isSelected
                            ? 'rounded-lg border-transparent bg-primary/10 hover:bg-primary/15'
                            : 'hover:rounded-lg hover:bg-muted/60',
                        )}
                      >
                        <span
                          className={cn(
                            'truncate pr-3 text-xs',
                            isSelected ? 'font-semibold text-primary' : 'font-medium text-foreground',
                          )}
                          title={tag.name}
                        >
                          {tag.name}
                        </span>
                        <span className="flex">
                          <TypeChip type={tag.type} />
                        </span>
                        <span
                          data-tag-value={tag.id}
                          className={cn(
                            'min-w-0 truncate font-mono text-xs tabular-nums',
                            hasValue ? 'text-foreground' : 'text-muted-foreground',
                          )}
                          title={hasValue ? `${valueText} · ${reading.quality}` : t('variables.valueUnavailable')}
                        >
                          {valueText}
                        </span>
                      </Button>
                      {onPickTag && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          className="absolute top-1/2 right-3 -translate-y-1/2"
                          onClick={() => onPickTag(tag)}
                        >
                          {t(attachedTagIds.includes(tag.id) ? 'tagManager.change' : 'tagManager.attach')}
                        </Button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {pagesResult.error && (
            <div
              className="shrink-0 border-t border-amber-500/30 bg-amber-500/10 px-4 py-2 text-[11px] text-amber-700 dark:text-amber-300"
              role="alert"
            >
              {t('designer.dataTab.pageLoadError')}
            </div>
          )}

          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
            <span className="truncate tabular-nums">
              {t('designer.dataTab.summary', {
                tags: t('designer.dataTab.tagCount', { count: summary?.matched ?? 0 }),
                connections: t('designer.dataTab.connectionCount', { count: groups.length }),
              })}
            </span>
            <span className="hidden truncate sm:inline">{t('designer.tools.dragTagHint')}</span>
          </div>
        </section>

        {/* Details of the selected tag or variable */}
        <aside className="min-h-0 overflow-y-auto bg-background">
          {selectedTag ? (
            <div className="space-y-6 p-6">
              <div className="space-y-3">
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <h3 className="truncate text-lg font-semibold text-foreground" title={selectedTag.name}>
                      {selectedTag.name}
                    </h3>
                    <TypeChip type={selectedTag.type} tone="primary" />
                  </div>
                  <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    {isSelectedTagVariable ? (
                      <Variable size={12} className="shrink-0" aria-hidden="true" />
                    ) : (
                      <Cable size={12} className="shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">
                      {isSelectedTagVariable ? t('variables.title') : selectedTag.source}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setMonitoringTag(selectedTag)}
                    title={t('monitoring.tagDialog.open')}
                  >
                    <BellRing aria-hidden="true" />
                    <span>{t('monitoring.tagDialog.open')}</span>
                  </Button>
                  {/* Not while picking: the usages dialog picks tags through this tab itself. */}
                  {!onPickTag && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => setUsagesTagId(selectedTag.id)}
                      title={t('designer.tagUsages.whereUsed')}
                    >
                      <ListTree aria-hidden="true" />
                      <span>{t('designer.tagUsages.whereUsed')}</span>
                    </Button>
                  )}
                  {canEdit && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() =>
                          selectedVariable
                            ? setVariableForm({ variable: selectedVariable })
                            : setRenamingTag(selectedTag)
                        }
                      >
                        <Pencil aria-hidden="true" />
                        <span>{selectedVariable ? t('variables.edit') : t('designer.dataTab.renameTag')}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => setDeletingTag(selectedTag)}
                        className="ml-auto text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        title={t('designer.dataTab.deleteTag')}
                        aria-label={t('designer.dataTab.deleteTag')}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {selectedVariable && (
                <DetailSection title={t('variables.valueSection')}>
                  <div className="space-y-2 rounded-xl border border-border bg-background p-3">
                    {variableReading && (
                      <p className="text-right font-mono text-[10px] text-muted-foreground">
                        {variableReading.quality}
                      </p>
                    )}
                    <pre
                      className="max-h-40 overflow-auto font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap text-foreground select-text"
                      aria-label={t('variables.currentValue')}
                    >
                      {variableReading
                        ? JSON.stringify(variableReading.value ?? null, null, 2)
                        : formatVariableValue(undefined) + ' · ' + t('variables.valueUnavailable')}
                    </pre>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void copySetVar(selectedVariable.name)}
                    className="w-full"
                  >
                    {copiedSnippet ? (
                      <Check className="text-emerald-500" aria-hidden="true" />
                    ) : (
                      <Copy aria-hidden="true" />
                    )}
                    <span>{t('variables.copySnippet')}</span>
                  </Button>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">{t('variables.scriptHelp')}</p>
                </DetailSection>
              )}

              <DetailSection title={t('designer.dataTab.sections.general')}>
                <DetailList
                  rows={[
                    { label: t('designer.dataTab.fields.name'), value: selectedTag.name },
                    {
                      label: t('designer.dataTab.fields.type'),
                      value: <TypeChip type={selectedTag.type} tone="primary" />,
                    },
                    {
                      label: t('designer.dataTab.fields.access'),
                      value: <DetailBadge tone="primary">{selectedTag.access || 'READ_WRITE'}</DetailBadge>,
                    },
                    { label: t('designer.dataTab.fields.unit'), value: selectedTag.unit || '—' },
                  ]}
                />
              </DetailSection>

              <DetailSection title={t('designer.dataTab.sections.source')}>
                <DetailList
                  rows={[
                    { label: t('designer.dataTab.fields.connection'), value: selectedTag.source },
                    { label: t('designer.dataTab.fields.address'), value: selectedTag.address || '—', mono: true },
                    {
                      label: t('designer.dataTab.fields.externalId'),
                      value: selectedTag.externalId || '—',
                      mono: true,
                    },
                  ]}
                />
              </DetailSection>
            </div>
          ) : (
            <div className="grid h-full place-items-center p-8 text-center">
              <div className="space-y-1">
                <p className="text-xs font-medium text-foreground">{t('designer.dataTab.detailTitle')}</p>
                <p className="max-w-xs text-[11px] text-muted-foreground">{t('designer.dataTab.selectHint')}</p>
              </div>
            </div>
          )}
        </aside>
      </div>

      <RenameTagDialog projectId={projectId} tag={renamingTag} onClose={() => setRenamingTag(null)} />
      {usagesTagId && (
        <TagUsagesDialog
          open
          onOpenChange={(open) => !open && setUsagesTagId(undefined)}
          projectId={projectId}
          screenId={screenId}
          initialTagId={usagesTagId}
        />
      )}
      {monitoringTag && (
        <TagMonitoringDialog
          projectId={projectId}
          tag={monitoringTag}
          canEdit={canEdit}
          onClose={() => setMonitoringTag(null)}
        />
      )}
      {variableForm && (
        <VariableFormDialog
          key={variableForm.variable?.id ?? 'new'}
          projectId={projectId}
          variable={variableForm.variable}
          onOpenChange={(open) => !open && setVariableForm(null)}
        />
      )}

      <AlertDialog open={Boolean(deletingTag)} onOpenChange={(open) => !open && setDeletingTag(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('designer.dataTab.deleteDialog.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('designer.dataTab.deleteDialog.description', { name: deletingTag?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deletingTag && (
            <TagDeleteImpactNotice
              projectId={projectId}
              tagId={deletingTag.id}
              onShowUsages={() => {
                setUsagesTagId(deletingTag.id)
                setDeletingTag(null)
              }}
            />
          )}
          {openScreenBusy && (
            <p className="text-xs text-muted-foreground">{t('designer.dataTab.deleteDialog.waitForSave')}</p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTag.isPending}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteTag.isPending || openScreenBusy}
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

/** Data type as a compact chip: neutral in the list, primary in the details. */
function TypeChip({ type, tone = 'neutral' }: { type: string; tone?: 'neutral' | 'primary' }) {
  return <DetailBadge tone={tone}>{typeLabel(type)}</DetailBadge>
}
