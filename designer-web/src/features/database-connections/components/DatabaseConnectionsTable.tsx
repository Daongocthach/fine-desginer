import { useTranslation } from 'react-i18next'
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from '@/common/components/ui/table'
import { DatabaseConnection } from '../types'
import { DatabaseConnectionRow } from './DatabaseConnectionRow'

interface DatabaseConnectionsTableProps {
  connections: DatabaseConnection[]
  projectId: string
  canManage: boolean
  onEdit: (connection: DatabaseConnection) => void
  onDelete: (connection: DatabaseConnection) => void
}

export function DatabaseConnectionsTable({
  connections,
  projectId,
  canManage,
  onEdit,
  onDelete,
}: DatabaseConnectionsTableProps) {
  const { t } = useTranslation()

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('databaseConnections.columns.name')}</TableHead>
            <TableHead>{t('databaseConnections.columns.type')}</TableHead>
            <TableHead>{t('databaseConnections.columns.endpoint')}</TableHead>
            <TableHead>{t('databaseConnections.columns.databaseName')}</TableHead>
            <TableHead>{t('databaseConnections.columns.lastTest')}</TableHead>
            <TableHead>{t('databaseConnections.columns.testedAt')}</TableHead>
            {canManage && (
              <TableHead className="text-right">
                {t('databaseConnections.columns.actions')}
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {connections.map((conn) => (
            <DatabaseConnectionRow
              key={conn.id}
              connection={conn}
              projectId={projectId}
              canManage={canManage}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
