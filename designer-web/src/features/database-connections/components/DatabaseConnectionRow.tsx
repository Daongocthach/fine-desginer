import { Pencil, PlugZap, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/common/components/ui/button'
import { TableCell, TableRow } from '@/common/components/ui/table'
import { formatDateParts } from '@/utils/date.utils'
import { DATABASE_TYPE_LABELS } from '../constants'
import { useTestSavedDatabaseConnection } from '../hooks'
import { DatabaseConnection } from '../types'
import {
  databaseTestErrorKey,
  getDatabaseConnectionErrorMessage,
} from '../utils/database-connection-errors'
import { DatabaseTestStatusBadge } from './DatabaseTestStatusBadge'

interface DatabaseConnectionRowProps {
  connection: DatabaseConnection
  projectId: string
  canManage: boolean
  onEdit: (connection: DatabaseConnection) => void
  onDelete: (connection: DatabaseConnection) => void
}

export function DatabaseConnectionRow({
  connection,
  projectId,
  canManage,
  onEdit,
  onDelete,
}: DatabaseConnectionRowProps) {
  const { t, i18n } = useTranslation()
  const testMutation = useTestSavedDatabaseConnection(projectId)

  const handleTest = () => {
    testMutation.mutate(
      { id: connection.id },
      {
        onSuccess: (result) => {
          if (result.success) {
            toast.success(
              t('databaseConnections.toast.testSucceeded', {
                name: connection.name,
              }),
            )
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
          toast.error(
            getDatabaseConnectionErrorMessage(
              t,
              err,
              'databaseConnections.loadError',
            ),
          )
        },
      },
    )
  }

  const endpointText = connection.host.includes(':')
    ? `[${connection.host}]:${connection.port}`
    : `${connection.host}:${connection.port}`

  const { date, time } = formatDateParts(connection.lastTestedAt, i18n.language)
  const testedAtText = connection.lastTestedAt && date !== '—' ? `${date} ${time}` : '—'

  return (
    <TableRow>
      <TableCell className="font-medium">{connection.name}</TableCell>
      <TableCell>{DATABASE_TYPE_LABELS[connection.type]}</TableCell>
      <TableCell className="font-mono text-xs">{endpointText}</TableCell>
      <TableCell>{connection.databaseName}</TableCell>
      <TableCell>
        <DatabaseTestStatusBadge
          status={connection.lastTestStatus}
          errorCode={connection.lastTestErrorCode}
          pending={testMutation.isPending}
        />
      </TableCell>
      <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
        {testedAtText}
      </TableCell>
      {canManage && (
        <TableCell className="text-right">
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleTest}
              disabled={testMutation.isPending}
              title={t('databaseConnections.actions.test', {
                name: connection.name,
              })}
              aria-label={t('databaseConnections.actions.test', {
                name: connection.name,
              })}
            >
              <PlugZap className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onEdit(connection)}
              title={t('databaseConnections.actions.edit', {
                name: connection.name,
              })}
              aria-label={t('databaseConnections.actions.edit', {
                name: connection.name,
              })}
            >
              <Pencil className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onDelete(connection)}
              className="text-destructive hover:text-destructive"
              title={t('databaseConnections.actions.delete', {
                name: connection.name,
              })}
              aria-label={t('databaseConnections.actions.delete', {
                name: connection.name,
              })}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        </TableCell>
      )}
    </TableRow>
  )
}
