import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  CopyPlus,
  House,
  LayoutGrid,
  LayoutTemplate,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Search,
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
import { toast } from '@/common/components/ui/sonner'
import { useDeleteScreen, useDuplicateScreen } from '@/features/screens/hooks'
import { screenKeys } from '@/features/screens/screens.keys'
import { getScreen } from '@/features/screens/services'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { listScreenWidgets } from '@/features/widgets/services'
import { getErrorMessage } from '@/services/api'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { paths } from '@/constants/routes'
import type { Screen } from '@/features/screens/types'
import { nextCopyName } from '../../utils/widget-clipboard.utils'
import { useDesignerPreferences } from '../../stores/designer-preferences.store'
import { ScreenThumbnail } from './ScreenThumbnail'
import { cn } from '@/utils/cn'

export interface ProjectScreensTabProps {
  projectId: string
  currentScreenId: string
  screens: Screen[]
  onRefresh: () => Promise<void>
  onOpenCreateModal: () => void
  onOpenEditModal: (screen: Screen) => void
  /** EDIT access: create, edit, duplicate and delete screens. Read-only members only open them. */
  canEdit?: boolean
}

/** Grid/list switch: 28px icon buttons; the active one is a light grey chip. */
const VIEW_TOGGLE_CLASS_NAME =
  'w-7 px-0 text-foreground data-[state=on]:bg-secondary/80 data-[state=on]:text-foreground'

