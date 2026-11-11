import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, Search, X } from 'lucide-react'
import { SidebarAddButton, SidebarPanelTitle } from '@/common/components/ui/sidebar-panel'
import { CountBadge } from '@/common/components/ui/count-badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { useRestApiFunctions } from '../hooks/useRestApiFunctions'
import { filterRestFunctions } from '../utils/rest-api-function.utils'
import { RestApiClientDialog } from './RestApiClientDialog'
import { RestApiFunctionList } from './RestApiFunctionList'

/** Left-sidebar panel: the project's saved requests. Opens the full-screen REST client. */
export function RestApiSidebarPanel({ projectId, canEdit }: { projectId: string; canEdit: boolean }) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const { query, functions } = useRestApiFunctions(projectId)
  const items = filterRestFunctions(functions, search)
  const [dialog, setDialog] = useState<{ key: number; functionId: string | null } | null>(null)
  const refreshing = query.isFetching && !query.isLoading
  const openDialog = (functionId: string | null) =>
    setDialog((previous) => ({ key: (previous?.key ?? 0) + 1, functionId }))

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <SidebarPanelTitle>{t('restApi.title')}</SidebarPanelTitle>
          <CountBadge value={functions.length} />
        </div>
        <div className="flex items-center gap-1">
          <SimpleTooltip content={t('restApi.refresh')}>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => void query.refetch()}
              disabled={refreshing}
              className="text-muted-foreground hover:text-foreground"
              aria-label={t('restApi.refresh')}
            >
              <RefreshCw size={13} className={cn(refreshing && 'animate-spin')} />
            </Button>
          </SimpleTooltip>
          <SidebarAddButton label={t('restApi.newRequest')} onClick={() => openDialog(null)} />
        </div>
      </div>

      <div className="shrink-0 px-3 pt-2.5 pb-2">
        <div className="relative">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('restApi.searchPlaceholder')}
            aria-label={t('restApi.searchLabel')}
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
        {!canEdit && <p className="mt-2 text-2xs text-muted-foreground">{t('restApi.readOnly')}</p>}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3 [padding-bottom:max(2rem,env(safe-area-inset-bottom,0px)+1rem)]">
        {query.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground" role="status">
            <Spinner className="size-4" />
            <span>{t('restApi.loading')}</span>
          </div>
        ) : query.isError ? (
          <div className="space-y-3 py-6 text-center" role="alert">
            <p className="text-xs text-destructive">{t('restApi.loadError')}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
              {t('restApi.retry')}
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="space-y-3 px-2 py-8 text-center">
            <p className="text-xs font-medium">{search.trim() ? t('restApi.noMatch') : t('restApi.empty')}</p>
            {!search.trim() && <p className="text-2xs text-muted-foreground">{t('restApi.emptyDescription')}</p>}
          </div>
        ) : (
          <RestApiFunctionList items={items} onSelect={(item) => openDialog(item.id)} />
        )}
      </div>

      {dialog && (
        <RestApiClientDialog
          key={dialog.key}
          projectId={projectId}
          canEdit={canEdit}
          initialFunctionId={dialog.functionId}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
