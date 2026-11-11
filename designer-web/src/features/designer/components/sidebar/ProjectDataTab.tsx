import { SidebarPanelTitle, SidebarAddButton } from '@/common/components/ui/sidebar-panel'
import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, ChevronDown, PlusCircle, RefreshCw, Search, X } from 'lucide-react'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Badge } from '@/common/components/ui/badge'
import { CountBadge } from '@/common/components/ui/count-badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Skeleton } from '@/common/components/ui/skeleton'
import { toast } from '@/common/components/ui/sonner'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { TagListGroup, TagListPage } from '@/features/tags/types'
import {
  TAG_LIST_PAGE_SIZE,
  useProjectTagPages,
  useProjectTagSummary,
  useRefreshTagList,
  useTagValues,
} from '@/features/tags/hooks'
import { VariableFormDialog } from '@/features/variables/components/VariableFormDialog'
import { useProjectVariables } from '@/features/variables/hooks'
import type { ProjectVariable } from '@/features/variables/types'
import { useDesignerStore } from '@/features/designer/stores/designer.store'
import { useDebouncedValue, useStableCallback, useVirtualRows } from '@/hooks'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { DESIGNER_TAG_MIME } from '../../constants/palette.constants'
import type { TagDragPayload } from '../../utils/binding.utils'
import { buildTagListLayout, resolveTagListRow } from '../../utils/tag-list-layout.utils'
import { toTableItem, type TableTagItem } from '../../utils/tag-table-item.utils'
import { RenameTagDialog } from './RenameTagDialog'
import { TagMonitoringDialog } from '@/features/monitoring/components/TagMonitoringDialog'
import { TagUsagesDialog } from '../TagUsagesDialog'
import { TagDeleteDialog } from './TagDeleteDialog'
import { TagListRow, TAG_ROW_GRID } from './TagListRow'
import { TagRowMenu } from './TagRowMenu'
import { useUsedTagIds } from '../../hooks/useUsedTagIds'
import { DatabaseQueryTagList } from '@/features/datasources/components/DatabaseQueryTagList'
import { useShowTagUsagesOnCanvas } from '../../hooks/useShowTagUsagesOnCanvas'

export interface ProjectDataTabProps {
  projectId: string
  canEdit?: boolean
  onPickTag?: (tag: { id: string; name: string; unit?: string | null }) => void
  attachedTagIds?: readonly string[]
  /** Shows a close button in the header when the tab is hosted in a dialog. */
  onClose?: () => void
}

/** Row heights in px; must match the layout classes below and virtual scroll maths. */
const GROUP_ROW_HEIGHT = 32
const TAG_ROW_HEIGHT = 32
/** The search is sent once typing pauses. */
const SEARCH_DEBOUNCE_MS = 300
/** Pages not cached yet are fetched once scrolling pauses, not for every row passed. */
const SCROLL_SETTLE_MS = 120

