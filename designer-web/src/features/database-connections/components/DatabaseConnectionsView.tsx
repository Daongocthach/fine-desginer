import { useState } from 'react'
import { DatabaseZap, Plus, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ListPagination } from '@/common/components/data-table'
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
} from '@/common/components/feedback'
import { SearchField } from '@/common/components/SearchField'
import { Button } from '@/common/components/ui/button'
import { useDebouncedValue } from '@/hooks'
import {
  DATABASE_CONNECTIONS_PAGE_SIZE,
  SEARCH_DEBOUNCE_MS,
} from '../constants'
import { useDatabaseConnections } from '../hooks'
import { DatabaseConnection } from '../types'
import { getDatabaseConnectionErrorMessage } from '../utils/database-connection-errors'
import { toServerPagination } from '../utils/database-connection.utils'
import { DatabaseConnectionFormDialog } from './DatabaseConnectionFormDialog'
import { DatabaseConnectionsTable } from './DatabaseConnectionsTable'
import { DeleteDatabaseConnectionDialog } from './DeleteDatabaseConnectionDialog'

interface DatabaseConnectionsViewProps {
  projectId: string
  canManage: boolean
}

export function DatabaseConnectionsView({
  projectId,
  canManage,
}: DatabaseConnectionsViewProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DATABASE_CONNECTIONS_PAGE_SIZE)

  const [formState, setFormState] = useState<{
    connection: DatabaseConnection | null
  } | null>(null)
  const [deleting, setDeleting] = useState<DatabaseConnection | null>(null)

  const handleSearchChange = (next: string) => {
    setSearch(next)
    setPage(1)
  }

  const params = {
    q: debouncedSearch || undefined,
    offset: (page - 1) * pageSize,
    limit: pageSize,
  }

  const { data, isLoading, isError, error, isFetching, refetch } =
    useDatabaseConnections(projectId, params)

  const items = data?.items ?? []
  const total = data?.total ?? 0

  const pagination = toServerPagination({
    total,
    page,
    pageSize,
    setPage,
    setPageSize,
  })

  return (
    <div className="flex-1 flex flex-col space-y-4 min-h-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            {t('databaseConnections.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('databaseConnections.description')}
          </p>
        </div>
        {canManage && (
          <Button
            type="button"
            onClick={() => setFormState({ connection: null })}
            className="gap-1.5"
          >
            <Plus className="size-4" />
            <span>{t('databaseConnections.add')}</span>
          </Button>
        )}
      </div>

      {/* Search & Actions Bar */}
      <div className="flex items-center gap-2">
        <div className="flex-1 max-w-sm">
          <SearchField
            value={search}
            onChange={handleSearchChange}
            placeholder={t('databaseConnections.searchPlaceholder')}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => void refetch()}
          disabled={isFetching}
          aria-label={t('databaseConnections.refresh')}
          title={t('databaseConnections.refresh')}
        >
          <RefreshCw
            className={`size-4 ${isFetching ? 'animate-spin' : ''}`}
          />
        </Button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0">
        {isLoading ? (
          <LoadingState message={t('databaseConnections.loading')} />
        ) : isError ? (
          <div className="space-y-3">
            <ErrorBanner
              message={getDatabaseConnectionErrorMessage(
                t,
                error,
                'databaseConnections.loadError',
              )}
            />
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t('databaseConnections.retry')}
            </Button>
          </div>
        ) : items.length === 0 ? (
          debouncedSearch ? (
            <EmptyState
              icon={DatabaseZap}
              title={t('databaseConnections.empty.noMatchTitle')}
              description={t('databaseConnections.empty.noMatchDescription')}
            />
          ) : (
            <EmptyState
              icon={DatabaseZap}
              title={t('databaseConnections.empty.title')}
              description={t('databaseConnections.empty.description')}
              action={
                canManage ? (
                  <Button
                    type="button"
                    onClick={() => setFormState({ connection: null })}
                    className="gap-1.5"
                  >
                    <Plus className="size-4" />
                    <span>{t('databaseConnections.add')}</span>
                  </Button>
                ) : undefined
              }
            />
          )
        ) : (
          <div className="rounded-xl border bg-card text-card-foreground shadow-xs flex flex-col overflow-hidden">
            <DatabaseConnectionsTable
              connections={items}
              projectId={projectId}
              canManage={canManage}
              onEdit={(conn) => setFormState({ connection: conn })}
              onDelete={(conn) => setDeleting(conn)}
            />
            <ListPagination
              pagination={pagination}
              itemsLabel={t('pagination.databaseConnections')}
            />
          </div>
        )}
      </div>

      {/* Dialogs */}
      <DatabaseConnectionFormDialog
        open={Boolean(formState)}
        onOpenChange={(open) => !open && setFormState(null)}
        projectId={projectId}
        connection={formState?.connection ?? null}
      />

      <DeleteDatabaseConnectionDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        projectId={projectId}
        connection={deleting}
      />
    </div>
  )
}
