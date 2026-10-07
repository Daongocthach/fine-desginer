import { lazy, Suspense, useState } from 'react'
import { Loader2, Plus, RefreshCw, Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { useDebouncedValue } from '@/hooks'
import { cn } from '@/utils/cn'
import { SEARCH_DEBOUNCE_MS } from '../constants'
import { useInfiniteDatabaseConnections } from '../hooks'
import type { DatabaseConnection } from '../types'
import { getDatabaseConnectionErrorMessage } from '../utils/database-connection-errors'
import { DatabaseConnectionCard } from './DatabaseConnectionCard'
import { DeleteDatabaseConnectionDialog } from './DeleteDatabaseConnectionDialog'

const DatabaseConnectionFormDialog = lazy(() =>
  import('./DatabaseConnectionFormDialog').then((module) => ({ default: module.DatabaseConnectionFormDialog })),
)

interface DatabaseConnectionsSidebarPanelProps {
  projectId: string
  canManage: boolean
}

/** Expanded left-sidebar panel listing the project's database connections as cards. */
export function DatabaseConnectionsSidebarPanel({ projectId, canManage }: DatabaseConnectionsSidebarPanelProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS)
  const [formState, setFormState] = useState<{ connection: DatabaseConnection | null } | null>(null)
  const [deleting, setDeleting] = useState<DatabaseConnection | null>(null)

  const query = useInfiniteDatabaseConnections(projectId, debouncedSearch)
  const items = query.data?.pages.flatMap((page) => page.items) ?? []
  const total = query.data?.pages[0]?.total ?? 0
  const refreshing = query.isFetching && !query.isFetchingNextPage

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/30 px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-xs font-semibold">{t('databaseConnections.title')}</h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            {total}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            onClick={() => void query.refetch()}
            disabled={refreshing}
            className="size-7 text-muted-foreground hover:text-foreground"
            title={t('databaseConnections.refresh')}
            aria-label={t('databaseConnections.refresh')}
          >
            <RefreshCw size={13} className={cn(refreshing && 'animate-spin')} />
          </Button>
          {canManage && (
            <Button
              type="button"
              size="sm"
              onClick={() => setFormState({ connection: null })}
              className="h-7 gap-1 rounded-lg px-2 text-xs"
            >
              <Plus className="size-3.5" />
              <span>{t('databaseConnections.add')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="shrink-0 border-b border-border p-2.5">
        <div className="relative">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('databaseConnections.searchPlaceholder')}
            aria-label={t('databaseConnections.sidebar.searchLabel')}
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
        {!canManage && (
          <p className="mt-2 text-[11px] text-muted-foreground">{t('databaseConnections.sidebar.readOnly')}</p>
        )}
      </div>

      {/* Cards */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 [padding-bottom:max(2rem,env(safe-area-inset-bottom,0px)+1rem)]">
        {query.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground" role="status">
            <Loader2 className="size-4 animate-spin" />
            <span>{t('databaseConnections.loading')}</span>
          </div>
        ) : query.isError ? (
          <div className="space-y-3 py-6 text-center" role="alert">
            <p className="text-xs text-destructive">
              {getDatabaseConnectionErrorMessage(t, query.error, 'databaseConnections.loadError')}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
              {t('databaseConnections.retry')}
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="space-y-3 px-2 py-8 text-center">
            <p className="text-xs font-medium">
              {debouncedSearch ? t('databaseConnections.empty.noMatchTitle') : t('databaseConnections.empty.title')}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {debouncedSearch
                ? t('databaseConnections.empty.noMatchDescription')
                : t('databaseConnections.empty.description')}
            </p>
            {canManage && !debouncedSearch && (
              <Button type="button" size="sm" onClick={() => setFormState({ connection: null })} className="gap-1.5">
                <Plus className="size-4" />
                <span>{t('databaseConnections.add')}</span>
              </Button>
            )}
          </div>
        ) : (
          <ul className="space-y-2.5">
            {items.map((connection) => (
              <li key={connection.id}>
                <DatabaseConnectionCard
                  connection={connection}
                  projectId={projectId}
                  canManage={canManage}
                  onEdit={(next) => setFormState({ connection: next })}
                  onDelete={setDeleting}
                />
              </li>
            ))}
          </ul>
        )}

        {query.hasNextPage && !query.isError && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void query.fetchNextPage()}
            disabled={query.isFetchingNextPage}
            className="mt-3 w-full gap-1.5"
          >
            {query.isFetchingNextPage && <Loader2 className="size-3.5 animate-spin" />}
            <span>{t('databaseConnections.sidebar.loadMore')}</span>
          </Button>
        )}
      </div>

      {formState && (
        <Suspense fallback={null}>
          <DatabaseConnectionFormDialog
            open
            onOpenChange={(open) => !open && setFormState(null)}
            projectId={projectId}
            connection={formState.connection}
          />
        </Suspense>
      )}

      <DeleteDatabaseConnectionDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        projectId={projectId}
        connection={deleting}
      />
    </div>
  )
}