const EMPTY_GROUPS: TagListGroup[] = []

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
  const usedTagIds = useUsedTagIds(projectId)
  const refreshTagList = useRefreshTagList(projectId)
  const screenId = useDesignerStore((state) => state.screen?.id)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS)
  const summaryQuery = useProjectTagSummary(projectId, debouncedSearch)
  const summary = summaryQuery.data
  // The search of the layout shown (the previous one while a new search loads).
  const q = summary?.q ?? debouncedSearch
  const summaryGroups = summary?.groups ?? EMPTY_GROUPS
  const [deletingTag, setDeletingTag] = useState<TableTagItem | null>(null)
  const [renamingTag, setRenamingTag] = useState<TableTagItem | null>(null)
  const [monitoringTag, setMonitoringTag] = useState<TableTagItem | null>(null)
  const [usagesTagId, setUsagesTagId] = useState<string>()
  const showUsagesOnCanvas = useShowTagUsagesOnCanvas({ projectId, screenId, onShowDetails: setUsagesTagId })
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})

  // Internal variables are tags of the project's INTERNAL connection, listed here as their own group.
  const [variableForm, setVariableForm] = useState<{ variable: ProjectVariable | null } | null>(null)
  const variablesQuery = useProjectVariables(projectId)
  const variableById = useMemo(
    () => new Map((variablesQuery.data ?? []).map((variable) => [variable.id, variable])),
    [variablesQuery.data],
  )
  const internalDatasourceId = variablesQuery.data?.[0]?.datasourceId
  // Internal variables come first, then the connections in the server's (name) order.
  const groups = useMemo(() => {
    const internal = summaryGroups.filter((group) => group.datasourceId === internalDatasourceId)
    return internal.length
      ? [...internal, ...summaryGroups.filter((group) => !internal.includes(group))]
      : summaryGroups
  }, [internalDatasourceId, summaryGroups])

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

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((current) => ({ ...current, [groupId]: !current[groupId] }))
  }

  const refreshData = () => {
    void refreshTagList()
  }

  const loading = summaryQuery.isFetching || pagesResult.isFetching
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
    return [...ids]
  }, [layout, pageByKey, virtualRows])
  const tagValues = useTagValues(projectId, {
    mode: 'live',
    consumer: 'designer',
    tagIds: visibleTagIds,
  })

  const copySetVar = async (name: string) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(`await ctx.setVar(${JSON.stringify(name)}, value)`)
      toast.success(t('variables.snippetCopied'))
    } catch {
      toast.error(t('variables.copyFailed'))
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground select-none">
      {/* Header */}
      <header className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <SidebarPanelTitle>{t('designer.dataTab.title')}</SidebarPanelTitle>
          <CountBadge value={(summary?.total ?? 0).toLocaleString()} />
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <SimpleTooltip content={t('designer.dataTab.refresh')}>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={refreshData}
              disabled={loading}
              className="text-muted-foreground hover:text-foreground"
              aria-label={t('designer.dataTab.refresh')}
            >
              <RefreshCw size={14} className={cn(loading && 'animate-spin')} />
            </Button>
          </SimpleTooltip>
          {canEdit && (
            <SidebarAddButton label={t('variables.add')} onClick={() => setVariableForm({ variable: null })} />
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

      <div className="shrink-0 px-3 pt-2.5 pb-2">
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

      {onPickTag && <DatabaseQueryTagList projectId={projectId} canEdit={canEdit} onPickTag={onPickTag} />}
      {/* Virtual group and tag rows */}
      <div
        ref={setScrollContainer}
        onScroll={onVirtualScroll}
        className="min-h-0 flex-1 overflow-y-auto px-3"
        aria-busy={loading}
      >
        {!summary && summaryQuery.isError ? (
          <div className="space-y-3 px-4 py-12 text-center" role="alert">
            <p className="text-xs font-medium text-destructive">
              {getErrorMessage(summaryQuery.error, t('designer.dataTab.loadError'))}
            </p>
            <Button variant="outline" size="sm" onClick={refreshData}>
              {t('designer.dataTab.refresh')}
            </Button>
          </div>
        ) : !summary ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground" role="status">
            <Spinner className="size-3.5" />
            {t('designer.dataTab.loadingTags')}
          </div>
        ) : groups.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-xs font-medium text-foreground">
              {q ? t('designer.dataTab.noMatch', { search: q }) : t('designer.dataTab.empty')}
            </p>
            <p className="mx-auto mt-1 max-w-xs text-2xs text-muted-foreground">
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

                return (
                  <Button
                    key={`group:${group.datasourceId}`}
                    style={style}
                    type="button"
                    variant="ghost"
                    onClick={() => toggleGroup(group.datasourceId)}
                    draggable={Boolean(dragIds)}
                    onDragStart={dragIds ? (event) => startTagDrag(event, dragIds) : undefined}
                    aria-expanded={!collapsed}
                    aria-label={t('designer.dataTab.connectionGroup', { name })}
                    className="flex h-full w-full items-center justify-start gap-1.5 rounded-lg px-2 text-left hover:bg-accent/60"
                  >
                    <ChevronDown
                      size={14}
                      className={cn('shrink-0 text-muted-foreground transition-transform', collapsed && '-rotate-90')}
                      aria-hidden="true"
                    />
                    <SimpleTooltip
                      content={
                        group.count > TAG_LIST_PAGE_SIZE
                          ? `${name} — ${t('designer.dataTab.groupDragLimit', { limit: TAG_LIST_PAGE_SIZE })}`
                          : name
                      }
                    >
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">{name}</span>
                    </SimpleTooltip>
                    <CountBadge className="ml-auto" value={group.count.toLocaleString()} />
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
                    className={cn('grid items-center gap-2 pr-7 pl-[39px]', TAG_ROW_GRID)}
                  >
                    <Skeleton className="h-3 w-2/5 rounded" />
                    <Skeleton className="h-3 w-14 rounded" />
                  </div>
                )
              }

              const variable = variableById.get(tag.id)
              const isVariable = Boolean(variable || tag.datasourceId === internalDatasourceId)

              return (
                <div key={tag.id} style={style} className="pl-[15px]">
                  <TagListRow
                    tag={tag}
                    used={usedTagIds.has(tag.id.toLowerCase())}
                    reading={tagValues.data?.values[tag.id]}
                    isLast={row.position === group.count - 1}
                    picking={Boolean(onPickTag)}
                    badge={
                      variable?.scope === 'SESSION' ? (
                        <Badge variant="outline" className="shrink-0 px-1 py-0 text-3xs leading-4">
                          {t('variables.scope.badge')}
                        </Badge>
                      ) : undefined
                    }
                    onDragStart={(event) => startTagDrag(event, [tag.id])}
                    actions={
                      onPickTag && (
                        <SimpleTooltip
                          content={t(attachedTagIds.includes(tag.id) ? 'tagManager.change' : 'tagManager.attach')}
                        >
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className={cn(
                              'size-7 rounded-full transition-colors',
                              attachedTagIds.includes(tag.id)
                                ? 'text-primary hover:bg-primary/10'
                                : 'text-muted-foreground hover:bg-primary/10 hover:text-primary',
                            )}
                            aria-label={t(attachedTagIds.includes(tag.id) ? 'tagManager.change' : 'tagManager.attach')}
                            onClick={() => onPickTag(tag)}
                          >
                            {attachedTagIds.includes(tag.id) ? (
                              <CheckCircle2 className="size-4" aria-hidden="true" />
                            ) : (
                              <PlusCircle className="size-4" aria-hidden="true" />
                            )}
                          </Button>
                        </SimpleTooltip>
                      )
                    }
                    tooltipActions={
                      <TagRowMenu
                        name={tag.name}
                        isVariable={isVariable}
                        canEdit={canEdit}
                        showUsages={!onPickTag}
                        onMonitor={() => setMonitoringTag(tag)}
                        onWhereUsed={() => void showUsagesOnCanvas(tag.id)}
                        onReplaceTag={() => setUsagesTagId(tag.id)}
                        onCopySnippet={() => void copySetVar(tag.name)}
                        onEdit={() => (variable ? setVariableForm({ variable }) : setRenamingTag(tag))}
                        onDelete={() => setDeletingTag(tag)}
                      />
                    }
                  />
                </div>
              )
            })}
          </div>
        )}
      </div>

      {pagesResult.error && (
        <Alert variant="warning" className="shrink-0 rounded-none border-x-0 border-b-0 px-3 py-2">
          <AlertDescription className="text-2xs">{t('designer.dataTab.pageLoadError')}</AlertDescription>
        </Alert>
      )}

      <div className="shrink-0 truncate border-t border-border px-3 py-1.5 text-2xs text-muted-foreground tabular-nums">
        {t('designer.dataTab.summary', {
          tags: t('designer.dataTab.tagCount', { count: summary?.matched ?? 0 }),
          connections: t('designer.dataTab.connectionCount', { count: groups.length }),
        })}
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
      <TagDeleteDialog
        projectId={projectId}
        tag={deletingTag}
        onClose={() => setDeletingTag(null)}
        onShowUsages={setUsagesTagId}
      />
    </div>
  )
}
