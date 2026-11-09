import { SidebarPanelTitle, SidebarAddButton } from '@/common/components/ui/sidebar-panel'
import { useState } from 'react'
import { RefreshCw, Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { CountBadge } from '@/common/components/ui/count-badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useDebouncedValue } from '@/hooks'
import { cn } from '@/utils/cn'
import { SEARCH_DEBOUNCE_MS } from '../constants'
import { useInfiniteDatabaseConnections } from '../hooks'
import type { DatabaseConnection } from '../types'
import { getDatabaseConnectionErrorMessage } from '../utils/database-connection-errors'
import { DatabaseQueryTagList } from '@/features/datasources/components/DatabaseQueryTagList'
import { DatabaseConnectionCard } from './DatabaseConnectionCard'
import { DeleteDatabaseConnectionDialog } from './DeleteDatabaseConnectionDialog'
import { DatabaseConnectionFormDialog } from './DatabaseConnectionFormDialog'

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
      <div className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <SidebarPanelTitle>{t('databaseConnections.title')}</SidebarPanelTitle>
          <CountBadge value={total} />
        </div>
        <div className="flex items-center gap-1">
          <SimpleTooltip content={t('databaseConnections.refresh')}>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => void query.refetch()}
              disabled={refreshing}
              className="text-muted-foreground hover:text-foreground"
              aria-label={t('databaseConnections.refresh')}
            >
              <RefreshCw size={13} className={cn(refreshing && 'animate-spin')} />
            </Button>
          </SimpleTooltip>
          {canManage && (
            <SidebarAddButton label={t('databaseConnections.add')} onClick={() => setFormState({ connection: null })} />
          )}
        </div>
      </div>

      {/* Search */}
      <div className="shrink-0 px-3 pt-2.5 pb-2">
        <div className="relative">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('databaseConnections.searchPlaceholder')}
            aria-label={t('databaseConnections.sidebar.searchLabel')}
            startIcon={<Search size={14} className="text-muted-foreground" />}
            className="pr-8"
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
          <p className="mt-2 text-2xs text-muted-foreground">{t('databaseConnections.sidebar.readOnly')}</p>
        )}
      </div>

      {/* Cards */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 [padding-bottom:max(2rem,env(safe-area-inset-bottom,0px)+1rem)]">
        {query.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground" role="status">
            <Spinner className="size-4" />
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
            <p className="text-2xs text-muted-foreground">
              {debouncedSearch
                ? t('databaseConnections.empty.noMatchDescription')
                : t('databaseConnections.empty.description')}
            </p>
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
            {query.isFetchingNextPage && <Spinner className="size-3.5" />}
            <span>{t('databaseConnections.sidebar.loadMore')}</span>
          </Button>
        )}

        {items.length > 0 && (
          <DatabaseQueryTagList
            projectId={projectId}
            canEdit={canManage}
            className="mt-4 border-t border-b-0 px-0 pt-3"
            listClassName=""
          />
        )}
        <DatabaseQueryTagList
          type="HTTP_API"
          projectId={projectId}
          canEdit={canManage}
          className="mt-4 border-t border-b-0 px-0 pt-3"
          listClassName=""
        />
      </div>

      {formState && (
        <DatabaseConnectionFormDialog
          open
          onOpenChange={(open) => !open && setFormState(null)}
          projectId={projectId}
          connection={formState.connection}
        />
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
