import { SidebarAddButton, SidebarFilterTabs, SidebarSearchHeader } from '@/common/components/ui/sidebar-panel'
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, PlusCircle, RefreshCw, X } from 'lucide-react'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Button } from '@/common/components/ui/button'
import { Skeleton } from '@/common/components/ui/skeleton'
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
import { protocolLabel } from '@/features/datasources/utils'
import { cn } from '@/utils/cn'
import { DESIGNER_TAG_MIME } from '../../constants/palette.constants'
import type { TagDragPayload } from '../../utils/binding.utils'
import { buildTagListLayout, resolveTagListRow } from '../../utils/tag-list-layout.utils'
import { toTableItem, type TableTagItem } from '../../utils/tag-table-item.utils'
import { RenameTagDialog } from './RenameTagDialog'
import { TagMonitoringDialog } from '@/features/monitoring/components/TagMonitoringDialog'
import { TagUsagesDialog } from '../TagUsagesDialog'
import { TagDeleteDialog } from './TagDeleteDialog'
import { TagListRow } from './TagListRow'
import { TagGroupHeader } from './TagGroupHeader'
import { useUsedTagIds } from '../../hooks/useUsedTagIds'
import { DatabaseQueryTagList } from '@/features/datasources/components/DatabaseQueryTagList'
import { useShowTagUsagesOnCanvas } from '../../hooks/useShowTagUsagesOnCanvas'
import {
  useRevealTagInDataTab,
  useSelectedWidgetTagIds,
  type RevealTagInDataTabRequest,
} from '../../hooks/useRevealTagInDataTab'

export interface ProjectDataTabProps {
  projectId: string
  canEdit?: boolean
  onPickTag?: (tag: { id: string; name: string; unit?: string | null }) => void
  attachedTagIds?: readonly string[]
  revealTagRequest?: RevealTagInDataTabRequest | null
  /** Shows a close button in the header when the tab is hosted in a dialog. */
  onClose?: () => void
}

/** Row heights in px; must match the layout classes below and virtual scroll maths. */
const GROUP_ROW_HEIGHT = 44
const TAG_ROW_HEIGHT = 56
/** The search is sent once typing pauses. */
const SEARCH_DEBOUNCE_MS = 300
/** Pages not cached yet are fetched once scrolling pauses, not for every row passed. */
const SCROLL_SETTLE_MS = 120

const EMPTY_GROUPS: TagListGroup[] = []

