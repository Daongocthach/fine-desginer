import { useCallback, useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  BellRing,
  ArrowRight,
  Binary,
  Braces,
  Cable,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Hash,
  Layers,
  Pencil,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Type,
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
import { Badge } from '@/common/components/ui/badge'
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
  useTagValues,
} from '@/features/tags/hooks'
import { VariableFormDialog } from '@/features/variables/components/VariableFormDialog'
import { useProjectVariables } from '@/features/variables/hooks'
import type { ProjectVariable } from '@/features/variables/types'
import { formatVariableValue } from '@/features/variables/utils/variable.utils'
import { useDesignerStoreApi } from '@/features/designer/stores/designer.store'
import { useDebouncedValue, useStableCallback, useVirtualRows } from '@/hooks'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { DESIGNER_TAG_MIME } from '../../constants/palette.constants'
import type { TagDragPayload } from '../../utils/binding.utils'
import { buildTagListLayout, resolveTagListRow } from '../../utils/tag-list-layout.utils'
import { RenameTagDialog } from './RenameTagDialog'
import { TagMonitoringDialog } from '@/features/monitoring/components/TagMonitoringDialog'

export interface ProjectDataTabProps {
  projectId: string
  canEdit?: boolean
  onPickTag?: (tag: { id: string; name: string; unit?: string | null }) => void
  attachedTagIds?: readonly string[]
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

function getTypeBadgeProps(type: string): { label: string; icon: typeof Hash; className: string } {
  const t = type.toLowerCase()
  if (t === 'bool' || t === 'boolean') {
    return {
      label: 'BOOL',
      icon: Binary,
      className:
        'border-emerald-500/25 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300',
    }
  }
  if (t === 'float' || t === 'real' || t === 'double') {
    return {
      label: 'FLOAT',
      icon: Hash,
      className: 'border-sky-500/25 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-300',
    }
  }
  if (t === 'string' || t === 'str') {
    return {
      label: 'STRING',
      icon: Type,
      className:
        'border-amber-500/25 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300',
    }
  }
  if (t === 'json') {
    return {
      label: 'JSON',
      icon: Braces,
      className:
        'border-purple-500/25 bg-purple-50 text-purple-700 dark:border-purple-500/30 dark:bg-purple-950/40 dark:text-purple-300',
    }
  }
  return {
    label: type.toUpperCase(),
    icon: Hash,
    className:
      'border-blue-500/25 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-950/40 dark:text-blue-300',
  }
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
export function ProjectDataTab({ projectId, canEdit = false, onPickTag, attachedTagIds = [] }: ProjectDataTabProps) {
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
  const [monitoringTag, setMonitoringTag] = useState<TableTagItem | null>(null)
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
  const selectedBadge = selectedTag ? getTypeBadgeProps(selectedTag.type) : null
  const SelectedTypeIcon = selectedBadge ? selectedBadge.icon : Hash

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground select-none">
      {/* Modern Glassmorphic Top Header Bar */}
      <header className="relative flex h-16 shrink-0 items-center justify-between border-b border-border/80 bg-gradient-to-r from-background via-muted/30 to-background px-6">
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-500/20">
            <Database size={18} className="drop-shadow-xs" aria-hidden="true" />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-background bg-emerald-500" />
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold tracking-tight text-foreground">{t('designer.dataTab.title')}</h2>
              <Badge variant="secondary" shape="pill" size="sm" className="font-mono text-[10px] font-semibold">
                {(summary?.total ?? 0).toLocaleString()}
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
              <span>
                {groups.length} {t('designer.dataTab.connectionCount', { count: groups.length }).toLowerCase()}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Radio size={11} className="animate-pulse" />
                Live Ready
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 pr-8 sm:pr-0">
          <Button
            size="sm"
            variant="ghost"
            onClick={refreshData}
            disabled={loading}
            className="h-8.5 w-8.5 rounded-lg p-0 text-muted-foreground hover:bg-muted hover:text-foreground"
            title={t('designer.dataTab.refresh')}
            aria-label={t('designer.dataTab.refresh')}
          >
            <RefreshCw size={14} className={cn(loading && 'animate-spin')} />
          </Button>

          {canEdit && (
            <Button
              type="button"
              size="sm"
              onClick={() => setVariableForm({ variable: null })}
              className="h-8.5 gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-sm transition-all hover:bg-primary/90 hover:shadow-md hover:shadow-primary/20"
            >
              <Plus size={14} aria-hidden="true" />
              <span>{t('variables.add')}</span>
            </Button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,1fr)_370px]">
        {/* Left Section: Search + Virtual List */}
        <section className="flex min-h-0 flex-col border-r border-border bg-card/40">
          {/* Search Bar with Quick Filter */}
          <div className="shrink-0 border-b border-border/70 p-3.5">
            <div className="relative">
              <Input
                id="tag-search-input"
                type="text"
                label={t('designer.dataTab.searchLabel')}
                startIcon={<Search size={14} className="text-muted-foreground" />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('designer.dataTab.searchPlaceholder')}
                className="h-9 pr-8 text-xs bg-background/80 rounded-lg border-border/80 focus:border-primary focus:ring-1 focus:ring-primary/20"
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

          {/* Table Header Bar */}
          <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_90px_minmax(90px,0.6fr)] items-center border-b border-border/80 bg-muted/40 px-4 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            <div className="flex items-center gap-1.5">
              <Tag size={12} className="text-muted-foreground/70" />
              <span>{t('designer.dataTab.fields.name')}</span>
            </div>
            <div className="flex items-center justify-end gap-1.5 text-right">
              <Binary size={12} className="text-muted-foreground/70" />
              <span>{t('designer.dataTab.fields.type')}</span>
            </div>
            <div className="pl-4 text-right">{t('designer.properties.value')}</div>
          </div>

          {/* Virtual Tag & Group Rows List */}
          <div
            ref={setScrollContainer}
            onScroll={onVirtualScroll}
            className="min-h-0 flex-1 overflow-y-auto font-sans"
            aria-busy={loading}
          >
            {!summary && summaryQuery.isError ? (
              <div className="px-6 py-16 text-center" role="alert">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive mb-3">
                  <X size={20} />
                </div>
                <p className="text-xs font-medium text-destructive">
                  {getErrorMessage(summaryQuery.error, t('designer.dataTab.loadError'))}
                </p>
                <Button variant="outline" size="sm" onClick={refreshData} className="mt-3 h-8 text-xs">
                  {t('designer.dataTab.refresh')}
                </Button>
              </div>
            ) : !summary ? (
              <div className="flex flex-col items-center justify-center py-20 text-center" role="status">
                <RefreshCw size={24} className="animate-spin text-primary/70 mb-3" />
                <p className="text-xs text-muted-foreground font-medium">{t('designer.dataTab.loadingTags')}</p>
              </div>
            ) : groups.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground mb-3">
                  <Search size={20} />
                </div>
                <p className="text-xs font-medium text-foreground">
                  {q ? t('designer.dataTab.noMatch', { search: q }) : t('designer.dataTab.empty')}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1 max-w-xs">
                  {q ? t('designer.sidebar.clearFilter') : t('designer.dataTab.selectHint')}
                </p>
              </div>
            ) : (
              /* Virtual Canvas Wrapper */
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
                        className={cn(
                          'group/grp flex h-11 w-full items-center justify-start gap-2.5 rounded-none border-b border-border/80 px-4 text-left font-medium transition-colors',
                          isInternal
                            ? 'bg-purple-500/5 hover:bg-purple-500/10 text-purple-900 dark:text-purple-200'
                            : 'bg-muted/50 hover:bg-muted text-foreground',
                        )}
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-transform group-hover/grp:text-foreground">
                          {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                        </span>

                        <div
                          className={cn(
                            'flex h-6 w-6 shrink-0 items-center justify-center rounded-md',
                            isInternal
                              ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400'
                              : 'bg-primary/10 text-primary',
                          )}
                        >
                          {isInternal ? <Variable size={13} /> : <Cable size={13} />}
                        </div>

                        <span className="min-w-0 flex-1 truncate text-xs font-semibold" title={name}>
                          {name}
                        </span>

                        <Badge
                          variant={isInternal ? 'default' : 'secondary'}
                          size="sm"
                          shape="pill"
                          className={cn(
                            'shrink-0 font-mono text-[10px]',
                            isInternal && 'bg-purple-500 text-white hover:bg-purple-600',
                          )}
                        >
                          {group.count.toLocaleString()}
                        </Badge>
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
                        className="grid h-10.5 grid-cols-[minmax(0,1fr)_90px_minmax(90px,0.6fr)] items-center border-b border-border/40 px-4 pl-12"
                      >
                        <span className="h-3 w-2/5 animate-pulse rounded bg-muted" />
                        <span className="ml-auto h-3 w-12 animate-pulse rounded bg-muted" />
                      </div>
                    )
                  }

                  const isSelected = selectedTag?.id === tag.id
                  const isTagInternal = tag.datasourceId === internalDatasourceId
                  const typeBadge = getTypeBadgeProps(tag.type)
                  const TypeIcon = typeBadge.icon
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
                          'group/row relative grid h-full w-full grid-cols-[minmax(0,1fr)_90px_minmax(90px,0.6fr)] items-center justify-start rounded-none border-b border-border/40 px-4 pl-11 text-left text-xs transition-all',
                          onPickTag && 'pr-24',
                          isSelected
                            ? 'bg-primary/10 font-semibold text-primary shadow-inner dark:bg-primary/15'
                            : 'text-foreground/90 hover:bg-muted/60',
                        )}
                      >
                        {/* Active indicator bar on selection */}
                        {isSelected && <span className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-r" />}

                        <div className="flex min-w-0 items-center gap-2 pr-3">
                          <span
                            className={cn(
                              'flex h-2 w-2 shrink-0 rounded-full',
                              isTagInternal ? 'bg-purple-500/70' : 'bg-sky-500/70',
                            )}
                          />
                          <span className="truncate font-mono text-[12px]" title={tag.name}>
                            {tag.name}
                          </span>
                        </div>

                        <div className="flex items-center justify-end">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-tight border',
                              typeBadge.className,
                            )}
                          >
                            <TypeIcon size={10} className="shrink-0" />
                            <span>{typeBadge.label}</span>
                          </span>
                        </div>
                        <span
                          data-tag-value={tag.id}
                          className={cn(
                            'min-w-0 truncate pl-4 text-right font-mono text-[11px] tabular-nums',
                            !hasValue && 'text-muted-foreground',
                          )}
                          title={hasValue ? `${valueText} · ${reading.quality}` : t('variables.valueUnavailable')}
                        >
                          {valueText}
                        </span>
                      </Button>
                      {onPickTag && (
                        <Button
                          type="button"
                          variant={attachedTagIds.includes(tag.id) ? 'outline' : 'default'}
                          size="xs"
                          className="absolute right-3 top-1/2 h-7 -translate-y-1/2"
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

          {/* Footer Summary Bar */}
          <div className="flex shrink-0 items-center justify-between border-t border-border bg-muted/30 px-4 py-2.5 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Layers size={12} className="text-muted-foreground/70" />
              {t('designer.dataTab.summary', {
                tags: t('designer.dataTab.tagCount', { count: summary?.matched ?? 0 }),
                connections: t('designer.dataTab.connectionCount', { count: groups.length }),
              })}
            </span>
            <span className="text-[10px] text-muted-foreground/60 hidden sm:inline">
              Kéo thả vào màn hình để gán widget
            </span>
          </div>
        </section>

        {/* Right Section: Tag / Variable Inspector & Live Value Panel */}
        <aside className="min-h-0 overflow-y-auto bg-gradient-to-b from-card/30 to-background">
          {selectedTag ? (
            <div className="divide-y divide-border/70">
              {/* Selected Item Hero Header */}
              <div className="p-5 bg-card/60 backdrop-blur-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border',
                          isSelectedTagVariable
                            ? 'border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300'
                            : 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300',
                        )}
                      >
                        {isSelectedTagVariable ? <Variable size={10} /> : <Cable size={10} />}
                        {isSelectedTagVariable ? t('variables.title') : t('designer.dataTab.sections.source')}
                      </span>

                      {selectedBadge && (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border',
                            selectedBadge.className,
                          )}
                        >
                          <SelectedTypeIcon size={10} />
                          {selectedBadge.label}
                        </span>
                      )}
                    </div>

                    <h3 className="truncate font-mono text-base font-bold text-foreground" title={selectedTag.name}>
                      {selectedTag.name}
                    </h3>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setMonitoringTag(selectedTag)}
                    className="h-8 shrink-0 gap-1.5 rounded-lg text-xs"
                    title={t('monitoring.tagDialog.open')}
                  >
                    <BellRing size={13} aria-hidden="true" />
                    <span>{t('monitoring.tagDialog.open')}</span>
                  </Button>
                  {canEdit && (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          selectedVariable
                            ? setVariableForm({ variable: selectedVariable })
                            : setRenamingTag(selectedTag)
                        }
                        className="h-8 gap-1.5 rounded-lg text-xs"
                      >
                        <Pencil size={13} aria-hidden="true" />
                        <span>{selectedVariable ? t('variables.edit') : t('designer.dataTab.renameTag')}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setDeletingTag(selectedTag)}
                        className="h-8 w-8 rounded-lg p-0 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                        title={t('designer.dataTab.deleteTag')}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* Internal Variable Special Value & Scripting Box */}
              {selectedVariable && (
                <DetailSection
                  title={t('variables.valueSection')}
                  icon={<Activity size={13} className="text-purple-500" />}
                >
                  <div className="space-y-3">
                    <div className="relative group/val rounded-xl border border-border bg-muted/40 p-3 shadow-inner">
                      <div className="flex items-center justify-between pb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/50">
                        <span className="flex items-center gap-1">
                          <Radio size={11} className="text-emerald-500 animate-pulse" />
                          <span>{t('variables.currentValue')}</span>
                        </span>
                        <span className="font-mono text-muted-foreground/80">
                          {variableReading?.quality ?? 'Quality: Good'}
                        </span>
                      </div>
                      <pre
                        className="mt-2.5 max-h-40 overflow-auto font-mono text-[11px] leading-relaxed text-foreground whitespace-pre-wrap break-all select-text"
                        aria-label={t('variables.currentValue')}
                      >
                        {variableReading
                          ? JSON.stringify(variableReading.value ?? null, null, 2)
                          : formatVariableValue(undefined) + ' · ' + t('variables.valueUnavailable')}
                      </pre>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void copySetVar(selectedVariable.name)}
                        className="h-8 flex-1 gap-1.5 rounded-lg border-purple-500/30 text-xs font-medium text-purple-700 hover:bg-purple-500/10 dark:text-purple-300"
                      >
                        {copiedSnippet ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                        <span>{t('variables.copySnippet')}</span>
                      </Button>
                    </div>

                    <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5 text-[11px] text-muted-foreground">
                      <p className="flex items-start gap-1.5">
                        <Sparkles size={13} className="shrink-0 text-purple-500 mt-0.5" />
                        <span>{t('variables.scriptHelp')}</span>
                      </p>
                    </div>
                  </div>
                </DetailSection>
              )}

              {/* General Specs */}
              <DetailSection
                title={t('designer.dataTab.sections.general')}
                icon={<Layers size={13} className="text-sky-500" />}
              >
                <div className="space-y-2.5">
                  <DetailRow label={t('designer.dataTab.fields.name')} value={selectedTag.name} mono />
                  <DetailRow label={t('designer.dataTab.fields.type')} value={selectedTag.type.toUpperCase()} />
                  <DetailRow label={t('designer.dataTab.fields.access')} value={selectedTag.access || 'READ_WRITE'} />
                  <DetailRow label={t('designer.dataTab.fields.unit')} value={selectedTag.unit || '—'} />
                </div>
              </DetailSection>

              {/* Source & Hardware Details */}
              <DetailSection
                title={t('designer.dataTab.sections.source')}
                icon={<Cable size={13} className="text-blue-500" />}
              >
                <div className="space-y-2.5">
                  <DetailRow label={t('designer.dataTab.fields.connection')} value={selectedTag.source} />
                  <DetailRow label={t('designer.dataTab.fields.address')} value={selectedTag.address || '—'} mono />
                  <DetailRow
                    label={t('designer.dataTab.fields.externalId')}
                    value={selectedTag.externalId || '—'}
                    mono
                  />
                </div>
              </DetailSection>

              {/* Canvas Binding Tip */}
              <div className="p-5">
                <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-primary">
                  <ArrowRight size={14} className="shrink-0" />
                  <span className="text-[11px] leading-tight">
                    Có thể kéo trực tiếp biến này vào Canvas hoặc vào ô thuộc tính trong Inspector để liên kết.
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid h-full place-items-center p-8 text-center text-xs text-muted-foreground">
              <div className="space-y-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                  <Tag size={20} />
                </div>
                <p className="font-medium text-foreground">{t('designer.dataTab.detailTitle')}</p>
                <p className="text-[11px] max-w-xs">{t('designer.dataTab.selectHint')}</p>
              </div>
            </div>
          )}
        </aside>
      </div>

      <RenameTagDialog projectId={projectId} tag={renamingTag} onClose={() => setRenamingTag(null)} />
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
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive font-semibold">
              {t('designer.dataTab.deleteDialog.title')}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs leading-relaxed">
              {t('designer.dataTab.deleteDialog.description', { name: deletingTag?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTag.isPending} className="rounded-xl">
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteTag.isPending}
              onClick={(event) => {
                event.preventDefault()
                void removeTag()
              }}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteTag.isPending ? t('common.deleting') : t('designer.dataTab.deleteTag')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function DetailSection({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <section className="px-5 py-4">
      <h4 className="mb-3 flex items-center gap-2 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
        {icon}
        <span>{title}</span>
      </h4>
      {children}
    </section>
  )
}

function DetailRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-card/60 px-3 py-2 text-xs">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd
        className={cn('max-w-[200px] truncate font-medium text-foreground text-right', mono && 'font-mono text-[11px]')}
        title={value}
      >
        {value}
      </dd>
    </div>
  )
}
