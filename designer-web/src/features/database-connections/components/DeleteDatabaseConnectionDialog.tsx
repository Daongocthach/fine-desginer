import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { Button } from '@/common/components/ui/button'
import { FormErrorAlert } from '@/common/components/form/FormErrorAlert'
import { useDeleteDatabaseConnection } from '../hooks'
import { DatabaseConnection } from '../types'
import { getDatabaseConnectionErrorMessage } from '../utils/database-connection-errors'

interface DeleteDatabaseConnectionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  connection: DatabaseConnection | null
}

export function DeleteDatabaseConnectionDialog({
  open,
  onOpenChange,
  projectId,
  connection,
}: DeleteDatabaseConnectionDialogProps) {
  const { t } = useTranslation()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const deleteMutation = useDeleteDatabaseConnection(projectId)

  if (!connection) return null

  const handleDelete = async () => {
    setErrorMsg(null)
    try {
      await deleteMutation.mutateAsync(connection.id)
      toast.success(t('databaseConnections.toast.deleted'))
      onOpenChange(false)
    } catch (err) {
      setErrorMsg(
        getDatabaseConnectionErrorMessage(
          t,
          err,
          'databaseConnections.loadError',
        ),
      )
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('databaseConnections.delete.title')}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('databaseConnections.delete.description', {
              name: connection.name,
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {errorMsg && <FormErrorAlert message={errorMsg} />}

        <AlertDialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={deleteMutation.isPending}
          >
            {t('databaseConnections.form.cancel')}
          </Button>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={deleteMutation.isPending}
          >
            {t('databaseConnections.delete.confirm')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
