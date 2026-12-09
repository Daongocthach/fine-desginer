import { SidebarAddButton, SidebarFilterTabs, SidebarSearchHeader } from '@/common/components/ui/sidebar-panel'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { FolderPlus, RefreshCw } from 'lucide-react'
import { toast } from '@/common/components/ui/sonner'
import {
  useCreateScreenGroup,
  useDeleteScreen,
  useDeleteScreenGroup,
  useDuplicateScreen,
  useSaveScreenLayout,
  useScreenGroups,
  useUpdateScreenGroup,
} from '@/features/screens/hooks'
import { screenKeys } from '@/features/screens/screens.keys'
import { getScreen } from '@/features/screens/services'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { listScreenWidgets } from '@/features/widgets/services'
import { getErrorMessage } from '@/services/api'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { paths } from '@/constants/routes'
import type { Screen, ScreenGroup } from '@/features/screens/types'
import { nextCopyName } from '../../utils/widget-clipboard.utils'
import {
  buildScreenTree,
  planGroupPlacement,
  planGroupReparent,
  planScreenMove,
  type ScreenGroupNode,
} from '../../utils/screen-layout.utils'
import { useScreenDragDrop } from '../../hooks/useScreenDragDrop'
import { ScreenItem } from './ScreenItem'
import { ScreenListSection, TreeElbow } from './ScreenListSection'
import { ScreenGroupTree, type ScreenTreeContext } from './ScreenGroupTree'
import { ScreenGroupNameDialog } from './ScreenGroupNameDialog'
import { ScreenGroupHeaderActions } from './ScreenGroupHeaderActions'
import { ScreenRowActions, ScreenRowMenuItems } from './ScreenRowActions'
import { ScreenDeleteDialogs } from './ScreenDeleteDialogs'
import { cn } from '@/utils/cn'

export interface ProjectScreensTabProps {
  projectId: string
  currentScreenId: string
  screens: Screen[]
  onRefresh: () => Promise<void>
  onOpenCreateModal: () => void
  onOpenEditModal: (screen: Screen) => void
  /** EDIT access: create, edit, duplicate, delete, group and move screens. Read-only members only open them. */
  canEdit?: boolean
}

/** Grid/list switch: 28px icon buttons; the active one is a light grey chip. */
/** Preserves scroll position across screen navigations in the left sidebar. */
const screensTabScroll = new Map<string, number>()

type GroupDialogState = { mode: 'create'; parentId: string | null } | { mode: 'rename'; group: ScreenGroup } | null

