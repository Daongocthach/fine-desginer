import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, AlertTriangle, ArrowLeft, RefreshCw, Search, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { ROUTES } from '@/constants/routes'
import {
  errorLogsService,
  type ErrorLogLevel,
  type SystemErrorLogEntry,
} from '@/features/system/services/error-logs.service'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { cn } from '@/utils/cn'

type LevelFilter = 'all' | ErrorLogLevel

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString()
}

export default function ErrorLogsPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [level, setLevel] = useState<LevelFilter>('all')
  const [search, setSearch] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const logsQuery = useQuery({
    queryKey: ['system-error-logs', level, search],
    queryFn: () => errorLogsService.list({ level, search, limit: 200 }),
    refetchInterval: 10_000,
  })

  const clearMutation = useMutation({
    mutationFn: () => errorLogsService.clear(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['system-error-logs'] })
      toast.success(t('settings.errorLogs.cleared'))
    },
    onError: () => {
      toast.error(t('settings.errorLogs.clearFailed'))
    },
  })

  const items: SystemErrorLogEntry[] = logsQuery.data?.items ?? []

  return (
    <DashboardLayout
      title={t('settings.errorLogs.pageTitle')}
      subtitle={t('settings.errorLogs.pageSubtitle')}
      contentClassName="md:px-8 md:py-6"
    >
      <div className="flex w-full flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button asChild variant="outline" size="sm" className="h-9">
            <Link to={ROUTES.settings}>
              <ArrowLeft size={14} />
              {t('settings.backToSettings')}
            </Link>
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => void logsQuery.refetch()}
              disabled={logsQuery.isFetching}
            >
              <RefreshCw size={14} className={cn(logsQuery.isFetching && 'animate-spin')} />
              {t('settings.resources.refresh')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 text-destructive hover:text-destructive"
              onClick={() => clearMutation.mutate()}
              disabled={clearMutation.isPending || items.length === 0}
            >
              <Trash2 size={14} />
              {t('settings.errorLogs.clear')}
            </Button>
          </div>
        </div>

        <Card className="overflow-hidden border border-border">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-4 py-3">
            <div className="relative min-w-[240px] flex-1 max-w-md">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('settings.errorLogs.searchPlaceholder')}
                className="h-9 pl-9"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(['all', 'error', 'warn'] as const).map((item) => (
                <Button
                  key={item}
                  type="button"
                  size="sm"
                  variant={level === item ? 'default' : 'outline'}
                  className="h-8 px-3 text-xs"
                  onClick={() => setLevel(item)}
                >
                  {t(`settings.errorLogs.levels.${item}`)}
                </Button>
              ))}
              <span className="ml-2 text-xs text-muted-foreground">
                {t('settings.errorLogs.count', { count: logsQuery.data?.total ?? 0 })}
              </span>
            </div>
          </div>

          {logsQuery.isLoading ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">{t('systemHealth.loading')}</p>
          ) : items.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">{t('settings.errorLogs.empty')}</p>
          ) : (
            <div className="divide-y divide-border">
              {items.map((entry) => {
                const isError = entry.level === 'error'
                const expanded = expandedId === entry.id
                return (
                  <div key={entry.id} className="px-4 py-3 text-sm transition-colors hover:bg-muted/30">
                    <div className="flex flex-wrap items-start gap-2.5">
                      <Badge
                        variant={isError ? 'destructive' : 'secondary'}
                        className={cn(
                          'mt-0.5 gap-1 uppercase text-[10px]',
                          !isError && 'border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-400',
                        )}
                      >
                        {isError ? <AlertCircle size={11} /> : <AlertTriangle size={11} />}
                        {entry.level}
                      </Badge>
                      <span className="mt-0.5 shrink-0 font-mono text-xs text-muted-foreground">
                        {formatTimestamp(entry.timestamp)}
                      </span>
                      <Badge variant="outline" className="mt-0.5 font-mono text-[11px] font-medium">
                        {entry.context}
                      </Badge>
                      <p className="min-w-[200px] flex-1 break-words font-mono text-xs leading-5 text-foreground">
                        {entry.message}
                      </p>
                      {entry.stack && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs text-muted-foreground"
                          onClick={() => setExpandedId(expanded ? null : entry.id)}
                        >
                          {expanded ? t('settings.errorLogs.hideStack') : t('settings.errorLogs.showStack')}
                        </Button>
                      )}
                    </div>
                    {expanded && entry.stack && (
                      <pre className="mt-2 overflow-x-auto rounded-md bg-muted/60 p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
                        {entry.stack}
                      </pre>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      </div>
    </DashboardLayout>
  )
}