export function ProjectScreensTab({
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
  const duplicateScreen = useDuplicateScreen()
  const deleteScreen = useDeleteScreen()
  const queryClient = useQueryClient()
  const view = useDesignerPreferences((state) => state.screensView)
  const setPreference = useDesignerPreferences((state) => state.setPreference)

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
          if (next) navigate(paths.designer(next.id))
        }
      },
      onError: (error) => toast.error(getErrorMessage(error, t('designer.screensTab.deleteFailed'))),
    })
  }
  const renderActions = (screen: Screen, buttonClassName?: string) =>
    canEdit && (
      <>
        <SimpleTooltip content={t('common.edit')}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={buttonClassName}
            onClick={() => onOpenEditModal(screen)}
            aria-label={t('designer.screensTab.editNamed', { name: screen.name })}
          >
            <Pencil size={12} />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content={t('designer.screensTab.duplicate')}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={buttonClassName}
            onClick={() => duplicate(screen)}
            disabled={duplicateScreen.isPending}
            aria-label={t('designer.screensTab.duplicateNamed', { name: screen.name })}
          >
            <CopyPlus size={12} />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip
          content={screens.length <= 1 ? t('designer.screensTab.lastScreen') : t('designer.screensTab.delete')}
        >
          <span className="inline-flex">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className={cn(buttonClassName, 'text-muted-foreground hover:text-destructive')}
              onClick={() => setScreenToDelete(screen)}
              disabled={screens.length <= 1 || deleteScreen.isPending}
              aria-label={t('designer.screensTab.deleteNamed', { name: screen.name })}
            >
              <Trash2 size={12} />
            </Button>
          </span>
        </SimpleTooltip>
      </>
    )

  const pages = useMemo(() => {
    const query = search.trim().toLowerCase()
    return screens.filter((screen) => screen.type === 'PAGE' && (!query || screen.name.toLowerCase().includes(query)))
  }, [screens, search])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await onRefresh()
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-sm font-semibold text-foreground">{t('designer.screensTab.title')}</h2>
          <Badge variant="secondary" shape="pill" className="text-2xs text-muted-foreground tabular-nums">
            {pages.length}
          </Badge>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <ToggleGroup
            type="single"
            size="xs"
            value={view}
            onValueChange={(value) => value && setPreference('screensView', value as typeof view)}
            className="gap-0.5"
          >
            <SimpleTooltip content={t('designer.screensTab.viewGrid')}>
              <ToggleGroupItem
                value="grid"
                aria-label={t('designer.screensTab.viewGrid')}
                className={VIEW_TOGGLE_CLASS_NAME}
              >
                <LayoutGrid size={13} />
              </ToggleGroupItem>
            </SimpleTooltip>
            <SimpleTooltip content={t('designer.screensTab.viewList')}>
              <ToggleGroupItem
                value="list"
                aria-label={t('designer.screensTab.viewList')}
                className={VIEW_TOGGLE_CLASS_NAME}
              >
                <List size={13} />
              </ToggleGroupItem>
            </SimpleTooltip>
          </ToggleGroup>
          <SimpleTooltip content={t('designer.screensTab.refresh')}>
            <Button
              size="icon-xs"
              variant="ghost"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              aria-label={t('designer.screensTab.refresh')}
            >
              <RefreshCw size={13} className={cn(refreshing && 'animate-spin')} />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      <div className="shrink-0 space-y-2 border-b border-border px-4 py-3">
        {canEdit && (
          <Button variant="outline" className="w-full gap-1.5 text-xs" onClick={onOpenCreateModal}>
            <Plus size={13} aria-hidden="true" /> {t('screens.form.submitCreate')}
          </Button>
        )}
        <div className="relative">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('designer.screensTab.searchPlaceholder')}
            aria-label={t('designer.screensTab.searchLabel')}
            startIcon={<Search size={13} />}
            className="pl-8 pr-8 text-xs"
          />
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setSearch('')}
              aria-label={t('common.clearSearch')}
              className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X size={12} />
            </Button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 pb-8">
        <section className="space-y-1.5">
          <div className="flex items-center gap-2 px-1 text-xs font-semibold text-foreground">
            <span>{t('designer.screensTab.pages')}</span>
            <span className="ml-auto font-mono font-medium text-muted-foreground">{pages.length}</span>
          </div>
          {pages.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-2xs text-muted-foreground">
              {search ? t('designer.screensTab.noMatch') : t('designer.screensTab.empty')}
            </p>
          ) : view === 'grid' ? (
            <ul className="grid grid-cols-2 gap-2 pt-1">
              {pages.map((screen) => {
                const active = screen.id === currentScreenId
                return (
                  <li
                    key={screen.id}
                    className={cn(
                      'group relative min-w-0 rounded-lg border p-1.5 transition-colors',
                      active
                        ? 'border-primary/30 bg-primary/10 ring-1 ring-primary/30'
                        : 'border-border hover:border-muted-foreground/30 hover:bg-accent',
                    )}
                  >
                    <SimpleTooltip content={screen.name}>
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-auto w-full flex-col items-stretch gap-1.5 p-0 text-left hover:bg-transparent dark:hover:bg-transparent"
                        onClick={() => navigate(paths.designer(screen.id))}
                        onMouseEnter={() => handlePrefetch(screen.id)}
                        onFocus={() => handlePrefetch(screen.id)}
                        aria-current={active ? 'page' : undefined}
                      >
                        <ScreenThumbnail screen={screen} live={active} />
                        <span className="flex min-w-0 flex-col px-0.5 pb-0.5">
                          <span className="flex min-w-0 items-center gap-1">
                            <span
                              className={cn(
                                'truncate text-xs font-medium',
                                active ? 'text-foreground' : 'text-foreground/80',
                              )}
                            >
                              {screen.name}
                            </span>
                            {screen.isStartup && <RootScreenIcon label={t('designer.screensTab.root')} />}
                          </span>
                          <span className="font-mono text-3xs font-normal text-muted-foreground">
                            {screen.width}×{screen.height}
                          </span>
                        </span>
                      </Button>
                    </SimpleTooltip>
                    {canEdit && (
                      <div className="absolute right-2 top-2 flex items-center gap-0.5 rounded-lg border border-border bg-card/95 p-0.5 opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        {renderActions(screen, 'h-6 w-6 shrink-0')}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            pages.map((screen) => {
              const active = screen.id === currentScreenId
              return (
                <div
                  key={screen.id}
                  className={cn(
                    'group flex items-center gap-1 rounded-md border border-transparent pr-1 transition-colors',
                    active
                      ? 'border-primary/30 bg-primary/10 text-foreground'
                      : 'text-foreground/80 hover:bg-accent/70',
                  )}
                >
                  <SimpleTooltip content={screen.name}>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-9 min-w-0 flex-1 justify-start gap-2 px-2 text-xs font-medium"
                      onClick={() => navigate(paths.designer(screen.id))}
                      onMouseEnter={() => handlePrefetch(screen.id)}
                      onFocus={() => handlePrefetch(screen.id)}
                      aria-current={active ? 'page' : undefined}
                    >
                      <LayoutTemplate
                        size={15}
                        className={cn('shrink-0', active ? 'text-primary' : 'text-muted-foreground')}
                      />
                      <span className="truncate">{screen.name}</span>
                      {screen.isStartup && <RootScreenIcon label={t('designer.screensTab.root')} />}
                    </Button>
                  </SimpleTooltip>
                  {renderActions(screen, 'shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100')}
                </div>
              )
            })
          )}
        </section>
      </div>
      <AlertDialog open={Boolean(screenToDelete)} onOpenChange={(open) => !open && setScreenToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('designer.screensTab.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('designer.screensTab.deleteDescription', { name: screenToDelete?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>{t('designer.screensTab.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/** Marks the project's root (startup) screen. */
function RootScreenIcon({ label }: { label: string }) {
  return (
    <House size={12} role="img" aria-label={label} className="shrink-0 text-warning">
      <title>{label}</title>
    </House>
  )
}