/** Tabs under the search box: every source, internal variables only, or connection tags only. */
type TagKindFilter = 'all' | 'internal' | 'connections'
const countOf = (groups: readonly TagListGroup[]) => groups.reduce((total, group) => total + group.count, 0)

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
  revealTagRequest,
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
  const internalGroups = useMemo(
    () => summaryGroups.filter((group) => group.datasourceId === internalDatasourceId),
    [internalDatasourceId, summaryGroups],
  )
  const connectionGroups = useMemo(
    () => summaryGroups.filter((group) => group.datasourceId !== internalDatasourceId),
    [internalDatasourceId, summaryGroups],
  )
  const allGroups = useMemo(() => [...internalGroups, ...connectionGroups], [connectionGroups, internalGroups])
  const [kindFilter, setKindFilter] = useState<TagKindFilter>('all')
  const groups =
    kindFilter === 'internal' ? internalGroups : kindFilter === 'connections' ? connectionGroups : allGroups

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
    offset: scrollOffset,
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

  /** The group header row, also pinned to the top of the list while its tags scroll under it. */
  const renderGroupHeader = (group: TagListGroup, groupIndex: number, style: CSSProperties, pinned = false) => {
    const internal = group.datasourceId === internalDatasourceId
    const name = groupName(group)
    const dragIds = groupTagIds(group)
    return (
      <TagGroupHeader
        key={`${pinned ? 'pinned' : 'group'}:${group.datasourceId}`}
        style={style}
        name={name}
        protocol={internal || !group.type ? undefined : protocolLabel(group.type)}
        count={group.count}
        collapsed={collapsedGroups[group.datasourceId] ?? false}
        internal={internal}
        first={pinned || groupIndex === 0}
        pinned={pinned}
        tooltip={
          group.count > TAG_LIST_PAGE_SIZE
            ? `${name} — ${t('designer.dataTab.groupDragLimit', { limit: TAG_LIST_PAGE_SIZE })}`
            : name
        }
        onToggle={() => toggleGroup(group.datasourceId)}
        onDragStart={dragIds ? (event) => startTagDrag(event, dragIds) : undefined}
      />
    )
  }

  // Header of the group under the top edge, once its own header has scrolled out of view;
  // the next header pushes it up as it arrives.
  const pinnedHeader = (() => {
    const firstRow = virtualRows.find((row) => row.top + row.height > scrollOffset)
    if (!firstRow) return null
    const ref = resolveTagListRow(layout, firstRow.index)
    if (ref.kind === 'group' && firstRow.top >= scrollOffset) return null
    const nextStart = layout.starts[ref.groupIndex + 1]
    const nextTop = virtualRows.find((row) => row.index === nextStart)?.top
    const push = nextTop === undefined ? 0 : Math.min(0, nextTop - scrollOffset - GROUP_ROW_HEIGHT)
    return { groupIndex: ref.groupIndex, push }
  })()

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((current) => ({ ...current, [groupId]: !current[groupId] }))
  }

  const refreshData = () => {
    void refreshTagList()
  }

  const selectedWidgetTagIds = useSelectedWidgetTagIds()
  const resetKindFilter = useCallback(() => setKindFilter('all'), [])
  const flashedTagId = useRevealTagInDataTab({
    request: revealTagRequest,
    layout,
    pageByKey,
    scrollToIndex,
    setSearch,
    resetKindFilter,
    setCollapsedGroups,
  })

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

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground select-none">
      <SidebarSearchHeader
        title={t('designer.dataTab.title')}
        inputId="tag-search-input"
        value={search}
        onChange={setSearch}
        placeholder={t('designer.dataTab.searchPlaceholder')}
        label={t('designer.dataTab.searchLabel')}
        clearLabel={t('common.clearSearch')}
        actions={
          <>
            {canEdit && (
              <SidebarAddButton label={t('variables.add')} onClick={() => setVariableForm({ variable: null })} />
            )}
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
          </>
        }
      />
      <SidebarFilterTabs
        label={t('designer.dataTab.filterLabel')}
        value={kindFilter}
        onChange={setKindFilter}
        tabs={[
          { id: 'all', label: t('common.all'), count: countOf(allGroups) },
          { id: 'internal', label: t('designer.dataTab.filterInternal'), count: countOf(internalGroups) },
          { id: 'connections', label: t('designer.dataTab.filterConnections'), count: countOf(connectionGroups) },
        ]}
      />

      {onPickTag && <DatabaseQueryTagList projectId={projectId} canEdit={canEdit} onPickTag={onPickTag} />}
      {/* Virtual group and tag rows */}
      <div
        ref={setScrollContainer}
        onScroll={onVirtualScroll}
        className="min-h-0 flex-1 overflow-y-auto px-3 pb-2"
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
          <>
            {pinnedHeader && (
              <div className="sticky top-0 z-10 h-0">
                {renderGroupHeader(
                  layout.groups[pinnedHeader.groupIndex],
                  pinnedHeader.groupIndex,
                  {
                    position: 'absolute',
                    top: pinnedHeader.push,
                    left: 0,
                    right: 0,
                    height: GROUP_ROW_HEIGHT,
                  },
                  true,
                )}
              </div>
            )}
            <div className="relative w-full" style={{ height: virtualTotalHeight }}>
              {virtualRows.map(({ index, top, height }) => {
                const row = resolveTagListRow(layout, index)
                const group = layout.groups[row.groupIndex]
                const style = { position: 'absolute' as const, top, left: 0, right: 0, height }

                if (row.kind === 'group') {
                  // The pinned copy stands in for a header scrolled (partly) out of view.
                  if (pinnedHeader?.groupIndex === row.groupIndex) return null
                  return renderGroupHeader(group, row.groupIndex, style)
                }

                const tag = tagAt(group, row.position)
                if (!tag) {
                  return (
                    <div
                      key={`pending:${group.datasourceId}:${row.position}`}
                      style={style}
                      aria-hidden="true"
                      className="flex items-center justify-between gap-3 pr-2 pl-8"
                    >
                      <Skeleton className="h-3 w-2/5 rounded" />
                      <Skeleton className="h-3 w-14 rounded" />
                    </div>
                  )
                }

                const variable = variableById.get(tag.id)
                const isVariable = Boolean(variable || tag.datasourceId === internalDatasourceId)

                const tagLower = tag.id.toLowerCase()

                return (
                  <div key={tag.id} style={style}>
                    <TagListRow
                      tag={tag}
                      used={usedTagIds.has(tagLower)}
                      highlighted={selectedWidgetTagIds.has(tagLower)}
                      flashed={flashedTagId === tagLower}
                      reading={tagValues.data?.values[tag.id]}
                      isVariable={isVariable}
                      showSource={Boolean(q)}
                      picking={Boolean(onPickTag)}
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
                              aria-label={t(
                                attachedTagIds.includes(tag.id) ? 'tagManager.change' : 'tagManager.attach',
                              )}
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
                      menu={{
                        canEdit,
                        showUsages: !onPickTag,
                        onMonitor: () => setMonitoringTag(tag),
                        onWhereUsed: () => void showUsagesOnCanvas(tag.id),
                        onReplaceTag: () => setUsagesTagId(tag.id),
                        onEdit: () => (variable ? setVariableForm({ variable }) : setRenamingTag(tag)),
                        onDelete: () => setDeletingTag(tag),
                      }}
                    />
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>

      {pagesResult.error && (
        <Alert variant="warning" className="shrink-0 rounded-none border-x-0 border-b-0 px-3 py-2">
          <AlertDescription className="text-2xs">{t('designer.dataTab.pageLoadError')}</AlertDescription>
        </Alert>
      )}

      <div className="flex shrink-0 items-center gap-3 border-t border-border bg-muted/20 px-3 py-1.5 text-2xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-primary" />
          <span>{t('designer.dataTab.legendUsed')}</span>
        </span>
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
