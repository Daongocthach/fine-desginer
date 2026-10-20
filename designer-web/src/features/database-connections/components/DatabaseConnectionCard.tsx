import {
  ChevronDown,
  ChevronRight,
  Clock3,
  Database,
  Loader2,
  Lock,
  Pencil,
  PlugZap,
  Table2,
  Trash2,
  User,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { cn } from '@/utils/cn'
import { formatDateParts } from '@/utils/date.utils'
import { DATABASE_TYPE_LABELS } from '../constants'
import { useTestSavedDatabaseConnection } from '../hooks'
import type { DatabaseConnection, DatabaseType } from '../types'
import { databaseTestErrorKey, getDatabaseConnectionErrorMessage } from '../utils/database-connection-errors'
import { DatabaseSchemaBrowser } from './DatabaseSchemaBrowser'

/** Short engine mark and accent colors for the card's type tile. */
const TYPE_TILE: Record<DatabaseType, { mark: string; className: string }> = {
  POSTGRESQL: {
    mark: 'PG',
    className: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30',
  },
  MYSQL: {
    mark: 'My',
    className:
      'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
  },
  SQL_SERVER: {
    mark: 'MS',
    className: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30',
  },
}

interface DatabaseConnectionCardProps {
  connection: DatabaseConnection
  projectId: string
  canManage: boolean
  onEdit: (connection: DatabaseConnection) => void
  onDelete: (connection: DatabaseConnection) => void
}

export function DatabaseConnectionCard({
  connection,
  projectId,
  canManage,
  onEdit,
  onDelete,
}: DatabaseConnectionCardProps) {
  const { t, i18n } = useTranslation()
  const testMutation = useTestSavedDatabaseConnection(projectId)
  const testing = testMutation.isPending
  const [schemaOpen, setSchemaOpen] = useState(false)
  const schemaPanelId = `db-schema-panel-${connection.id}`

  const handleTest = () => {
    testMutation.mutate(
      { id: connection.id },
      {
        onSuccess: (result) => {
          if (result.success) {
            toast.success(t('databaseConnections.toast.testSucceeded', { name: connection.name }))
          } else {
            toast.warning(
              t('databaseConnections.toast.testFailed', {
                name: connection.name,
                message: t(databaseTestErrorKey(result.errorCode)),
              }),
            )
          }
        },
        onError: (err) => {
          toast.error(getDatabaseConnectionErrorMessage(t, err, 'databaseConnections.loadError'))
        },
      },
    )
  }

  const tile = TYPE_TILE[connection.type]
  const endpointText = connection.host.includes(':')
    ? `[${connection.host}]:${connection.port}`
    : `${connection.host}:${connection.port}`
  const { date, time } = formatDateParts(connection.lastTestedAt, i18n.language)
  const testedAtText = connection.lastTestedAt && date !== '—' ? `${date} ${time}` : null

  const status = testing ? 'testing' : (connection.lastTestStatus ?? 'untested')
  const statusLabel =
    status === 'testing'
      ? t('databaseConnections.status.testing')
      : status === 'SUCCESS'
        ? t('databaseConnections.sidebar.statusOk')
        : status === 'FAILED'
          ? t('databaseConnections.sidebar.statusFailed')
          : t('databaseConnections.status.untested')
  const failureText =
    !testing && connection.lastTestStatus === 'FAILED' ? t(databaseTestErrorKey(connection.lastTestErrorCode)) : null

  return (
    <Card className="group overflow-hidden rounded-2xl shadow-xs transition-all hover:border-primary/40 hover:shadow-md">
      <div className="space-y-3 p-3">
        {/* Identity + status */}
        <div className="flex items-start gap-2.5">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold tracking-tight ring-1 ring-inset',
              tile.className,
            )}
            aria-hidden
          >
            {tile.mark}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[13px] font-semibold leading-5 text-foreground" title={connection.name}>
              {connection.name}
            </h3>
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span>{DATABASE_TYPE_LABELS[connection.type]}</span>
              {connection.tlsEnabled && (
                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <Lock className="size-2.5" aria-hidden />
                  TLS
                </span>
              )}
            </p>
          </div>
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium',
              status === 'SUCCESS' && 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
              status === 'FAILED' && 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
              status === 'testing' && 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
              status === 'untested' && 'bg-muted text-muted-foreground',
            )}
          >
            {status === 'testing' ? (
              <Loader2 className="size-2.5 animate-spin" aria-hidden />
            ) : (
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  status === 'SUCCESS' && 'bg-emerald-500',
                  status === 'FAILED' && 'bg-rose-500',
                  status === 'untested' && 'bg-muted-foreground/50',
                )}
                aria-hidden
              />
            )}
            {statusLabel}
          </span>
        </div>

        {/* Connection details */}
        <div className="space-y-1.5 rounded-xl bg-muted/50 px-2.5 py-2">
          <p
            className="truncate font-mono text-[11px] font-medium text-foreground"
            title={`${t('databaseConnections.sidebar.host')}: ${endpointText}`}
          >
            {endpointText}
          </p>
          <div className="flex min-w-0 items-center gap-3 text-[11px] text-muted-foreground">
            <span
              className="flex min-w-0 items-center gap-1"
              title={`${t('databaseConnections.sidebar.databaseName')}: ${connection.databaseName}`}
            >
              <Database className="size-3 shrink-0" aria-hidden />
              <span className="sr-only">{t('databaseConnections.sidebar.databaseName')}</span>
              <span className="truncate">{connection.databaseName}</span>
            </span>
            <span
              className="flex min-w-0 items-center gap-1"
              title={`${t('databaseConnections.sidebar.username')}: ${connection.username}`}
            >
              <User className="size-3 shrink-0" aria-hidden />
              <span className="sr-only">{t('databaseConnections.sidebar.username')}</span>
              <span className="truncate">{connection.username}</span>
            </span>
          </div>
        </div>

        {failureText && (
          <p className="text-[11px] leading-snug text-rose-600 dark:text-rose-400" role="note">
            {failureText}
          </p>
        )}

        {/* Tables and columns of the database */}
        <div className="space-y-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setSchemaOpen((open) => !open)}
            aria-expanded={schemaOpen}
            aria-controls={schemaPanelId}
            className="h-7 w-full justify-start gap-1.5 rounded-lg px-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
          >
            {schemaOpen ? (
              <ChevronDown className="size-3" aria-hidden />
            ) : (
              <ChevronRight className="size-3" aria-hidden />
            )}
            <Table2 className="size-3.5" aria-hidden />
            {t('databaseConnections.schema.toggle')}
          </Button>
          {schemaOpen && (
            <div id={schemaPanelId}>
              <DatabaseSchemaBrowser
                projectId={projectId}
                connectionId={connection.id}
                databaseType={connection.type}
              />
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center gap-2 border-t border-border bg-muted/20 px-3 py-1.5">
        <span className="flex min-w-0 flex-1 items-center gap-1 text-[10px] text-muted-foreground">
          <Clock3 className="size-3 shrink-0" aria-hidden />
          <span className="truncate">
            {testedAtText
              ? t('databaseConnections.sidebar.testedAt', { time: testedAtText })
              : t('databaseConnections.sidebar.neverTested')}
          </span>
        </span>
        {canManage && (
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={handleTest}
              disabled={testing}
              aria-label={t('databaseConnections.actions.test', { name: connection.name })}
              title={t('databaseConnections.actions.test', { name: connection.name })}
              className="size-7 text-muted-foreground hover:bg-primary/10 hover:text-primary"
            >
              {testing ? <Loader2 className="size-3.5 animate-spin" /> : <PlugZap className="size-3.5" />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onEdit(connection)}
              aria-label={t('databaseConnections.actions.edit', { name: connection.name })}
              title={t('databaseConnections.actions.edit', { name: connection.name })}
              className="size-7 text-muted-foreground hover:bg-primary/10 hover:text-primary"
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onDelete(connection)}
              aria-label={t('databaseConnections.actions.delete', { name: connection.name })}
              title={t('databaseConnections.actions.delete', { name: connection.name })}
              className="size-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}
