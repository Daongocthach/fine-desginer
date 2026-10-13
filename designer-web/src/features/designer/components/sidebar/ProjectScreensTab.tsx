import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  CopyPlus,
  House,
  LayoutGrid,
  Layers3,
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
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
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
}

export function ProjectScreensTab({
  currentScreenId,
  screens,
  onRefresh,
  onOpenCreateModal,
  onOpenEditModal,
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
  const renderActions = (screen: Screen, buttonClassName?: string) => (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className={buttonClassName}
        onClick={() => onOpenEditModal(screen)}
        aria-label={t('designer.screensTab.editNamed', { name: screen.name })}
        title={t('common.edit')}
      >
        <Pencil size={12} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className={buttonClassName}
        onClick={() => duplicate(screen)}
        disabled={duplicateScreen.isPending}
        aria-label={t('designer.screensTab.duplicateNamed', { name: screen.name })}
        title={t('designer.screensTab.duplicate')}
      >
        <CopyPlus size={12} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className={cn(buttonClassName, 'text-muted-foreground hover:text-destructive')}
        onClick={() => setScreenToDelete(screen)}
        disabled={screens.length <= 1 || deleteScreen.isPending}
        aria-label={t('designer.screensTab.deleteNamed', { name: screen.name })}
        title={screens.length <= 1 ? t('designer.screensTab.lastScreen') : t('designer.screensTab.delete')}
      >
        <Trash2 size={12} />
      </Button>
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
    <div className="flex h-full flex-col bg-white dark:bg-[#080e1a]">
      <div className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/50 px-3 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex min-w-0 items-center gap-2">
          <Layers3 size={15} className="shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-slate-900 dark:text-white">{t('designer.screensTab.title')}</h2>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {pages.length}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            size="icon-xs"
            variant="ghost"
            onClick={() => setPreference('screensView', 'grid')}
            aria-pressed={view === 'grid'}
            aria-label={t('designer.screensTab.viewGrid')}
            title={t('designer.screensTab.viewGrid')}
            className={cn(view === 'grid' && 'bg-slate-200/80 text-foreground dark:bg-slate-800')}
          >
            <LayoutGrid size={13} />
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            onClick={() => setPreference('screensView', 'list')}
            aria-pressed={view === 'list'}
            aria-label={t('designer.screensTab.viewList')}
            title={t('designer.screensTab.viewList')}
            className={cn(view === 'list' && 'bg-slate-200/80 text-foreground dark:bg-slate-800')}
          >
            <List size={13} />
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            title={t('designer.screensTab.refresh')}
            aria-label={t('designer.screensTab.refresh')}
          >
            <RefreshCw size={13} className={cn(refreshing && 'animate-spin')} />
          </Button>
        </div>
      </div>

      <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-800/80">
        <Button size="sm" variant="outline" className="h-9 w-full gap-1.5 text-xs" onClick={onOpenCreateModal}>
          <Plus size={13} aria-hidden="true" /> {t('screens.form.submitCreate')}
        </Button>
      </div>

      <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-800/80">
        <div className="relative">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('designer.screensTab.searchPlaceholder')}
            aria-label={t('designer.screensTab.searchLabel')}
            startIcon={<Search size={13} />}
            className="h-8 pl-8 pr-8 text-xs"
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

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 pb-8">
        <section className="space-y-1.5">
          <div className="flex items-center gap-2 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <LayoutTemplate size={13} aria-hidden="true" />
            <span>{t('designer.screensTab.pages')}</span>
            <span className="ml-auto font-mono">{pages.length}</span>
          </div>
          {pages.length === 0 ? (
            <p className="rounded-md border border-dashed border-slate-200 px-3 py-4 text-center text-[11px] text-slate-400 dark:border-slate-800">
              {search ? t('designer.screensTab.noMatch') : t('designer.screensTab.empty')}
            </p>
          ) : view === 'grid' ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5 pt-1">
              {pages.map((screen) => {
                const active = screen.id === currentScreenId
                return (
                  <li
                    key={screen.id}
                    className={cn(
                      'group relative rounded-lg border p-1.5 transition-colors',
                      active
                        ? 'border-blue-300 bg-blue-50 ring-1 ring-blue-300 dark:border-blue-800 dark:bg-[#102347] dark:ring-blue-800'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/40',
                    )}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-auto w-full flex-col items-stretch gap-1.5 rounded-md p-0 text-left hover:bg-transparent dark:hover:bg-transparent"
                      onClick={() => navigate(paths.designer(screen.id))}
                      onMouseEnter={() => handlePrefetch(screen.id)}
                      onFocus={() => handlePrefetch(screen.id)}
                      aria-current={active ? 'page' : undefined}
                      title={screen.name}
                    >
                      <ScreenThumbnail screen={screen} live={active} />
                      <span className="flex min-w-0 items-center gap-1.5 px-0.5 pb-0.5">
                        <span
                          className={cn(
                            'truncate text-xs font-medium',
                            active ? 'text-blue-950 dark:text-blue-100' : 'text-slate-700 dark:text-slate-200',
                          )}
                        >
                          {screen.name}
                        </span>
                        {screen.isStartup && <RootScreenIcon label={t('designer.screensTab.root')} />}
                        <span className="ml-auto shrink-0 font-mono text-[10px] font-normal text-slate-400">
                          {screen.width}×{screen.height}
                        </span>
                      </span>
                    </Button>
                    <div className="absolute right-2.5 top-2.5 flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white/95 p-0.5 opacity-0 shadow-sm backdrop-blur transition-opacity group-hover:opacity-100 focus-within:opacity-100 dark:border-slate-700 dark:bg-slate-900/95">
                      {renderActions(screen, 'h-6 w-6 shrink-0')}
                    </div>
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
                      ? 'border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-900 dark:bg-[#102347] dark:text-blue-100'
                      : 'text-slate-700 hover:bg-slate-100/70 dark:text-slate-300 dark:hover:bg-slate-800/60',
                  )}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-9 min-w-0 flex-1 justify-start gap-2 rounded-md px-2 text-xs font-medium"
                    onClick={() => navigate(paths.designer(screen.id))}
                    onMouseEnter={() => handlePrefetch(screen.id)}
                    onFocus={() => handlePrefetch(screen.id)}
                    aria-current={active ? 'page' : undefined}
                    title={screen.name}
                  >
                    <LayoutTemplate
                      size={15}
                      className={cn('shrink-0', active ? 'text-blue-600 dark:text-sky-400' : 'text-slate-400')}
                    />
                    <span className="truncate">{screen.name}</span>
                    {screen.isStartup && <RootScreenIcon label={t('designer.screensTab.root')} />}
                  </Button>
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
    <House size={12} role="img" aria-label={label} className="shrink-0 text-amber-500 dark:text-amber-400">
      <title>{label}</title>
    </House>
  )
}