export function ProjectScreensTab({
  projectId,
  currentScreenId,
  screens,
  onRefresh,
  onOpenCreateModal,
  onOpenEditModal,
  canEdit = true,
}: ProjectScreensTabProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [screenToDelete, setScreenToDelete] = useState<Screen | null>(null)
  const [groupDialog, setGroupDialog] = useState<GroupDialogState>(null)
  const [groupToDelete, setGroupToDelete] = useState<ScreenGroup | null>(null)
  const duplicateScreen = useDuplicateScreen()
  const deleteScreen = useDeleteScreen()
  const groupsQuery = useScreenGroups(projectId)
  const createGroup = useCreateScreenGroup(projectId)
  const updateGroup = useUpdateScreenGroup(projectId)
  const deleteGroup = useDeleteScreenGroup(projectId)
  const saveLayout = useSaveScreenLayout(projectId)
  const queryClient = useQueryClient()
  const listRef = useRef<HTMLDivElement>(null)
  const activeItemRef = useRef<HTMLElement | null>(null)

  const groups = useMemo(() => groupsQuery.data ?? [], [groupsQuery.data])
  const tree = useMemo(() => buildScreenTree(screens, groups), [screens, groups])
  const query = search.trim().toLowerCase()
  const [kindFilter, setKindFilter] = useState<'all' | 'page' | 'popup'>('all')
  const pageCount = useMemo(() => screens.filter((screen) => screen.type !== 'POPUP').length, [screens])
  // A search or a Page/Popup tab shows a flat list of the matching screens (no groups, no drag and drop).
  const searching = query !== '' || kindFilter !== 'all'
  const matches = useMemo(
    () =>
      screens.filter(
        (screen) =>
          (!query || screen.name.toLowerCase().includes(query)) &&
          (kindFilter === 'all' || (kindFilter === 'popup') === (screen.type === 'POPUP')),
      ),
    [screens, query, kindFilter],
  )

  const dnd = useScreenDragDrop(canEdit && !searching, (dragId, target) => {
    // Screens are dragged as "s:<id>", groups as "g:<id>". A group only accepts group targets.
    const id = dragId.slice(2)
    const plan = dragId.startsWith('g:')
      ? target.beforeGroupId !== undefined
        ? planGroupPlacement(tree, id, target.parentGroupId ?? null, target.beforeGroupId)
        : target.parentGroupId === undefined
          ? null
          : planGroupReparent(tree, id, target.parentGroupId)
      : target.beforeGroupId !== undefined
        ? null
        : planScreenMove(tree, id, target)
    if (!plan) return
    saveLayout.mutate(plan, {
      onError: (error) => toast.error(getErrorMessage(error, t('designer.screensTab.layoutFailed'))),
    })
  })

  const handleSelectScreen = useCallback(
    (targetScreenId: string) => {
      if (targetScreenId === currentScreenId) return
      if (listRef.current) {
        screensTabScroll.set(projectId, listRef.current.scrollTop)
      }
      navigate(paths.designer(targetScreenId))
    },
    [currentScreenId, navigate, projectId],
  )

  useLayoutEffect(() => {
    const container = listRef.current
    if (!container) return

    const saved = screensTabScroll.get(projectId)
    if (typeof saved === 'number') {
      container.scrollTop = saved
    }

    const activeEl = activeItemRef.current
    if (activeEl) {
      const containerRect = container.getBoundingClientRect()
      const elRect = activeEl.getBoundingClientRect()
      if (elRect.top < containerRect.top) {
        container.scrollTop -= containerRect.top - elRect.top
      } else if (elRect.bottom > containerRect.bottom) {
        container.scrollTop += elRect.bottom - containerRect.bottom
      }
    }

    const save = () => {
      screensTabScroll.set(projectId, container.scrollTop)
    }
    container.addEventListener('scroll', save, { passive: true })
    return () => {
      save()
      container.removeEventListener('scroll', save)
    }
  }, [projectId, currentScreenId])

  const handlePrefetch = useCallback(
    (targetScreenId: string) => {
      void queryClient.prefetchQuery({
        queryKey: screenKeys.detail(targetScreenId),
        queryFn: ({ signal }) => getScreen(targetScreenId, signal),
      })
      void queryClient.prefetchQuery({
        queryKey: widgetKeys.screen(targetScreenId),
        queryFn: ({ signal }) => listScreenWidgets(targetScreenId, signal),
      })
    },
    [queryClient],
  )

  const duplicate = (screen: Screen) =>
    duplicateScreen.mutate(
      {
        source: screen,
        name: nextCopyName(
          screen.name,
          screens.map((item) => item.name),
        ),
      },
      {
        onSuccess: (copy) => {
          toast.success(t('designer.screensTab.duplicated', { name: copy.name }))
          if (listRef.current) {
            screensTabScroll.set(projectId, listRef.current.scrollTop)
          }
          navigate(paths.designer(copy.id))
        },
        onError: (error) => toast.error(getErrorMessage(error, t('designer.screensTab.duplicateFailed'))),
      },
    )

  const confirmDelete = () => {
    const screen = screenToDelete
    if (!screen) return
    setScreenToDelete(null)
    deleteScreen.mutate(screen, {
      onSuccess: () => {
        toast.success(t('designer.screensTab.deleted', { name: screen.name }))
        if (screen.id === currentScreenId) {
          const next = screens.find((item) => item.id !== screen.id)
          if (next) {
            if (listRef.current) {
              screensTabScroll.set(projectId, listRef.current.scrollTop)
            }
            navigate(paths.designer(next.id))
          }
        }
      },
      onError: (error) => toast.error(getErrorMessage(error, t('designer.screensTab.deleteFailed'))),
    })
  }

  const confirmDeleteGroup = () => {
    const group = groupToDelete
    if (!group) return
    setGroupToDelete(null)
    deleteGroup.mutate(group.id, {
      onError: (error) => toast.error(getErrorMessage(error, t('designer.screensTab.groupFailed'))),
    })
  }

  const submitGroupName = (name: string) => {
    const dialog = groupDialog
    if (!dialog) return
    if (dialog.mode === 'create') {
      createGroup.mutate(
        { name, parentId: dialog.parentId },
        {
          onSuccess: (group) => {
            toast.success(t('designer.screensTab.groupCreated', { name: group.name }))
            setGroupDialog(null)
          },
          onError: (error) => toast.error(getErrorMessage(error, t('designer.screensTab.groupFailed'))),
        },
      )
      return
    }
    updateGroup.mutate(
      { groupId: dialog.group.id, name },
      {
        onSuccess: () => setGroupDialog(null),
        onError: (error) => toast.error(getErrorMessage(error, t('designer.screensTab.groupFailed'))),
      },
    )
  }

  const toggleGroupCollapsed = (group: ScreenGroup) =>
    updateGroup.mutate(
      { groupId: group.id, collapsed: !group.collapsed },
      {
        onError: (error) => toast.error(getErrorMessage(error, t('designer.screensTab.groupFailed'))),
      },
    )

  const rowActionProps = (screen: Screen) => ({
    onEdit: () => onOpenEditModal(screen),
    onDuplicate: () => duplicate(screen),
    duplicatePending: duplicateScreen.isPending,
    onDelete: () => setScreenToDelete(screen),
    deleteDisabled: screens.length <= 1 || deleteScreen.isPending,
  })
  const renderActions = (screen: Screen, buttonClassName?: string) =>
    canEdit && (
      <ScreenRowActions
        screen={screen}
        buttonClassName={buttonClassName}
        {...rowActionProps(screen)}
        deleteTooltip={screens.length <= 1 ? t('designer.screensTab.lastScreen') : t('designer.screensTab.delete')}
      />
    )
  const renderMenuItems = (screen: Screen) => <ScreenRowMenuItems {...rowActionProps(screen)} />

  /** One screen as it appears in a list; `bucket` is the group it sits in (null: ungrouped). */
  const renderScreen = (screen: Screen, bucket: string | null) => {
    const key = `s:${screen.id}`
    return (
      <ScreenItem
        key={screen.id}
        screen={screen}
        active={screen.id === currentScreenId}
        canEdit={canEdit}
        dropActive={dnd.overKey === key}
        dragHandlers={dnd.dragProps(key)}
        dropHandlers={dnd.dropProps(key, { groupId: bucket, beforeScreenId: screen.id })}
        renderActions={renderActions}
        renderMenuItems={renderMenuItems}
        onSelect={handleSelectScreen}
        onPrefetch={handlePrefetch}
        activeRef={(el) => {
          activeItemRef.current = el
        }}
      />
    )
  }

  const renderGroupActions = (node: ScreenGroupNode) =>
    canEdit && (
      <ScreenGroupHeaderActions
        groupName={node.group.name}
        onCreateChild={() => setGroupDialog({ mode: 'create', parentId: node.group.id })}
        onRename={() => setGroupDialog({ mode: 'rename', group: node.group })}
        onDelete={() => setGroupToDelete(node.group)}
      />
    )

  const treeContext: ScreenTreeContext = {
    dnd,
    emptyGroupText: t('designer.screensTab.groupEmpty'),
    renderScreen,
    renderGroupActions,
    parentIdOf: (groupId) => tree.parentOf.get(groupId) ?? null,
    onToggleGroup: toggleGroupCollapsed,
    collapseLabel: t('designer.screensTab.collapseGroup'),
    expandLabel: t('designer.screensTab.expandGroup'),
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await onRefresh()
    } finally {
      setRefreshing(false)
    }
  }

  const emptyText = searching ? t('designer.screensTab.noMatch') : t('designer.screensTab.empty')
  const hasGroups = tree.roots.length > 0
  const rootDropKey = 'u'
  const rootTarget = { groupId: null, beforeScreenId: null, parentGroupId: null }

  return (
    <div className="flex h-full flex-col bg-card">
      <SidebarSearchHeader
        title={t('designer.screensTab.title')}
        value={search}
        onChange={setSearch}
        placeholder={t('designer.screensTab.searchPlaceholder')}
        label={t('designer.screensTab.searchLabel')}
        clearLabel={t('common.clearSearch')}
        actions={
          <>
            {canEdit && <SidebarAddButton label={t('screens.form.submitCreate')} onClick={onOpenCreateModal} />}
            {canEdit && (
              <SimpleTooltip content={t('designer.screensTab.createGroup')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setGroupDialog({ mode: 'create', parentId: null })}
                  aria-label={t('designer.screensTab.createGroup')}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <FolderPlus size={14} />
                </Button>
              </SimpleTooltip>
            )}
            <SimpleTooltip content={t('designer.screensTab.refresh')}>
              <Button
                size="icon-sm"
                variant="ghost"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
                aria-label={t('designer.screensTab.refresh')}
                className="text-muted-foreground hover:text-foreground"
              >
                <RefreshCw size={14} className={cn(refreshing && 'animate-spin')} />
              </Button>
            </SimpleTooltip>
          </>
        }
      />
      <SidebarFilterTabs
        label={t('designer.screensTab.filterLabel')}
        value={kindFilter}
        onChange={setKindFilter}
        tabs={[
          { id: 'all', label: t('common.all'), count: screens.length },
          { id: 'page', label: t('designer.screensTab.filterPage'), count: pageCount },
          { id: 'popup', label: t('designer.screensTab.filterPopup'), count: screens.length - pageCount },
        ]}
      />

      <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-2 pb-8">
        {searching ? (
          <ScreenListSection
            title={t('designer.screensTab.pages')}
            count={matches.length}
            empty={matches.length === 0}
            emptyText={emptyText}
          >
            {matches.length > 0 && (
              <div className="space-y-0.5">{matches.map((screen) => renderScreen(screen, null))}</div>
            )}
          </ScreenListSection>
        ) : hasGroups ? (
          <>
            <div className="space-y-1">
              {tree.roots.map((node) => (
                <ScreenGroupTree key={node.group.id} node={node} depth={0} ctx={treeContext} />
              ))}
            </div>
            <ScreenListSection
              title={t('designer.screensTab.ungrouped')}
              count={tree.ungrouped.length}
              dropHandlers={dnd.dropProps(rootDropKey, rootTarget)}
              dropActive={dnd.overKey === rootDropKey}
              railed
              empty={tree.ungrouped.length === 0}
              emptyText={t('designer.screensTab.groupEmpty')}
            >
              {tree.ungrouped.map((screen) => (
                <div key={screen.id} className="relative">
                  <TreeElbow />
                  {renderScreen(screen, null)}
                </div>
              ))}
            </ScreenListSection>
          </>
        ) : (
          <ScreenListSection
            title={t('designer.screensTab.pages')}
            count={tree.ungrouped.length}
            dropHandlers={dnd.dropProps(rootDropKey, rootTarget)}
            dropActive={dnd.overKey === rootDropKey}
            empty={tree.ungrouped.length === 0}
            emptyText={emptyText}
          >
            <div className="space-y-0.5">{tree.ungrouped.map((screen) => renderScreen(screen, null))}</div>
          </ScreenListSection>
        )}
      </div>

      <ScreenGroupNameDialog
        open={groupDialog !== null}
        title={
          groupDialog?.mode === 'rename'
            ? t('designer.screensTab.renameGroup')
            : groupDialog?.mode === 'create' && groupDialog.parentId
              ? t('designer.screensTab.createSubGroup')
              : t('designer.screensTab.createGroup')
        }
        initialName={groupDialog?.mode === 'rename' ? groupDialog.group.name : ''}
        pending={createGroup.isPending || updateGroup.isPending}
        onOpenChange={(open) => !open && setGroupDialog(null)}
        onSubmit={submitGroupName}
      />
      <ScreenDeleteDialogs
        screenToDelete={screenToDelete}
        groupToDelete={groupToDelete}
        onCancelScreen={() => setScreenToDelete(null)}
        onConfirmScreen={confirmDelete}
        onCancelGroup={() => setGroupToDelete(null)}
        onConfirmGroup={confirmDeleteGroup}
      />
    </div>
  )
}
