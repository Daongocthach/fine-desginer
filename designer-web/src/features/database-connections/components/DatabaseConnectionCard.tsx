import { ChevronDown, ChevronRight, Clock3, Database, Lock, Pencil, PlugZap, Table2, Trash2, User } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge, type BadgeProps } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { formatDateParts } from '@/utils/date.utils'
import { DATABASE_TYPE_LABELS } from '../constants'
import { useTestSavedDatabaseConnection } from '../hooks'
import type { DatabaseConnection, DatabaseType } from '../types'
import { databaseTestErrorKey, getDatabaseConnectionErrorMessage } from '../utils/database-connection-errors'
import { DatabaseSchemaBrowser } from './DatabaseSchemaBrowser'

/** Badge variant for each test status shown on the card. */
const STATUS_BADGE: Record<'SUCCESS' | 'FAILED' | 'testing' | 'untested', NonNullable<BadgeProps['variant']>> = {
  SUCCESS: 'active',
  FAILED: 'destructive',
  testing: 'info',
  untested: 'offline',
}

/** Short engine mark and accent colors for the card's type tile. */
const TYPE_TILE: Record<DatabaseType, { mark: string; className: string }> = {
  POSTGRESQL: {
    mark: 'PG',
    className: 'bg-info/10 text-info ring-info/25',
  },
  MYSQL: {
    mark: 'My',
    className: 'bg-warning/10 text-warning ring-warning/25',
  },
  SQL_SERVER: {
    mark: 'MS',
    className: 'bg-destructive/10 text-destructive ring-destructive/25',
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
    <Card className="group overflow-hidden transition-colors hover:border-primary/40">
      <div className="space-y-3 p-3">
        {/* Identity + status */}
        <div className="flex items-start gap-2.5">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-xl text-2xs font-bold tracking-tight ring-1 ring-inset',
              tile.className,
            )}
            aria-hidden
          >
            {tile.mark}
          </span>
          <div className="min-w-0 flex-1">
            <SimpleTooltip content={connection.name}>
              <h3 className="truncate text-sm font-semibold leading-5 text-foreground">{connection.name}</h3>
            </SimpleTooltip>
            <p className="flex items-center gap-1.5 text-2xs text-muted-foreground">
              <span>{DATABASE_TYPE_LABELS[connection.type]}</span>
              {connection.tlsEnabled && (
                <Badge variant="active" size="sm" className="gap-0.5 px-1">
                  <Lock className="size-2.5" aria-hidden />
                  TLS
                </Badge>
              )}
            </p>
          </div>
          <Badge variant={STATUS_BADGE[status]} shape="pill" size="sm" className="shrink-0 px-2 py-0.5">
            {status === 'testing' ? (
              <Spinner className="size-2.5" />
            ) : (
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  status === 'SUCCESS' && 'bg-success',
                  status === 'FAILED' && 'bg-destructive',
                  status === 'untested' && 'bg-muted-foreground/50',
                )}
                aria-hidden
              />
            )}
            {statusLabel}
          </Badge>
        </div>

        {/* Connection details */}
        <div className="space-y-1.5 rounded-xl bg-muted/50 px-2.5 py-2">
          <SimpleTooltip content={`${t('databaseConnections.sidebar.host')}: ${endpointText}`}>
            <p className="truncate font-mono text-2xs font-medium text-foreground">{endpointText}</p>
          </SimpleTooltip>
          <div className="flex min-w-0 items-center gap-3 text-2xs text-muted-foreground">
            <SimpleTooltip content={`${t('databaseConnections.sidebar.databaseName')}: ${connection.databaseName}`}>
              <span className="flex min-w-0 items-center gap-1">
                <Database className="size-3 shrink-0" aria-hidden />
                <span className="sr-only">{t('databaseConnections.sidebar.databaseName')}</span>
                <span className="truncate">{connection.databaseName}</span>
              </span>
            </SimpleTooltip>
            <SimpleTooltip content={`${t('databaseConnections.sidebar.username')}: ${connection.username}`}>
              <span className="flex min-w-0 items-center gap-1">
                <User className="size-3 shrink-0" aria-hidden />
                <span className="sr-only">{t('databaseConnections.sidebar.username')}</span>
                <span className="truncate">{connection.username}</span>
              </span>
            </SimpleTooltip>
          </div>
        </div>

        {failureText && (
          <p className="text-2xs leading-snug text-destructive" role="note">
            {failureText}
          </p>
        )}

        {/* Tables and columns of the database */}
        <Collapsible open={schemaOpen} onOpenChange={setSchemaOpen} className="space-y-2">
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="h-7 w-full justify-start gap-1.5 px-1.5 text-2xs font-medium text-muted-foreground hover:text-foreground"
            >
              {schemaOpen ? (
                <ChevronDown className="size-3" aria-hidden />
              ) : (
                <ChevronRight className="size-3" aria-hidden />
              )}
              <Table2 className="size-3.5" aria-hidden />
              {t('databaseConnections.schema.toggle')}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <DatabaseSchemaBrowser projectId={projectId} connectionId={connection.id} databaseType={connection.type} />
          </CollapsibleContent>
        </Collapsible>
      </div>

      {/* Footer */}
      <div className="flex items-center gap-2 border-t border-border bg-muted/20 px-3 py-1.5">
        <span className="flex min-w-0 flex-1 items-center gap-1 text-3xs text-muted-foreground">
          <Clock3 className="size-3 shrink-0" aria-hidden />
          <span className="truncate">
            {testedAtText
              ? t('databaseConnections.sidebar.testedAt', { time: testedAtText })
              : t('databaseConnections.sidebar.neverTested')}
          </span>
        </span>
        {canManage && (
          <div className="flex shrink-0 items-center gap-0.5">
            <SimpleTooltip content={t('databaseConnections.actions.test', { name: connection.name })}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={handleTest}
                disabled={testing}
                aria-label={t('databaseConnections.actions.test', { name: connection.name })}
                className="size-7 text-muted-foreground hover:bg-primary/10 hover:text-primary"
              >
                {testing ? <Spinner className="size-3.5" /> : <PlugZap className="size-3.5" />}
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content={t('databaseConnections.actions.edit', { name: connection.name })}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => onEdit(connection)}
                aria-label={t('databaseConnections.actions.edit', { name: connection.name })}
                className="size-7 text-muted-foreground hover:bg-primary/10 hover:text-primary"
              >
                <Pencil className="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content={t('databaseConnections.actions.delete', { name: connection.name })}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => onDelete(connection)}
                aria-label={t('databaseConnections.actions.delete', { name: connection.name })}
                className="size-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
        )}
      </div>
    </Card>
  )
}
