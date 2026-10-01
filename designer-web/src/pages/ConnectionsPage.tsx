import { useMemo, useState } from 'react'
import { Cable, Plus, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ListPagination } from '@/common/components/data-table'
import { EmptyState, ErrorBanner, LoadingState } from '@/common/components/feedback'
import { SearchField } from '@/common/components/SearchField'
import { Button } from '@/common/components/ui/button'
import {
  useConnectionList,
  useDatasourceConnectionStatuses,
  useDatasources,
  type Datasource,
} from '@/features/datasources'
import { ConnectionFormDialog } from '@/features/datasources/components/ConnectionFormDialog'
import { ConnectionsTable } from '@/features/datasources/components/ConnectionsTable'
import { DeleteConnectionDialog } from '@/features/datasources/components/DeleteConnectionDialog'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { getErrorMessage } from '@/services/api'

const NO_DATASOURCES: Datasource[] = []

/** System page for global connections shared by every project. */
export default function ConnectionsPage() {
  const { t } = useTranslation()
  const datasourcesQuery = useDatasources()
  const datasources = datasourcesQuery.data ?? NO_DATASOURCES
  const datasourceIds = useMemo(() => datasources.map(({ id }) => id), [datasources])
  const statusesQuery = useDatasourceConnectionStatuses(datasourceIds)
  const { search, setSearch, sort, toggleSort, visible, pagination } = useConnectionList(datasources)
  const [formState, setFormState] = useState<{ datasource: Datasource | null } | null>(null)
  const [deleting, setDeleting] = useState<Datasource | null>(null)
  const isFetching = datasourcesQuery.isFetching || statusesQuery.isFetching
  const openCreate = () => setFormState({ datasource: null })

  return (
    <DashboardLayout breadcrumb={t('nav.connections')}>
      <div className="flex-1 flex flex-col space-y-5 min-h-0">
        {datasourcesQuery.isError && (
          <ErrorBanner message={getErrorMessage(datasourcesQuery.error, t('connections.loadError'))} />
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3 shrink-0">
          <SearchField value={search} onChange={setSearch} placeholder={t('connections.searchPlaceholder')} />
          <div className="flex items-end gap-2.5 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => void Promise.all([datasourcesQuery.refetch(), statusesQuery.refetch()])}
              disabled={isFetching}
              aria-label={t('connections.refresh')}
              title={t('connections.refresh')}
            >
              <RefreshCw size={16} className={isFetching ? 'animate-spin' : undefined} />
            </Button>
            <Button type="button" onClick={openCreate} className="gap-2 font-semibold shadow-sm">
              <Plus size={18} className="stroke-[2.5]" />
              <span>{t('connections.add')}</span>
            </Button>
          </div>
        </div>

        {datasourcesQuery.isLoading ? (
          <LoadingState message={t('connections.loading')} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Cable}
            title={search ? t('connections.empty.noMatchTitle') : t('connections.empty.title')}
            description={search ? t('connections.empty.noMatchDescription') : t('connections.empty.description')}
            action={
              !search && (
                <Button type="button" onClick={openCreate} className="mt-4 gap-1.5 text-white" size="sm">
                  <Plus size={15} /> {t('connections.add')}
                </Button>
              )
            }
          />
        ) : (
          <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#0b1324] overflow-hidden shadow-sm">
            <ConnectionsTable
              datasources={pagination.pageItems}
              statuses={statusesQuery.data}
              sort={sort}
              onSort={toggleSort}
              onEdit={(datasource) => setFormState({ datasource })}
              onDelete={setDeleting}
            />
            <ListPagination pagination={pagination} itemsLabel={t('pagination.connections')} />
          </div>
        )}
      </div>

      <ConnectionFormDialog
        open={Boolean(formState)}
        protocolSelectable
        datasource={formState?.datasource}
        existing={datasources}
        onClose={() => setFormState(null)}
      />
      <DeleteConnectionDialog datasource={deleting} onClose={() => setDeleting(null)} />
    </DashboardLayout>
  )
}
